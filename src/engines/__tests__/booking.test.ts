import { describe, expect, it, beforeEach, vi } from 'vitest';
import {
  addDaysIso,
  calculateBookingQuote,
  diffDaysIso,
  enumerateStayNights,
  evaluatePromoCode,
  formatMoney,
  generateBookingCode,
  getNightBreakdown,
  getSeasonForDate,
  parseIsoDateUtc,
  validateOccupancy,
} from '../booking';
import QRCode from 'qrcode';
import { CURATED_ADDONS, EXCHANGE_RATE_VND_PER_USD, MASTERPLAN_PINS, VIETQR_ACCOUNT, VILLAS } from '../catalog';
import {
  buildReservationRecord,
  buildVietQrEmvPayload,
  computeCrc16Ccitt,
  generateDeterministicCheckInQr21x21,
  generateReservationIcs,
} from '../passAndExport';
import {
  listReservations,
  lookupReservation,
  saveReservation,
  seedInitialReservationIfEmpty,
  updateReservationStatus,
} from '../storage';

describe('Aurelia Booking & Seasonal Pricing Engine', () => {
  it('parses valid ISO dates strictly and rejects impossible calendar dates', () => {
    expect(parseIsoDateUtc('2026-12-25')).not.toBeNull();
    expect(parseIsoDateUtc('2026-02-29')).toBeNull(); // 2026 is not a leap year
    expect(parseIsoDateUtc('2028-02-29')).not.toBeNull(); // 2028 is a leap year
    expect(parseIsoDateUtc('25-12-2026')).toBeNull();
  });

  it('enumerates exact nights across month and year boundaries without timezone drift', () => {
    const nights = enumerateStayNights('2026-12-30', '2027-01-03');
    expect(nights).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']);
    expect(diffDaysIso('2026-12-30', '2027-01-03')).toBe(4);
    expect(addDaysIso('2026-12-30', 4)).toBe('2027-01-03');
  });

  it('classifies Green, High, and Festive Peak seasonal tiers accurately', () => {
    expect(getSeasonForDate('2026-07-15')).toEqual({ tier: 'green', multiplier: 0.9 });
    expect(getSeasonForDate('2026-11-18')).toEqual({ tier: 'high', multiplier: 1.0 });
    expect(getSeasonForDate('2026-12-24')).toEqual({ tier: 'peak', multiplier: 1.28 });
    expect(getSeasonForDate('2027-01-05')).toEqual({ tier: 'peak', multiplier: 1.28 });
    expect(getSeasonForDate('2027-02-10')).toEqual({ tier: 'peak', multiplier: 1.28 });
    expect(getSeasonForDate('2027-05-01')).toEqual({ tier: 'peak', multiplier: 1.28 });
    expect(getSeasonForDate('2027-05-04')).toEqual({ tier: 'green', multiplier: 0.9 });
  });

  it('applies 1.12x weekend supplement strictly on Friday and Saturday nights', () => {
    const villa = VILLAS.find((v) => v.id === 'oceanfront-pool')!;
    // 2026-11-19 is Thursday (High season weekday)
    const thu = getNightBreakdown(villa, '2026-11-19');
    expect(thu.isWeekend).toBe(false);
    expect(thu.weekendMultiplier).toBe(1.0);
    expect(thu.nightlyRateVnd).toBe(21800000);

    // 2026-11-20 is Friday (High season weekend)
    const fri = getNightBreakdown(villa, '2026-11-20');
    expect(fri.isWeekend).toBe(true);
    expect(fri.weekendMultiplier).toBe(1.12);
    expect(fri.nightlyRateVnd).toBe(Math.round((21800000 * 1.12) / 10000) * 10000);

    // 2026-11-22 is Sunday (no weekend supplement)
    const sun = getNightBreakdown(villa, '2026-11-22');
    expect(sun.isWeekend).toBe(false);
    expect(sun.nightlyRateVnd).toBe(21800000);
  });

  it('compounds Peak Festive (1.28x) and Saturday (1.12x) multipliers cleanly', () => {
    const cliff = VILLAS.find((v) => v.id === 'cliffside-horizon')!;
    // 2026-12-26 is Saturday inside Festive Peak
    const satPeak = getNightBreakdown(cliff, '2026-12-26');
    expect(satPeak.season).toBe('peak');
    expect(satPeak.isWeekend).toBe(true);
    const expected = Math.round((cliff.baseRateVnd * 1.28 * 1.12) / 10000) * 10000;
    expect(satPeak.nightlyRateVnd).toBe(expected);
  });

  it('validates occupancy bounds and calculates extra guest fees above base occupancy', () => {
    const ocean = VILLAS.find((v) => v.id === 'oceanfront-pool')!; // base 2, maxAdults 3, maxGuests 4
    expect(validateOccupancy(ocean, 0, 1).errorCode).toBe('MIN_ONE_ADULT');
    expect(validateOccupancy(ocean, 4, 0).errorCode).toBe('EXCEEDS_MAX_ADULTS');
    expect(validateOccupancy(ocean, 3, 2).errorCode).toBe('EXCEEDS_MAX_GUESTS');

    const okBase = validateOccupancy(ocean, 2, 0);
    expect(okBase.valid).toBe(true);
    expect(okBase.extraGuests).toBe(0);
    expect(okBase.extraGuestFeePerNightVnd).toBe(0);

    const okExtra = validateOccupancy(ocean, 3, 1);
    expect(okExtra.valid).toBe(true);
    expect(okExtra.extraGuests).toBe(2);
    expect(okExtra.extraGuestFeePerNightVnd).toBe(2 * ocean.extraGuestFeeVnd);
  });

  it('evaluates AURELIA15 promo code case-insensitively and enforces 15M VND cap', () => {
    const standard = evaluatePromoCode('  aurelia15 ', 40000000, 2, 5);
    expect(standard.status).toBe('valid');
    expect(standard.appliedCode).toBe('AURELIA15');
    expect(standard.discountVnd).toBe(6000000);
    expect(standard.capApplied).toBe(false);

    const capped = evaluatePromoCode('AURELIA15', 250000000, 3, 5);
    expect(capped.status).toBe('valid');
    expect(capped.discountVnd).toBe(15000000);
    expect(capped.capApplied).toBe(true);

    const tooShort = evaluatePromoCode('AURELIA15', 25000000, 1, 5);
    expect(tooShort.status).toBe('min_nights_not_met');
    expect(tooShort.requiredNights).toBe(2);
  });

  it('enforces HONEYMOON 3-night minimum and EARLYBIRD10 30-day lead time', () => {
    const hmShort = evaluatePromoCode('HONEYMOON', 60000000, 2, 10);
    expect(hmShort.status).toBe('min_nights_not_met');
    expect(hmShort.requiredNights).toBe(3);

    const hmValid = evaluatePromoCode('HONEYMOON', 120000000, 3, 10);
    expect(hmValid.status).toBe('valid');
    expect(hmValid.discountVnd).toBe(12000000); // capped at 12M
    expect(hmValid.capApplied).toBe(true);

    const ebSoon = evaluatePromoCode('EARLYBIRD10', 50000000, 2, 14);
    expect(ebSoon.status).toBe('min_lead_days_not_met');
    expect(ebSoon.requiredLeadDays).toBe(30);

    const ebValid = evaluatePromoCode('EARLYBIRD10', 50000000, 2, 35);
    expect(ebValid.status).toBe('valid');
    expect(ebValid.discountVnd).toBe(5000000);

    const unknown = evaluatePromoCode('VIP999', 50000000, 4, 40);
    expect(unknown.status).toBe('invalid_code');
  });

  it('computes complete 5-star Vietnam hospitality quote with add-ons, 5% SC, 10% VAT, and 30% deposit', () => {
    // 2026-11-16 (Mon) to 2026-11-19 (Thu): 3 High-season weekday nights
    const quote = calculateBookingQuote({
      villaId: 'lagoon-garden',
      checkIn: '2026-11-16',
      checkOut: '2026-11-19',
      adults: 2,
      children: 1, // 1 extra guest over base 2
      addOnIds: ['floating-breakfast', 'sommelier-tasting', 'floating-breakfast'], // duplicate deduplicated
      promoCode: 'AURELIA15',
      referenceTodayIso: '2026-11-01',
    });

    expect(quote.valid).toBe(true);
    expect(quote.nights).toBe(3);
    expect(quote.roomBaseSubtotalVnd).toBe(14500000 * 3); // 43,500,000
    expect(quote.extraGuestSubtotalVnd).toBe(2400000 * 3); // 7,200,000
    expect(quote.roomGrossSubtotalVnd).toBe(50700000);
    expect(quote.promo.discountVnd).toBe(Math.round(50700000 * 0.15)); // 7,605,000
    expect(quote.roomNetSubtotalVnd).toBe(50700000 - 7605000); // 43,095,000

    // Add-ons: floating-breakfast (2.4M per_stay) + sommelier-tasting (2.6M * 3 total guests = 7.8M)
    expect(quote.addOnItems).toHaveLength(2);
    expect(quote.addOnsSubtotalVnd).toBe(2400000 + 2600000 * 3); // 10,200,000

    const taxable = 43095000 + 10200000; // 53,295,000
    const sc = Math.round(taxable * 0.05); // 2,664,750
    const vat = Math.round((taxable + sc) * 0.1); // 5,595,975
    const grand = taxable + sc + vat;

    expect(quote.serviceChargeVnd).toBe(sc);
    expect(quote.vatVnd).toBe(vat);
    expect(quote.grandTotalVnd).toBe(grand);
    expect(quote.grandTotalUsd).toBeCloseTo(grand / EXCHANGE_RATE_VND_PER_USD, 1);
    expect(quote.depositVnd).toBe(Math.round((grand * 0.3) / 10000) * 10000);
    expect(quote.balanceOnArrivalVnd).toBe(grand - quote.depositVnd);
    expect(quote.complimentaryTransferUnlocked).toBe(true);
    expect(quote.freeCancellationUntil).toBe('2026-11-09');
  });

  it('rejects checkout on or before check-in and stays exceeding 30 nights', () => {
    const sameDay = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-11-20',
      checkOut: '2026-11-20',
      adults: 2,
      children: 0,
      addOnIds: [],
    });
    expect(sameDay.valid).toBe(false);
    expect(sameDay.validationError).toBe('CHECKOUT_BEFORE_CHECKIN');

    const tooLong = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-11-01',
      checkOut: '2026-12-10',
      adults: 2,
      children: 0,
      addOnIds: [],
    });
    expect(tooLong.valid).toBe(false);
    expect(tooLong.validationError).toBe('MAX_STAY_EXCEEDED');
  });

  it('rejects unknown villa id cleanly while keeping safe fallback metadata', () => {
    const invalid = calculateBookingQuote({
      villaId: 'non-existent-villa',
      checkIn: '2026-11-20',
      checkOut: '2026-11-23',
      adults: 2,
      children: 0,
      addOnIds: [],
    });
    expect(invalid.valid).toBe(false);
    expect(invalid.validationError).toBe('INVALID_VILLA');
  });

  it('unlocks complimentary transfer for 3+ bedroom residences even on 1-night stays', () => {
    const estate = calculateBookingQuote({
      villaId: 'peninsula-three-bed',
      checkIn: '2026-11-18',
      checkOut: '2026-11-19',
      adults: 4,
      children: 0,
      addOnIds: [],
    });
    expect(estate.valid).toBe(true);
    expect(estate.complimentaryTransferUnlocked).toBe(true);
  });

  it('generates valid uppercase AUR-XXXX booking codes deterministically from seed', () => {
    const code1 = generateBookingCode('seed-guest-2026');
    const code2 = generateBookingCode('seed-guest-2026');
    const code3 = generateBookingCode('different-guest-2026');

    expect(code1).toMatch(/^AUR-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(code1).toBe(code2);
    expect(code1).not.toBe(code3);
  });

  it('formats VND and USD amounts cleanly across locales', () => {
    expect(formatMoney(21800000, 'VND', 'en')).toContain('21.800.000');
    expect(formatMoney(25400000, 'USD', 'en')).toContain('1,000');
  });
});

describe('VietQR EMVCo Payload, 21x21 Check-In QR & ICS Calendar Export', () => {
  it('computes standard CRC-16/CCITT-FALSE check value 0x29B1 for "123456789"', () => {
    expect(computeCrc16Ccitt('123456789')).toBe('29B1');
  });

  it('builds a valid EMVCo NAPAS 247 VietQR string for MBBank 970422 / 0325456574', () => {
    const payload = buildVietQrEmvPayload({
      amountVnd: 15600000,
      description: 'AUR-7K4M AURELIA DEPOSIT',
    });

    expect(VIETQR_ACCOUNT.bankName).toBe('MBBank');
    expect(VIETQR_ACCOUNT.bankBin).toBe('970422');
    expect(VIETQR_ACCOUNT.accountNumber).toBe('0325456574');
    expect(VIETQR_ACCOUNT.accountName).toBe('TRUONG VAN TINH');
    expect(payload.startsWith('000201010212')).toBe(true);
    expect(payload).toContain('A000000727');
    expect(payload).toContain('970422');
    expect(payload).toContain('0325456574');
    expect(payload).toContain('QRIBFTTA');
    expect(payload).toContain('5303704');
    expect(payload).toContain('540815600000');
    expect(payload).toContain('AUR-7K4M AURELIA DEPOSIT');

    // Verify trailing CRC matches payload body
    const bodyWithoutCrc = payload.slice(0, -4);
    const trailingCrc = payload.slice(-4);
    expect(computeCrc16Ccitt(bodyWithoutCrc)).toBe(trailingCrc);
  });

  it('strips Vietnamese diacritics safely in VietQR memo field', () => {
    const payload = buildVietQrEmvPayload({
      amountVnd: 5000000,
      description: 'Đặt cọc biệt thự Phú Quốc',
    });
    expect(payload).toContain('at coc biet thu Phu Quoc');
    expect(payload).not.toMatch(/[^\x20-\x7E]/);
  });

  it('generates a deterministic 21x21 SVG Check-In QR matrix with finder & timing patterns', () => {
    const m1 = generateDeterministicCheckInQr21x21('AUR-9Q2V|2026-12-10|cliffside-horizon');
    const m2 = generateDeterministicCheckInQr21x21('AUR-9Q2V|2026-12-10|cliffside-horizon');
    const m3 = generateDeterministicCheckInQr21x21('AUR-4X8P|2026-12-10|cliffside-horizon');

    expect(m1).toHaveLength(21);
    expect(m1.every((row) => row.length === 21)).toBe(true);
    expect(m1).toEqual(m2);
    expect(m1).not.toEqual(m3);

    // Top-left, top-right, bottom-left 7x7 finder corners and centers must be dark
    expect(m1[0][0]).toBe(true);
    expect(m1[3][3]).toBe(true);
    expect(m1[0][20]).toBe(true);
    expect(m1[3][17]).toBe(true);
    expect(m1[20][0]).toBe(true);
    expect(m1[17][3]).toBe(true);
    // Timing strip row 6
    expect(m1[6][8]).toBe(true);
    expect(m1[6][9]).toBe(false);
    // Dark module
    expect(m1[13][8]).toBe(true);
  });

  it('exports RFC 5545 compliant .ics calendar with CRLF endings, GEO coordinates, and localization', () => {
    const quote = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-12-20',
      checkOut: '2026-12-23',
      adults: 2,
      children: 0,
      addOnIds: ['sunset-yacht', 'airport-limousine'],
      promoCode: 'AURELIA15',
      referenceTodayIso: '2026-11-27',
    });

    const record = buildReservationRecord(
      'AUR-8M4T',
      quote,
      {
        guestName: 'Truong Van Tinh',
        guestEmail: 'tinhkun102@gmail.com',
        guestPhone: '0931467024',
        arrivalTime: '14:30',
        specialRequests: 'Late sunset check-in, chilled coconut',
      },
      '2026-11-27T10:00:00.000Z'
    );

    const icsEn = generateReservationIcs(record, 'en');
    expect(icsEn).toContain('BEGIN:VCALENDAR\r\n');
    expect(icsEn).toContain('BEGIN:VEVENT\r\n');
    expect(icsEn).toContain('UID:aur-8m4t@aureliaphuquoc.vn\r\n');
    expect(icsEn).toContain('DTSTART;VALUE=DATE:20261220\r\n');
    expect(icsEn).toContain('DTEND;VALUE=DATE:20261223\r\n');
    expect(icsEn).toContain('GEO:10.0383;104.0344\r\n');
    expect(icsEn).toContain('AUR-8M4T');
    expect(icsEn).toContain('END:VCALENDAR\r\n');

    const icsVi = generateReservationIcs(record, 'vi');
    expect(icsVi).toContain('Aurelia Phú Quốc');
    expect(icsVi).toContain('Biệt Thự Hồ Bơi Vô Cực Sát Biển');
  });
});

describe('Persistent My Reservations Storage Engine', () => {
  const memoryStore = new Map<string, string>();

  beforeEach(() => {
    memoryStore.clear();
    const mockLocalStorage = {
      getItem: (key: string) => memoryStore.get(key) ?? null,
      setItem: (key: string, val: string) => {
        memoryStore.set(key, val);
      },
      removeItem: (key: string) => {
        memoryStore.delete(key);
      },
      clear: () => {
        memoryStore.clear();
      },
      key: () => null,
      length: 0,
    };
    vi.stubGlobal('window', { localStorage: mockLocalStorage });
  });

  it('seeds initial sample reservation AUR-9Q2V when store is empty without duplicating', async () => {
    const first = await seedInitialReservationIfEmpty();
    expect(first).toHaveLength(1);
    expect(first[0].bookingCode).toBe('AUR-9Q2V');

    const second = await seedInitialReservationIfEmpty();
    expect(second).toHaveLength(1);
  });

  it('persists new reservations, supports code/email lookup, and updates deposit status', async () => {
    await seedInitialReservationIfEmpty();
    const quote = calculateBookingQuote({
      villaId: 'beachfront-two-bed',
      checkIn: '2026-12-12',
      checkOut: '2026-12-15',
      adults: 4,
      children: 0,
      addOnIds: ['floating-breakfast'],
      promoCode: 'AURELIA15',
      referenceTodayIso: '2026-11-27',
    });

    const record = buildReservationRecord(
      'AUR-5D9K',
      quote,
      {
        guestName: 'Le Hoang Nam',
        guestEmail: 'nam.le@luxury-client.vn',
        guestPhone: '0909888777',
        arrivalTime: '15:00',
        specialRequests: 'Airport Maybach pickup',
      },
      '2026-11-27T12:00:00.000Z'
    );

    const saved = await saveReservation(record);
    expect(saved).toHaveLength(2);
    expect(saved[0].bookingCode).toBe('AUR-5D9K');

    const byCode = await lookupReservation('aur-5d9k');
    expect(byCode).toHaveLength(1);
    expect(byCode[0].guestName).toBe('Le Hoang Nam');

    const byEmail = await lookupReservation('luxury-client.vn');
    expect(byEmail).toHaveLength(1);

    await updateReservationStatus('AUR-5D9K', 'deposit_received');
    const refreshed = await listReservations();
    const updated = refreshed.find((r) => r.bookingCode === 'AUR-5D9K');
    expect(updated?.status).toBe('deposit_received');

    await updateReservationStatus('AUR-5D9K', 'cancelled');
    const afterCancel = await listReservations();
    expect(afterCancel.find((r) => r.bookingCode === 'AUR-5D9K')?.status).toBe('cancelled');
  });
});

describe('Catalog, Masterplan Integrity & Scannable VietQR Matrix', () => {
  it('provides exactly 6 signature villa categories with complete bilingual metadata and local images', () => {
    expect(VILLAS).toHaveLength(6);
    for (const villa of VILLAS) {
      expect(villa.name.en.length).toBeGreaterThan(5);
      expect(villa.name.vi.length).toBeGreaterThan(5);
      expect(villa.baseRateVnd).toBeGreaterThan(10000000);
      expect(villa.image.startsWith('./images/')).toBe(true);
      expect(villa.maxGuests).toBeGreaterThanOrEqual(villa.maxAdults);
    }
  });

  it('links all 10 interactive masterplan pins cleanly to valid villas and curated add-ons', () => {
    expect(MASTERPLAN_PINS).toHaveLength(10);
    const villaPins = MASTERPLAN_PINS.filter((p) => p.kind === 'villa');
    const facilityPins = MASTERPLAN_PINS.filter((p) => p.kind === 'facility');
    expect(villaPins).toHaveLength(6);
    expect(facilityPins).toHaveLength(4);

    for (const pin of villaPins) {
      expect(VILLAS.some((v) => v.id === pin.linkedVillaId)).toBe(true);
    }
    for (const pin of facilityPins) {
      expect(CURATED_ADDONS.some((a) => a.id === pin.linkedAddOnId)).toBe(true);
    }
  });

  it('encodes MBBank VietQR EMVCo payload into a valid ISO/IEC 18004 QR matrix offline', () => {
    const payload = buildVietQrEmvPayload({
      amountVnd: 22450000,
      description: 'AUR-9Q2V AURELIA DEPOSIT',
    });
    const qr = QRCode.create(payload, { errorCorrectionLevel: 'M' });
    expect(qr.modules.size).toBeGreaterThanOrEqual(29);
    // Verify top-left finder origin module is dark
    expect(qr.modules.get(0, 0)).toBeTruthy();
  });

  it('rejects stays overlapping soldOutDates and applies customNightRates from dynamic yield heatmap', () => {
    const blocked = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-12-01',
      checkOut: '2026-12-04',
      adults: 2,
      children: 0,
      addOnIds: [],
      soldOutDates: ['2026-12-02'],
    });
    expect(blocked.valid).toBe(false);
    expect(blocked.validationError).toBe('SOLD_OUT_CONFLICT');
    expect(blocked.conflictingSoldOutDates).toEqual(['2026-12-02']);

    const yieldPriced = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-12-01',
      checkOut: '2026-12-03',
      adults: 2,
      children: 0,
      addOnIds: [],
      customNightRates: {
        '2026-12-01': 20000000,
        '2026-12-02': 25000000,
      },
    });
    expect(yieldPriced.valid).toBe(true);
    expect(yieldPriced.roomBaseSubtotalVnd).toBe(45000000);
    expect(yieldPriced.averageNightlyVnd).toBe(22500000);
  });

  it('ensures zero non-ASCII emojis exist in catalog bilingual titles', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
    for (const v of VILLAS) {
      expect(emojiRe.test(v.name.en)).toBe(false);
      expect(emojiRe.test(v.name.vi)).toBe(false);
    }
    for (const a of CURATED_ADDONS) {
      expect(emojiRe.test(a.name.en)).toBe(false);
      expect(emojiRe.test(a.name.vi)).toBe(false);
    }
  });
});
