import { addDaysIso, getNightBreakdown, parseIsoDateUtc, vndToUsd, type SeasonTier } from './booking';
import { VILLAS, type VillaCategory } from './catalog';

export const OTA_COMMISSION_RATE = 0.18;
export const DIRECT_SETTLEMENT_FEE_RATE = 0.012; // 1.2% direct payment gateway / VietQR settlement cost
export const MIN_PEAK_SURGE_PERCENT = 0;
export const MAX_PEAK_SURGE_PERCENT = 45;
export const MIN_DIRECT_DISCOUNT_PERCENT = 0;
export const MAX_DIRECT_DISCOUNT_PERCENT = 15;
export const MIN_STAY_NIGHTS_LIMIT = 1;
export const MAX_STAY_NIGHTS_LIMIT = 5;

/**
 * Full 28-villa Aurelia Phu Quoc physical inventory distribution across the 6 signature villa tiers.
 */
export const ESTATE_VILLA_INVENTORY: Record<string, number> = {
  'oceanfront-pool': 8,
  'cliffside-horizon': 6,
  'lagoon-garden': 7,
  'beachfront-two-bed': 4,
  'peninsula-three-bed': 2,
  'imperial-headland': 1,
};

export interface YieldSimulationInput {
  villaId: 'all' | string;
  startIso: string;
  horizonDays?: number;
  peakWeekendSurgePercent: number; // 0..45
  directBookingDiscountPercent: number; // 0..15
  minStayNights: number; // 1..5
  otaCommissionRate?: number; // default 0.18
}

export interface YieldDayPoint {
  dayIndex: number;
  isoDate: string;
  dayNumber: number;
  dayOfWeek: number; // 0 Sun .. 6 Sat
  season: SeasonTier;
  isWeekend: boolean;
  baselineOccupancyPercent: number;
  projectedOccupancyPercent: number;
  grossAdrVnd: number;
  directNetAdrVnd: number;
  otaNetAdrVnd: number;
  directNetRevParVnd: number;
  otaNetRevParVnd: number;
  dailyProfitRecoveryVnd: number;
  occupiedVillas: number;
}

export interface YieldForecastResult {
  villaId: 'all' | string;
  villaNameEn: string;
  villaNameVi: string;
  inventoryUnits: number;
  startIso: string;
  horizonDays: number;
  peakWeekendSurgePercent: number;
  directBookingDiscountPercent: number;
  minStayNights: number;
  otaCommissionRate: number;
  directChannelSharePercent: number;
  avgOccupancyPercent: number;
  avgGrossAdrVnd: number;
  avgDirectNetAdrVnd: number;
  avgOtaNetAdrVnd: number;
  avgDirectNetRevParVnd: number;
  avgDirectNetRevParUsd: number;
  avgOtaNetRevParVnd: number;
  avgOtaNetRevParUsd: number;
  revParLiftVnd: number;
  revParLiftPercent: number;
  monthlyDirectNetRevenueVnd: number;
  monthlyOtaNetRevenueVnd: number;
  monthlyProfitRecoveryVnd: number;
  monthlyProfitRecoveryUsd: number;
  annualizedProfitRecoveryVnd: number;
  annualizedProfitRecoveryUsd: number;
  peakRevParDay: YieldDayPoint;
  days: YieldDayPoint[];
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function deterministicDayWave(seedKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const normalized = (hash >>> 0) % 1000;
  // Returns -6..+6 percentage points deterministic occupancy variance
  return ((normalized / 1000) * 12) - 6;
}

function resolveTargetVillas(villaId: 'all' | string): {
  resolvedId: 'all' | string;
  villas: VillaCategory[];
  weights: number[];
  totalUnits: number;
  nameEn: string;
  nameVi: string;
} {
  if (villaId === 'all') {
    const weights = VILLAS.map((v) => ESTATE_VILLA_INVENTORY[v.id] ?? v.availableUnits);
    const totalUnits = weights.reduce((sum, n) => sum + n, 0);
    return {
      resolvedId: 'all',
      villas: VILLAS,
      weights,
      totalUnits,
      nameEn: 'Full 28-Villa Peninsula Estate',
      nameVi: 'Toàn Khu 28 Biệt Thự Bán Đảo',
    };
  }

  const found = VILLAS.find((v) => v.id === villaId) ?? VILLAS[0];
  const units = ESTATE_VILLA_INVENTORY[found.id] ?? found.availableUnits;
  return {
    resolvedId: found.id,
    villas: [found],
    weights: [units],
    totalUnits: units,
    nameEn: found.name.en,
    nameVi: found.name.vi,
  };
}

/**
 * Computes a 30-day hotel revenue management forecast comparing Direct Net RevPAR
 * against 18%-commission OTA Net RevPAR across configurable surge, discount, and min-stay levers.
 */
export function calculateRevParForecast(input: YieldSimulationInput): YieldForecastResult {
  const horizonDays = Math.round(clampNumber(input.horizonDays ?? 30, 7, 60));
  const peakWeekendSurgePercent = Math.round(
    clampNumber(input.peakWeekendSurgePercent, MIN_PEAK_SURGE_PERCENT, MAX_PEAK_SURGE_PERCENT)
  );
  const directBookingDiscountPercent = Math.round(
    clampNumber(
      input.directBookingDiscountPercent,
      MIN_DIRECT_DISCOUNT_PERCENT,
      MAX_DIRECT_DISCOUNT_PERCENT
    )
  );
  const minStayNights = Math.round(
    clampNumber(input.minStayNights, MIN_STAY_NIGHTS_LIMIT, MAX_STAY_NIGHTS_LIMIT)
  );
  const otaCommissionRate = clampNumber(input.otaCommissionRate ?? OTA_COMMISSION_RATE, 0.05, 0.35);

  const scope = resolveTargetVillas(input.villaId);
  const days: YieldDayPoint[] = [];

  // Direct booking share rises from 42% baseline up to 80% as direct privilege incentive increases
  const directChannelSharePercent = Math.round(
    clampNumber(42 + directBookingDiscountPercent * 2.5, 35, 82)
  );

  // Min-stay length increases realized ADR slightly (reduced single-night discounting)
  // while trimming gap-night occupancy on weekdays
  const extraMinStayNights = minStayNights - 1;
  const minStayAdrBonusFactor = 1 + extraMinStayNights * 0.016;

  for (let i = 0; i < horizonDays; i += 1) {
    const isoDate = addDaysIso(input.startIso, i);
    const parsed = parseIsoDateUtc(isoDate);
    const dayNumber = parsed ? parsed.getUTCDate() : i + 1;

    // Weighted baseline nightly rate across selected villas (strip default 12% weekend bump
    // so GM's Peak Weekend Surge slider controls weekend/peak premium transparently from +0% to +45%)
    let weightedBaseRate = 0;
    let sampleBreakdown = getNightBreakdown(scope.villas[0], isoDate);

    for (let vIdx = 0; vIdx < scope.villas.length; vIdx += 1) {
      const villa = scope.villas[vIdx];
      const units = scope.weights[vIdx];
      const bd = getNightBreakdown(villa, isoDate);
      if (vIdx === 0) sampleBreakdown = bd;
      const seasonAdjustedWeekdayRate = villa.baseRateVnd * bd.seasonMultiplier;
      weightedBaseRate += seasonAdjustedWeekdayRate * units;
    }

    const basePortfolioRate = weightedBaseRate / Math.max(1, scope.totalUnits);
    const isPeakOrWeekend = sampleBreakdown.isWeekend || sampleBreakdown.season === 'peak';

    // Baseline Phu Quoc coastal occupancy curve (58%..91% before GM levers)
    const seasonOccOffset =
      sampleBreakdown.season === 'peak' ? 14 : sampleBreakdown.season === 'green' ? -7 : 4;
    const weekendOccOffset = sampleBreakdown.isWeekend ? 15 : sampleBreakdown.dayOfWeek === 4 ? 5 : -2;
    const waveOffset = deterministicDayWave(`${scope.resolvedId}|${isoDate}|revpar-v3`);
    const baselineOccupancy = clampNumber(
      66 + seasonOccOffset + weekendOccOffset + waveOffset,
      44,
      93
    );

    // Apply GM levers:
    // 1) Peak Weekend Surge applies full surge on Fri/Sat & Peak Festive nights, 20% spillover on Thu/Sun
    const surgeWeight = isPeakOrWeekend ? 1.0 : sampleBreakdown.dayOfWeek === 4 || sampleBreakdown.dayOfWeek === 0 ? 0.2 : 0;
    const effectiveSurgeMultiplier = 1 + (peakWeekendSurgePercent / 100) * surgeWeight;
    const grossAdrVnd =
      Math.round((basePortfolioRate * effectiveSurgeMultiplier * minStayAdrBonusFactor) / 10000) *
      10000;

    // 2) Occupancy elasticity:
    // - Surge elasticity: -0.26% occupancy per +1% surge on surged nights
    // - Direct discount conversion lift: +0.35% occupancy per +1% direct discount
    // - Min-stay compression: -2.4% per night > 1 on midweek, -1.1% per night > 1 on weekend/peak
    const surgeOccPenalty = peakWeekendSurgePercent * surgeWeight * 0.26;
    const directDiscountOccLift = directBookingDiscountPercent * 0.35;
    const minStayOccPenalty = extraMinStayNights * (isPeakOrWeekend ? 1.1 : 2.4);

    const otaOccupancy = clampNumber(baselineOccupancy - surgeOccPenalty - minStayOccPenalty, 28, 97);
    const directOccupancy = clampNumber(otaOccupancy + directDiscountOccLift, 30, 98);

    // 3) Net ADR & Net RevPAR comparison (Direct vs 18%-commission OTA)
    const otaNetAdrVnd = Math.round(grossAdrVnd * (1 - otaCommissionRate));
    const directNetAdrVnd = Math.round(
      grossAdrVnd * (1 - directBookingDiscountPercent / 100) * (1 - DIRECT_SETTLEMENT_FEE_RATE)
    );

    const otaNetRevParVnd = Math.round((otaNetAdrVnd * otaOccupancy) / 100);
    const directNetRevParVnd = Math.round((directNetAdrVnd * directOccupancy) / 100);

    const dailyProfitRecoveryVnd = Math.round(
      (directNetRevParVnd - otaNetRevParVnd) * scope.totalUnits
    );
    const occupiedVillas = Math.round((directOccupancy / 100) * scope.totalUnits * 10) / 10;

    days.push({
      dayIndex: i + 1,
      isoDate,
      dayNumber,
      dayOfWeek: sampleBreakdown.dayOfWeek,
      season: sampleBreakdown.season,
      isWeekend: sampleBreakdown.isWeekend,
      baselineOccupancyPercent: Math.round(baselineOccupancy * 10) / 10,
      projectedOccupancyPercent: Math.round(directOccupancy * 10) / 10,
      grossAdrVnd,
      directNetAdrVnd,
      otaNetAdrVnd,
      directNetRevParVnd,
      otaNetRevParVnd,
      dailyProfitRecoveryVnd,
      occupiedVillas,
    });
  }

  const count = Math.max(1, days.length);
  const avgOccupancyPercent =
    Math.round((days.reduce((s, d) => s + d.projectedOccupancyPercent, 0) / count) * 10) / 10;
  const avgGrossAdrVnd = Math.round(days.reduce((s, d) => s + d.grossAdrVnd, 0) / count);
  const avgDirectNetAdrVnd = Math.round(days.reduce((s, d) => s + d.directNetAdrVnd, 0) / count);
  const avgOtaNetAdrVnd = Math.round(days.reduce((s, d) => s + d.otaNetAdrVnd, 0) / count);
  const avgDirectNetRevParVnd = Math.round(
    days.reduce((s, d) => s + d.directNetRevParVnd, 0) / count
  );
  const avgOtaNetRevParVnd = Math.round(days.reduce((s, d) => s + d.otaNetRevParVnd, 0) / count);

  const revParLiftVnd = avgDirectNetRevParVnd - avgOtaNetRevParVnd;
  const revParLiftPercent =
    avgOtaNetRevParVnd > 0
      ? Math.round((revParLiftVnd / avgOtaNetRevParVnd) * 1000) / 10
      : 0;

  const monthlyDirectNetRevenueVnd = days.reduce(
    (s, d) => s + d.directNetRevParVnd * scope.totalUnits,
    0
  );
  const monthlyOtaNetRevenueVnd = days.reduce(
    (s, d) => s + d.otaNetRevParVnd * scope.totalUnits,
    0
  );
  const monthlyProfitRecoveryVnd = monthlyDirectNetRevenueVnd - monthlyOtaNetRevenueVnd;
  const annualizedProfitRecoveryVnd = Math.round((monthlyProfitRecoveryVnd / count) * 365);

  const peakRevParDay = days.reduce(
    (best, cur) => (cur.directNetRevParVnd > best.directNetRevParVnd ? cur : best),
    days[0]
  );

  return {
    villaId: scope.resolvedId,
    villaNameEn: scope.nameEn,
    villaNameVi: scope.nameVi,
    inventoryUnits: scope.totalUnits,
    startIso: input.startIso,
    horizonDays,
    peakWeekendSurgePercent,
    directBookingDiscountPercent,
    minStayNights,
    otaCommissionRate,
    directChannelSharePercent,
    avgOccupancyPercent,
    avgGrossAdrVnd,
    avgDirectNetAdrVnd,
    avgOtaNetAdrVnd,
    avgDirectNetRevParVnd,
    avgDirectNetRevParUsd: vndToUsd(avgDirectNetRevParVnd),
    avgOtaNetRevParVnd,
    avgOtaNetRevParUsd: vndToUsd(avgOtaNetRevParVnd),
    revParLiftVnd,
    revParLiftPercent,
    monthlyDirectNetRevenueVnd,
    monthlyOtaNetRevenueVnd,
    monthlyProfitRecoveryVnd,
    monthlyProfitRecoveryUsd: vndToUsd(monthlyProfitRecoveryVnd),
    annualizedProfitRecoveryVnd,
    annualizedProfitRecoveryUsd: vndToUsd(annualizedProfitRecoveryVnd),
    peakRevParDay,
    days,
  };
}
