import { describe, expect, it } from 'vitest';
import { calculateBookingQuote } from '../booking';
import { VILLAS } from '../catalog';
import {
  BESPOKE_EXPERIENCE_SHORTCUTS,
  createDefaultItinerary,
  extractLinkedAddOnIds,
  getLinkedAddOnIdForTemplate,
  moveItinerarySlotDay,
  toggleBespokeExperienceSlot,
} from '../itineraryEngine';
import { buildReservationRecord } from '../passAndExport';
import {
  calculateRevParForecast,
  DIRECT_SETTLEMENT_FEE_RATE,
  ESTATE_VILLA_INVENTORY,
  MAX_DIRECT_DISCOUNT_PERCENT,
  MAX_PEAK_SURGE_PERCENT,
  OTA_COMMISSION_RATE,
} from '../yieldRevenueEngine';

describe('Dynamic RevPAR & Direct-vs-OTA Yield Revenue Engine', () => {
  const startIso = '2026-12-01';

  it('aggregates all 28 estate villas accurately when villaId is "all"', () => {
    const expectedUnits = Object.values(ESTATE_VILLA_INVENTORY).reduce((s, n) => s + n, 0);
    expect(expectedUnits).toBe(28);

    const forecast = calculateRevParForecast({
      villaId: 'all',
      startIso,
      horizonDays: 30,
      peakWeekendSurgePercent: 18,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });

    expect(forecast.inventoryUnits).toBe(28);
    expect(forecast.days).toHaveLength(30);
    expect(forecast.villaNameEn).toContain('28-Villa');
  });

  it('computes single-villa inventory scope cleanly for any signature villa', () => {
    const forecast = calculateRevParForecast({
      villaId: 'imperial-headland',
      startIso,
      peakWeekendSurgePercent: 25,
      directBookingDiscountPercent: 6,
      minStayNights: 3,
    });

    expect(forecast.villaId).toBe('imperial-headland');
    expect(forecast.inventoryUnits).toBe(1);
    expect(forecast.avgGrossAdrVnd).toBeGreaterThanOrEqual(80000000);
  });

  it('ensures Direct Net RevPAR strictly beats 18%-commission OTA Net RevPAR across all valid direct discounts (0%-15%)', () => {
    for (const discount of [0, 5, 10, 15]) {
      const forecast = calculateRevParForecast({
        villaId: 'all',
        startIso,
        peakWeekendSurgePercent: 20,
        directBookingDiscountPercent: discount,
        minStayNights: 2,
      });

      expect(forecast.avgDirectNetRevParVnd).toBeGreaterThan(forecast.avgOtaNetRevParVnd);
      expect(forecast.revParLiftVnd).toBeGreaterThan(0);
      expect(forecast.revParLiftPercent).toBeGreaterThan(0);
      expect(forecast.monthlyProfitRecoveryVnd).toBeGreaterThan(0);
    }
  });

  it('applies exact 18% OTA commission deduction and 1.2% direct settlement fee on Net ADR', () => {
    const forecast = calculateRevParForecast({
      villaId: 'oceanfront-pool',
      startIso: '2026-11-10',
      horizonDays: 14,
      peakWeekendSurgePercent: 0,
      directBookingDiscountPercent: 10,
      minStayNights: 1,
    });

    const firstDay = forecast.days[0];
    expect(firstDay.otaNetAdrVnd).toBe(Math.round(firstDay.grossAdrVnd * (1 - OTA_COMMISSION_RATE)));
    expect(firstDay.directNetAdrVnd).toBe(
      Math.round(firstDay.grossAdrVnd * 0.9 * (1 - DIRECT_SETTLEMENT_FEE_RATE))
    );
  });

  it('raises weekend Gross ADR when Peak Weekend Surge increases from 0% to +45%', () => {
    const base = calculateRevParForecast({
      villaId: 'cliffside-horizon',
      startIso,
      peakWeekendSurgePercent: 0,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });
    const surged = calculateRevParForecast({
      villaId: 'cliffside-horizon',
      startIso,
      peakWeekendSurgePercent: 45,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });

    const weekendBase = base.days.find((d) => d.isWeekend)!;
    const weekendSurged = surged.days.find((d) => d.isWeekend)!;

    expect(weekendSurged.grossAdrVnd).toBeGreaterThan(weekendBase.grossAdrVnd * 1.4);
    expect(surged.avgGrossAdrVnd).toBeGreaterThan(base.avgGrossAdrVnd);
  });

  it('models price-elastic occupancy moderation when Peak Weekend Surge increases', () => {
    const zeroSurge = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 0,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });
    const maxSurge = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 45,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });

    expect(maxSurge.avgOccupancyPercent).toBeLessThan(zeroSurge.avgOccupancyPercent);
  });

  it('lifts Direct Channel Share and blended occupancy when Direct Booking Discount increases', () => {
    const lowDiscount = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 18,
      directBookingDiscountPercent: 0,
      minStayNights: 2,
    });
    const highDiscount = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 18,
      directBookingDiscountPercent: 15,
      minStayNights: 2,
    });

    expect(highDiscount.directChannelSharePercent).toBeGreaterThan(
      lowDiscount.directChannelSharePercent
    );
    expect(highDiscount.avgOccupancyPercent).toBeGreaterThan(lowDiscount.avgOccupancyPercent);
  });

  it('compresses midweek occupancy while increasing realized Gross ADR when Min-Stay rises from 1N to 5N', () => {
    const min1 = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 15,
      directBookingDiscountPercent: 8,
      minStayNights: 1,
    });
    const min5 = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 15,
      directBookingDiscountPercent: 8,
      minStayNights: 5,
    });

    expect(min5.avgGrossAdrVnd).toBeGreaterThan(min1.avgGrossAdrVnd);
    expect(min5.avgOccupancyPercent).toBeLessThan(min1.avgOccupancyPercent);
  });

  it('computes monthlyProfitRecoveryVnd identically to sum of dailyProfitRecoveryVnd across all 30 days', () => {
    const forecast = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 24,
      directBookingDiscountPercent: 7,
      minStayNights: 2,
    });

    const summedDaily = forecast.days.reduce((sum, d) => sum + d.dailyProfitRecoveryVnd, 0);
    expect(forecast.monthlyProfitRecoveryVnd).toBe(summedDaily);
    expect(forecast.monthlyDirectNetRevenueVnd - forecast.monthlyOtaNetRevenueVnd).toBe(
      forecast.monthlyProfitRecoveryVnd
    );
  });

  it('annualizes profit recovery proportionally to 365 days and converts to USD cleanly', () => {
    const forecast = calculateRevParForecast({
      villaId: 'all',
      startIso,
      horizonDays: 30,
      peakWeekendSurgePercent: 20,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });

    const expectedAnnual = Math.round((forecast.monthlyProfitRecoveryVnd / 30) * 365);
    expect(forecast.annualizedProfitRecoveryVnd).toBe(expectedAnnual);
    expect(forecast.monthlyProfitRecoveryUsd).toBeGreaterThan(10000);
    expect(forecast.annualizedProfitRecoveryUsd).toBeGreaterThan(
      forecast.monthlyProfitRecoveryUsd * 12
    );
  });

  it('identifies the exact highest Direct Net RevPAR day as peakRevParDay', () => {
    const forecast = calculateRevParForecast({
      villaId: 'all',
      startIso,
      peakWeekendSurgePercent: 28,
      directBookingDiscountPercent: 6,
      minStayNights: 2,
    });

    const manualMax = Math.max(...forecast.days.map((d) => d.directNetRevParVnd));
    expect(forecast.peakRevParDay.directNetRevParVnd).toBe(manualMax);
  });

  it('clamps out-of-bounds surge, discount, minStay, and horizon inputs safely', () => {
    const clamped = calculateRevParForecast({
      villaId: 'all',
      startIso,
      horizonDays: 120,
      peakWeekendSurgePercent: 99,
      directBookingDiscountPercent: 50,
      minStayNights: 12,
    });

    expect(clamped.horizonDays).toBe(60);
    expect(clamped.peakWeekendSurgePercent).toBe(MAX_PEAK_SURGE_PERCENT);
    expect(clamped.directBookingDiscountPercent).toBe(MAX_DIRECT_DISCOUNT_PERCENT);
    expect(clamped.minStayNights).toBe(5);

    const lowerClamped = calculateRevParForecast({
      villaId: 'all',
      startIso,
      horizonDays: 2,
      peakWeekendSurgePercent: -10,
      directBookingDiscountPercent: -5,
      minStayNights: 0,
    });

    expect(lowerClamped.horizonDays).toBe(7);
    expect(lowerClamped.peakWeekendSurgePercent).toBe(0);
    expect(lowerClamped.directBookingDiscountPercent).toBe(0);
    expect(lowerClamped.minStayNights).toBe(1);
  });

  it('produces 100% deterministic forecasts for identical inputs', () => {
    const a = calculateRevParForecast({
      villaId: 'beachfront-two-bed',
      startIso: '2026-12-15',
      peakWeekendSurgePercent: 22,
      directBookingDiscountPercent: 9,
      minStayNights: 3,
    });
    const b = calculateRevParForecast({
      villaId: 'beachfront-two-bed',
      startIso: '2026-12-15',
      peakWeekendSurgePercent: 22,
      directBookingDiscountPercent: 9,
      minStayNights: 3,
    });

    expect(a).toEqual(b);
  });

  it('falls back gracefully to the primary villa when an unknown villaId is supplied', () => {
    const forecast = calculateRevParForecast({
      villaId: 'non-existent-villa',
      startIso,
      peakWeekendSurgePercent: 15,
      directBookingDiscountPercent: 5,
      minStayNights: 2,
    });

    expect(forecast.villaId).toBe(VILLAS[0].id);
  });

  it('reflects higher seasonal RevPAR in December Festive Peak compared to August Green Season', () => {
    const greenSeason = calculateRevParForecast({
      villaId: 'all',
      startIso: '2026-08-01',
      horizonDays: 14,
      peakWeekendSurgePercent: 15,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });
    const festivePeak = calculateRevParForecast({
      villaId: 'all',
      startIso: '2026-12-20',
      horizonDays: 14,
      peakWeekendSurgePercent: 15,
      directBookingDiscountPercent: 8,
      minStayNights: 2,
    });

    expect(festivePeak.avgDirectNetRevParVnd).toBeGreaterThan(greenSeason.avgDirectNetRevParVnd);
  });
});

describe('Private Villa Itinerary Timeline Builder & Quote / Dossier Sync (v3.0)', () => {
  it('exposes the 4 signature bespoke experience shortcuts without UI emojis', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
    expect(BESPOKE_EXPERIENCE_SHORTCUTS).toHaveLength(4);
    const ids = BESPOKE_EXPERIENCE_SHORTCUTS.map((s) => s.id);
    expect(ids).toEqual([
      'sunrise-catamaran',
      'private-beach-chef',
      'holistic-spa-ritual',
      'vip-airport-transfer',
    ]);
    for (const item of BESPOKE_EXPERIENCE_SHORTCUTS) {
      expect(emojiRe.test(item.label.en)).toBe(false);
      expect(emojiRe.test(item.label.vi)).toBe(false);
      expect(item.priceVnd).toBeGreaterThan(0);
    }
  });

  it('moves an itinerary slot cleanly to another stay day and maintains chronological order', () => {
    const initial = createDefaultItinerary();
    const target = initial.find((s) => s.templateId === 'catamaran-sunset')!;
    expect(target.dayIndex).toBe(2);

    const moved = moveItinerarySlotDay(initial, target.id, 3, 4);
    const updated = moved.find((s) => s.id === target.id)!;
    expect(updated.dayIndex).toBe(3);

    for (let i = 1; i < moved.length; i += 1) {
      expect(moved[i].dayIndex).toBeGreaterThanOrEqual(moved[i - 1].dayIndex);
    }
  });

  it('clamps moveItinerarySlotDay within [1, maxDays] bounds', () => {
    const initial = createDefaultItinerary();
    const first = initial[0];

    const movedHigh = moveItinerarySlotDay(initial, first.id, 99, 4);
    expect(movedHigh.find((s) => s.id === first.id)?.dayIndex).toBe(4);

    const movedLow = moveItinerarySlotDay(initial, first.id, -3, 4);
    expect(movedLow.find((s) => s.id === first.id)?.dayIndex).toBe(1);
  });

  it('toggles bespoke experiences on/off and returns the exact linked add-on id', () => {
    const empty: ReturnType<typeof createDefaultItinerary> = [];
    const added = toggleBespokeExperienceSlot(empty, 'catamaran-sunset', 2, 4);
    expect(added.active).toBe(true);
    expect(added.linkedAddOnId).toBe('sunset-yacht');
    expect(added.slots).toHaveLength(1);

    const removed = toggleBespokeExperienceSlot(added.slots, 'catamaran-sunset', 2, 4);
    expect(removed.active).toBe(false);
    expect(removed.slots).toHaveLength(0);
  });

  it('extracts linked booking add-on IDs cleanly from itinerary slots', () => {
    const defaults = createDefaultItinerary();
    const linkedIds = extractLinkedAddOnIds(defaults);

    expect(linkedIds).toContain('airport-limousine');
    expect(linkedIds).toContain('beach-firelight');
    expect(linkedIds).toContain('floating-breakfast');
    expect(linkedIds).toContain('sunset-yacht');
    expect(linkedIds).toContain('couples-spa');
    expect(getLinkedAddOnIdForTemplate('sunrise-yoga')).toBeNull();
  });

  it('propagates toggled bespoke itinerary experiences directly into BookingQuote grand total', () => {
    const baseQuote = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-12-10',
      checkOut: '2026-12-13',
      adults: 2,
      children: 0,
      addOnIds: ['floating-breakfast'],
      promoCode: 'AURELIA15',
      referenceTodayIso: '2026-11-28',
    });

    const toggled = toggleBespokeExperienceSlot([], 'catamaran-sunset', 2, 4);
    const quoteWithCatamaran = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: '2026-12-10',
      checkOut: '2026-12-13',
      adults: 2,
      children: 0,
      addOnIds: ['floating-breakfast', ...(toggled.linkedAddOnId ? [toggled.linkedAddOnId] : [])],
      promoCode: 'AURELIA15',
      referenceTodayIso: '2026-11-28',
    });

    expect(quoteWithCatamaran.addOnsSubtotalVnd).toBe(baseQuote.addOnsSubtotalVnd + 18500000);
    expect(quoteWithCatamaran.grandTotalVnd).toBeGreaterThan(baseQuote.grandTotalVnd);
  });

  it('embeds private villa itinerary slots inside SavedReservation for printable A4 dossier export', () => {
    const itinerary = createDefaultItinerary();
    const quote = calculateBookingQuote({
      villaId: 'cliffside-horizon',
      checkIn: '2026-12-10',
      checkOut: '2026-12-13',
      adults: 2,
      children: 0,
      addOnIds: extractLinkedAddOnIds(itinerary),
      promoCode: 'HONEYMOON',
      referenceTodayIso: '2026-11-28',
    });

    const record = buildReservationRecord(
      'AUR-V300',
      quote,
      {
        guestName: 'Truong Van Tinh',
        guestEmail: 'tinh@aurelia.vn',
        guestPhone: '+84 931 467 024',
        arrivalTime: '14:00',
        specialRequests: 'Sunset villa deck setup',
      },
      '2026-11-28T00:00:00Z',
      itinerary
    );

    expect(record.itinerarySlots).toHaveLength(itinerary.length);
    expect(record.itinerarySlots?.[0].titleEn).toBeTruthy();
  });
});
