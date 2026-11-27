import { describe, expect, it } from 'vitest';
import {
  build30DayAvailability,
  findEarliestAvailableRange,
  formatCompactNightlyRate,
  validateAvailabilityRange,
} from '../availabilityEngine';
import { addDaysIso, calculateBookingQuote } from '../booking';
import { buildReservationRecord } from '../passAndExport';

describe('30-Day Availability & Dynamic Yield Heatmap Engine', () => {
  const startIso = '2026-11-27';

  it('builds a 30-day rolling horizon with all 4 demand tiers and 10,000 VND rounded rates', () => {
    const win = build30DayAvailability('oceanfront-pool', startIso);
    expect(win.days).toHaveLength(30);
    expect(win.tierCounts.low).toBeGreaterThan(0);
    expect(win.tierCounts.shoulder).toBeGreaterThan(0);
    expect(win.tierCounts.peak_weekend).toBeGreaterThan(0);
    expect(win.tierCounts.sold_out).toBeGreaterThan(0);
    expect(win.lowestRateVnd).toBeLessThan(win.highestRateVnd);

    for (const day of win.days) {
      expect(day.nightlyRateVnd % 10000).toBe(0);
      expect(win.rateMap[day.isoDate]).toBe(day.nightlyRateVnd);
    }
  });

  it('prevents selecting a sold-out date as check-in (START_SOLD_OUT)', () => {
    const win = build30DayAvailability('oceanfront-pool', startIso);
    const soldDate = win.soldOutDates[0];
    expect(soldDate).toBeDefined();

    const check = validateAvailabilityRange(win, soldDate, addDaysIso(soldDate, 2));
    expect(check.valid).toBe(false);
    expect(check.reason).toBe('START_SOLD_OUT');
    expect(check.blockedDates).toContain(soldDate);
  });

  it('prevents double-booking when a stay range spans across an intermediate sold-out date', () => {
    const win = build30DayAvailability('cliffside-horizon', startIso);
    const soldIdx = win.days.findIndex((d, i) => i >= 2 && i <= 25 && d.isSoldOut && !win.days[i - 1].isSoldOut);
    expect(soldIdx).toBeGreaterThan(0);

    const checkIn = win.days[soldIdx - 1].isoDate;
    const soldIso = win.days[soldIdx].isoDate;
    const checkOut = addDaysIso(soldIso, 2);

    const check = validateAvailabilityRange(win, checkIn, checkOut);
    expect(check.valid).toBe(false);
    expect(check.reason).toBe('SOLD_OUT_IN_RANGE');
    expect(check.blockedDates).toContain(soldIso);
  });

  it('permits morning check-out on a date whose evening is sold out (5-star PMS rule)', () => {
    const win = build30DayAvailability('oceanfront-pool', startIso);
    const soldIdx = win.days.findIndex(
      (d, i) => i >= 2 && d.isSoldOut && !win.days[i - 1].isSoldOut && !win.days[i - 2].isSoldOut
    );
    expect(soldIdx).toBeGreaterThanOrEqual(2);

    const checkIn = win.days[soldIdx - 2].isoDate;
    const checkOut = win.days[soldIdx].isoDate; // departing morning of sold-out evening

    const check = validateAvailabilityRange(win, checkIn, checkOut);
    expect(check.valid).toBe(true);
    expect(check.nights).toBe(2);
    expect(check.totalRateVnd).toBe(
      win.days[soldIdx - 2].nightlyRateVnd + win.days[soldIdx - 1].nightlyRateVnd
    );
  });

  it('decrements live unit inventory and marks 1-unit estate sold out when booked, ignoring cancelled bookings', () => {
    const baseWindow = build30DayAvailability('imperial-headland', startIso);
    const openRange = findEarliestAvailableRange(baseWindow, 2, 9);
    expect(openRange).not.toBeNull();

    const quote = calculateBookingQuote({
      villaId: 'imperial-headland',
      checkIn: openRange!.checkIn,
      checkOut: openRange!.checkOut,
      adults: 4,
      children: 0,
      addOnIds: [],
      referenceTodayIso: startIso,
    });

    const activeBooking = buildReservationRecord('AUR-TEST', quote, {
      guestName: 'VIP Guest',
      guestEmail: 'vip@aurelia.vn',
      guestPhone: '0901234567',
      arrivalTime: '14:00',
      specialRequests: '',
    });

    const afterBooking = build30DayAvailability('imperial-headland', startIso, [activeBooking]);
    expect(afterBooking.soldOutDates).toContain(openRange!.checkIn);

    const cancelledBooking = { ...activeBooking, status: 'cancelled' as const };
    const afterCancel = build30DayAvailability('imperial-headland', startIso, [cancelledBooking]);
    expect(afterCancel.soldOutDates).not.toContain(openRange!.checkIn);
  });

  it('finds a clean contiguous earliest available range without sold-out conflicts', () => {
    const win = build30DayAvailability('peninsula-three-bed', startIso);
    const found = findEarliestAvailableRange(win, 3, 0);
    expect(found).not.toBeNull();
    const validation = validateAvailabilityRange(win, found!.checkIn, found!.checkOut);
    expect(validation.valid).toBe(true);
    expect(validation.nights).toBe(3);
  });

  it('feeds dynamic yield heatmap nightly rates directly into calculateBookingQuote total', () => {
    const win = build30DayAvailability('oceanfront-pool', startIso);
    const open = findEarliestAvailableRange(win, 3, 9)!;
    const rangeCheck = validateAvailabilityRange(win, open.checkIn, open.checkOut);
    expect(rangeCheck.valid).toBe(true);

    const quote = calculateBookingQuote({
      villaId: 'oceanfront-pool',
      checkIn: open.checkIn,
      checkOut: open.checkOut,
      adults: 2,
      children: 0,
      addOnIds: [],
      referenceTodayIso: startIso,
      customNightRates: win.rateMap,
      soldOutDates: win.soldOutDates,
    });

    expect(quote.valid).toBe(true);
    expect(quote.roomBaseSubtotalVnd).toBe(rangeCheck.totalRateVnd);
  });

  it('rejects checkout on or before check-in cleanly', () => {
    const win = build30DayAvailability('oceanfront-pool', startIso);
    const same = validateAvailabilityRange(win, '2026-12-05', '2026-12-05');
    expect(same.valid).toBe(false);
    expect(same.reason).toBe('CHECKOUT_BEFORE_CHECKIN');
  });

  it('formats compact nightly tariffs cleanly for VND and USD cells', () => {
    expect(formatCompactNightlyRate(21800000, 'VND')).toBe('21.8M');
    expect(formatCompactNightlyRate(25400000, 'USD')).toBe('$1,000');
  });
});
