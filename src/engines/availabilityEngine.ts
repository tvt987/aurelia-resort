import {
  addDaysIso,
  diffDaysIso,
  enumerateStayNights,
  getNightBreakdown,
  parseIsoDateUtc,
  vndToUsd,
  type SeasonTier,
} from './booking';
import { VILLAS, type Currency, type VillaCategory } from './catalog';
import type { SavedReservation } from './passAndExport';

export type DemandTier = 'low' | 'shoulder' | 'peak_weekend' | 'sold_out';

export interface AvailabilityDay {
  isoDate: string;
  dayOfWeek: number; // 0 Sun .. 6 Sat
  dayNumber: number;
  monthIndex: number; // 0..11
  demandTier: DemandTier;
  yieldMultiplier: number;
  baseNightlyVnd: number;
  nightlyRateVnd: number;
  unitsRemaining: number;
  totalUnits: number;
  isSoldOut: boolean;
  season: SeasonTier;
  isWeekend: boolean;
}

export interface AvailabilityWindow {
  villa: VillaCategory;
  startIso: string;
  days: AvailabilityDay[];
  rateMap: Record<string, number>;
  soldOutDates: string[];
  tierCounts: Record<DemandTier, number>;
  lowestRateVnd: number;
  highestRateVnd: number;
}

export interface RangeAvailabilityCheck {
  valid: boolean;
  reason: null | 'CHECKOUT_BEFORE_CHECKIN' | 'START_SOLD_OUT' | 'SOLD_OUT_IN_RANGE';
  blockedDates: string[];
  nights: number;
  totalRateVnd: number;
  averageNightlyVnd: number;
}

export const DEMAND_YIELD_MULTIPLIERS: Record<DemandTier, number> = {
  low: 0.92,
  shoulder: 1.0,
  peak_weekend: 1.14,
  sold_out: 1.24,
};

function deterministicHash(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function countBookedUnitsForDate(
  villaId: string,
  isoDate: string,
  reservations: SavedReservation[]
): number {
  let count = 0;
  for (const res of reservations) {
    if (res.status === 'cancelled' || res.villaId !== villaId) continue;
    if (isoDate >= res.checkIn && isoDate < res.checkOut) {
      count += 1;
    }
  }
  return count;
}

/**
 * Generates a 30-day rolling availability & dynamic yield calendar for a given villa.
 * Combines deterministic estate occupancy telemetry with live user reservations in the local vault
 * so newly confirmed stays decrement unit inventory and prevent double-booking.
 */
export function build30DayAvailability(
  villaId: string,
  startIso: string,
  reservations: SavedReservation[] = [],
  horizonDays = 30
): AvailabilityWindow {
  const villa = VILLAS.find((v) => v.id === villaId) ?? VILLAS[0];
  const clampedDays = Math.max(7, Math.min(45, horizonDays));
  const days: AvailabilityDay[] = [];
  const rateMap: Record<string, number> = {};
  const soldOutDates: string[] = [];
  const tierCounts: Record<DemandTier, number> = {
    low: 0,
    shoulder: 0,
    peak_weekend: 0,
    sold_out: 0,
  };

  for (let offset = 0; offset < clampedDays; offset += 1) {
    const isoDate = addDaysIso(startIso, offset);
    const parsed = parseIsoDateUtc(isoDate);
    const dayNumber = parsed ? parsed.getUTCDate() : offset + 1;
    const monthIndex = parsed ? parsed.getUTCMonth() : 0;
    const breakdown = getNightBreakdown(villa, isoDate);
    const hash = deterministicHash(`${villa.id}|${isoDate}|v2`);
    const bucket = hash % 100;

    // Deterministic baseline occupancy simulation:
    // Guarantees realistic sold-out clusters (typically 4-5 dates per 30 days)
    // while keeping days +10..+12 open for frictionless initial guest onboarding unless user books them.
    const protectedInitialWindow = offset >= 9 && offset <= 12;
    let baselineSoldOut = false;

    if (!protectedInitialWindow) {
      const soldThreshold =
        breakdown.season === 'peak'
          ? 24
          : breakdown.isWeekend
            ? 20
            : villa.availableUnits === 1
              ? 16
              : 11;
      // Also anchor 2 visible sold-out showcase dates at offsets 4 and 18 (shifted slightly by villa code)
      const villaShift = deterministicHash(villa.code) % 3;
      const anchorSoldOut = offset === 4 + villaShift || offset === 18 + villaShift;
      baselineSoldOut = anchorSoldOut || bucket < soldThreshold;
    }

    const userBookedUnits = countBookedUnitsForDate(villa.id, isoDate, reservations);
    let baselineRemaining = baselineSoldOut ? 0 : villa.availableUnits;

    if (!baselineSoldOut && villa.availableUnits > 1) {
      if (breakdown.isWeekend || breakdown.season === 'peak') {
        baselineRemaining = Math.max(1, villa.availableUnits - 1);
      } else if (bucket % 3 === 0) {
        baselineRemaining = Math.max(1, villa.availableUnits - 1);
      }
    }

    const unitsRemaining = Math.max(0, baselineRemaining - userBookedUnits);
    const isSoldOut = unitsRemaining === 0;

    let demandTier: DemandTier;
    if (isSoldOut) {
      demandTier = 'sold_out';
    } else if (breakdown.isWeekend || breakdown.season === 'peak') {
      demandTier = 'peak_weekend';
    } else if (breakdown.dayOfWeek === 1 || breakdown.dayOfWeek === 2 || breakdown.dayOfWeek === 3) {
      demandTier = bucket % 10 < 6 ? 'low' : 'shoulder';
    } else {
      demandTier = 'shoulder';
    }

    const yieldMultiplier = DEMAND_YIELD_MULTIPLIERS[demandTier];
    const nightlyRateVnd = Math.round((breakdown.nightlyRateVnd * yieldMultiplier) / 10000) * 10000;

    tierCounts[demandTier] += 1;
    rateMap[isoDate] = nightlyRateVnd;
    if (isSoldOut) {
      soldOutDates.push(isoDate);
    }

    days.push({
      isoDate,
      dayOfWeek: breakdown.dayOfWeek,
      dayNumber,
      monthIndex,
      demandTier,
      yieldMultiplier,
      baseNightlyVnd: breakdown.nightlyRateVnd,
      nightlyRateVnd,
      unitsRemaining,
      totalUnits: villa.availableUnits,
      isSoldOut,
      season: breakdown.season,
      isWeekend: breakdown.isWeekend,
    });
  }

  const openRates = days.filter((d) => !d.isSoldOut).map((d) => d.nightlyRateVnd);
  const allRates = openRates.length > 0 ? openRates : days.map((d) => d.nightlyRateVnd);

  return {
    villa,
    startIso,
    days,
    rateMap,
    soldOutDates,
    tierCounts,
    lowestRateVnd: Math.min(...allRates),
    highestRateVnd: Math.max(...allRates),
  };
}

/**
 * Validates a check-in / check-out range against the 30-day availability window.
 * Note: Per 5-star PMS logic, guests occupy nights [checkIn, checkOut), so checking out on the morning
 * of a date whose evening is sold out is permitted, whereas checking in or staying overnight on a
 * sold-out date is strictly prevented.
 */
export function validateAvailabilityRange(
  windowData: AvailabilityWindow,
  checkInIso: string,
  checkOutIso: string
): RangeAvailabilityCheck {
  const nightsCount = diffDaysIso(checkInIso, checkOutIso);
  if (nightsCount <= 0) {
    return {
      valid: false,
      reason: 'CHECKOUT_BEFORE_CHECKIN',
      blockedDates: [],
      nights: 0,
      totalRateVnd: 0,
      averageNightlyVnd: 0,
    };
  }

  const dayByIso = new Map(windowData.days.map((d) => [d.isoDate, d]));
  const startDay = dayByIso.get(checkInIso);
  if (startDay?.isSoldOut) {
    return {
      valid: false,
      reason: 'START_SOLD_OUT',
      blockedDates: [checkInIso],
      nights: nightsCount,
      totalRateVnd: 0,
      averageNightlyVnd: 0,
    };
  }

  const stayNights = enumerateStayNights(checkInIso, checkOutIso);
  const blockedDates = stayNights.filter((iso) => dayByIso.get(iso)?.isSoldOut);

  if (blockedDates.length > 0) {
    return {
      valid: false,
      reason: 'SOLD_OUT_IN_RANGE',
      blockedDates,
      nights: nightsCount,
      totalRateVnd: 0,
      averageNightlyVnd: 0,
    };
  }

  const totalRateVnd = stayNights.reduce((sum, iso) => {
    const day = dayByIso.get(iso);
    if (day) return sum + day.nightlyRateVnd;
    return sum + getNightBreakdown(windowData.villa, iso).nightlyRateVnd;
  }, 0);

  return {
    valid: true,
    reason: null,
    blockedDates: [],
    nights: stayNights.length,
    totalRateVnd,
    averageNightlyVnd: stayNights.length > 0 ? Math.round(totalRateVnd / stayNights.length) : 0,
  };
}

/**
 * Finds the earliest contiguous open range of `nights` length starting at or after `preferredOffset`.
 */
export function findEarliestAvailableRange(
  windowData: AvailabilityWindow,
  nights = 3,
  preferredOffset = 0
): { checkIn: string; checkOut: string } | null {
  const clampedStart = Math.max(0, Math.min(windowData.days.length - 1, preferredOffset));

  const searchFrom = (startIdx: number, endIdx: number) => {
    for (let i = startIdx; i <= endIdx - nights; i += 1) {
      let allOpen = true;
      for (let k = 0; k < nights; k += 1) {
        if (windowData.days[i + k]?.isSoldOut) {
          allOpen = false;
          break;
        }
      }
      if (allOpen) {
        const checkIn = windowData.days[i].isoDate;
        const checkOut = addDaysIso(checkIn, nights);
        return { checkIn, checkOut };
      }
    }
    return null;
  };

  return (
    searchFrom(clampedStart, windowData.days.length) ??
    searchFrom(0, windowData.days.length)
  );
}

export function formatCompactNightlyRate(amountVnd: number, currency: Currency): string {
  if (currency === 'USD') {
    const usd = Math.round(vndToUsd(amountVnd));
    return `$${usd.toLocaleString('en-US')}`;
  }
  const millions = amountVnd / 1000000;
  return `${millions.toFixed(1)}M`;
}
