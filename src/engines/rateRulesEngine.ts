import { vndToUsd } from './booking';
import { VILLAS } from './catalog';
import {
  clampNumber,
  DIRECT_SETTLEMENT_FEE_RATE,
  ESTATE_VILLA_INVENTORY,
  OTA_COMMISSION_RATE,
} from './yieldRevenueEngine';

export const EARLY_BIRD_30D_DELTA_PERCENT = -15;
export const LONG_STAY_5N_DELTA_PERCENT = -12;
export const TET_FESTIVE_PEAK_DELTA_PERCENT = 45;

// Luxury hospitality Revenue Management guardrails (ADR integrity floor & statutory peak cap)
export const MIN_STACKED_ADJUSTMENT_PERCENT = -25; // Floor: 0.75x base ADR
export const MAX_STACKED_ADJUSTMENT_PERCENT = 45; // Cap: 1.45x base ADR

// Direct Web VIP Perks real operational costs vs 18% OTA commission
export const DIRECT_AIRPORT_TRANSFER_COST_VND = 4200000; // Round-trip Maybach PQC transfer per stay
export const DIRECT_DAILY_BREAKFAST_COST_VND = 1200000; // Artisanal breakfast for villa guests per night

export interface RateRulesInput {
  villaId: 'all' | string;
  nights: number;
  earlyBird30D: boolean;
  longStay5N: boolean;
  tetFestivePeak: boolean;
  directWebVipPerks: boolean;
  weekendSurgePercent?: number; // optional 0..20 peak weekend supplement to demonstrate cap guardrail
  otaCommissionRate?: number; // default 0.18 (Booking.com / Agoda 18%)
  baselineOtaOccupancyPercent?: number; // default 78%
}

export interface AppliedRateRule {
  id: 'early_bird_30d' | 'long_stay_5n' | 'tet_festive_peak' | 'direct_web_vip_perks';
  labelEn: string;
  labelVi: string;
  deltaPercent: number | null;
  active: boolean;
  summaryEn: string;
  summaryVi: string;
}

export interface RateRulesEvaluation {
  villaId: 'all' | string;
  villaCode: string;
  villaNameEn: string;
  villaNameVi: string;
  nights: number;
  baseAdrVnd: number;
  baseAdrUsd: number;
  rawStackedAdjustmentPercent: number;
  effectiveAdjustmentPercent: number;
  floorGuardrailApplied: boolean;
  capGuardrailApplied: boolean;
  minAdrFloorVnd: number;
  maxAdrCapVnd: number;
  grossAdjustedAdrVnd: number;
  grossAdjustedAdrUsd: number;
  directPerksTotalStayVnd: number;
  directPerksCostPerNightVnd: number;
  directSettlementFeePerNightVnd: number;
  netEffectiveDirectAdrVnd: number;
  netEffectiveDirectAdrUsd: number;
  otaCommissionRate: number;
  otaCommissionPerNightVnd: number;
  otaNetAdrVnd: number;
  otaNetAdrUsd: number;
  directMarginRecoveryPerNightVnd: number;
  directMarginRecoveryPerNightUsd: number;
  stayDirectMarginRecoveryVnd: number;
  stayDirectMarginRecoveryUsd: number;
  baselineOtaOccupancyPercent: number;
  breakevenOccupancyVsOtaPercent: number;
  occupancyCushionPoints: number;
  directBeatsOta: boolean;
  appliedRules: AppliedRateRule[];
}

function roundToNearest10k(amount: number): number {
  return Math.round(amount / 10000) * 10000;
}

function resolveScopeAdr(villaId: 'all' | string): {
  resolvedId: 'all' | string;
  code: string;
  nameEn: string;
  nameVi: string;
  baseAdrVnd: number;
} {
  if (villaId === 'all') {
    let weightedSum = 0;
    let totalUnits = 0;
    for (const v of VILLAS) {
      const units = ESTATE_VILLA_INVENTORY[v.id] ?? v.availableUnits;
      weightedSum += v.baseRateVnd * units;
      totalUnits += units;
    }
    return {
      resolvedId: 'all',
      code: 'ALL-28',
      nameEn: 'Full 28-Villa Peninsula Estate',
      nameVi: 'Toàn Khu 28 Biệt Thự Bán Đảo',
      baseAdrVnd: roundToNearest10k(weightedSum / Math.max(1, totalUnits)),
    };
  }

  const found = VILLAS.find((v) => v.id === villaId) ?? VILLAS[0];
  return {
    resolvedId: found.id,
    code: found.code,
    nameEn: found.name.en,
    nameVi: found.name.vi,
    baseAdrVnd: found.baseRateVnd,
  };
}

/**
 * Evaluates stacked hospitality revenue management rules with strict ADR floor/cap guardrails,
 * Direct Web VIP Perks cost amortization, and exact Net Effective ADR & Breakeven Occupancy vs 18% OTA commission.
 * 100% mathematical parity with .NET 10 POST /api/v1/pricing/rate-rules.
 */
export function evaluateRateRules(input: RateRulesInput): RateRulesEvaluation {
  const nights = Math.round(clampNumber(input.nights, 1, 30));
  const weekendSurgePercent = Math.round(clampNumber(input.weekendSurgePercent ?? 0, 0, 20));
  const otaCommissionRate = clampNumber(input.otaCommissionRate ?? OTA_COMMISSION_RATE, 0.05, 0.35);
  const baselineOtaOccupancyPercent =
    Math.round(clampNumber(input.baselineOtaOccupancyPercent ?? 78, 30, 98) * 10) / 10;

  const scope = resolveScopeAdr(input.villaId);
  const baseAdrVnd = scope.baseAdrVnd;

  // 1) Stack pricing rule deltas
  const earlyBirdDelta = input.earlyBird30D ? EARLY_BIRD_30D_DELTA_PERCENT : 0;
  const longStayDelta = input.longStay5N ? LONG_STAY_5N_DELTA_PERCENT : 0;
  const tetPeakDelta = input.tetFestivePeak ? TET_FESTIVE_PEAK_DELTA_PERCENT : 0;

  const rawStackedAdjustmentPercent =
    earlyBirdDelta + longStayDelta + tetPeakDelta + weekendSurgePercent;

  // 2) Enforce strict luxury brand ADR Floor (-25%) and Peak Ceiling (+45%) guardrails
  const floorGuardrailApplied = rawStackedAdjustmentPercent < MIN_STACKED_ADJUSTMENT_PERCENT;
  const capGuardrailApplied = rawStackedAdjustmentPercent > MAX_STACKED_ADJUSTMENT_PERCENT;
  const effectiveAdjustmentPercent = clampNumber(
    rawStackedAdjustmentPercent,
    MIN_STACKED_ADJUSTMENT_PERCENT,
    MAX_STACKED_ADJUSTMENT_PERCENT
  );

  const minAdrFloorVnd = roundToNearest10k(baseAdrVnd * (1 + MIN_STACKED_ADJUSTMENT_PERCENT / 100));
  const maxAdrCapVnd = roundToNearest10k(baseAdrVnd * (1 + MAX_STACKED_ADJUSTMENT_PERCENT / 100));
  const grossAdjustedAdrVnd = roundToNearest10k(
    baseAdrVnd * (1 + effectiveAdjustmentPercent / 100)
  );

  // 3) Direct Web VIP Perks amortization (Free PQC Airport Transfer + Daily Artisanal Breakfast)
  const directPerksTotalStayVnd = input.directWebVipPerks
    ? DIRECT_AIRPORT_TRANSFER_COST_VND + DIRECT_DAILY_BREAKFAST_COST_VND * nights
    : 0;
  const directPerksCostPerNightVnd = input.directWebVipPerks
    ? Math.round(directPerksTotalStayVnd / nights)
    : 0;

  // 4) Net Effective Direct ADR vs Booking.com / Agoda 18% OTA Net ADR
  const directSettlementFeePerNightVnd = Math.round(
    grossAdjustedAdrVnd * DIRECT_SETTLEMENT_FEE_RATE
  );
  const netEffectiveDirectAdrVnd = Math.max(
    100000,
    grossAdjustedAdrVnd - directSettlementFeePerNightVnd - directPerksCostPerNightVnd
  );

  const otaCommissionPerNightVnd = Math.round(grossAdjustedAdrVnd * otaCommissionRate);
  const otaNetAdrVnd = Math.max(100000, grossAdjustedAdrVnd - otaCommissionPerNightVnd);

  // 5) Direct Margin Recovery (per night & full stay, VND + USD)
  const directMarginRecoveryPerNightVnd = netEffectiveDirectAdrVnd - otaNetAdrVnd;
  const stayDirectMarginRecoveryVnd = directMarginRecoveryPerNightVnd * nights;

  // 6) Breakeven Occupancy vs 18% OTA Commission:
  //    Direct_Occ_Breakeven * NetEffectiveDirectADR = Baseline_OTA_Occ * OtaNetADR
  const rawBreakevenOcc =
    baselineOtaOccupancyPercent * (otaNetAdrVnd / Math.max(1, netEffectiveDirectAdrVnd));
  const breakevenOccupancyVsOtaPercent = Math.round(clampNumber(rawBreakevenOcc, 10, 100) * 10) / 10;
  const occupancyCushionPoints =
    Math.round((baselineOtaOccupancyPercent - breakevenOccupancyVsOtaPercent) * 10) / 10;

  const appliedRules: AppliedRateRule[] = [
    {
      id: 'early_bird_30d',
      labelEn: 'Early-Bird 30D+ (-15%)',
      labelVi: 'Đặt Sớm 30+ Ngày (-15%)',
      deltaPercent: EARLY_BIRD_30D_DELTA_PERCENT,
      active: input.earlyBird30D,
      summaryEn: 'Advance-purchase pace builder securing direct base occupancy 30+ days out.',
      summaryVi: 'Kích cầu đặt phòng sớm trước 30 ngày giúp khóa công suất nền trực tiếp.',
    },
    {
      id: 'long_stay_5n',
      labelEn: 'Long-Stay 5N+ (-12%)',
      labelVi: 'Nghỉ Dài Ngày 5+ Đêm (-12%)',
      deltaPercent: LONG_STAY_5N_DELTA_PERCENT,
      active: input.longStay5N,
      summaryEn: 'Reduces villa turnover cost and boosts in-resort spa & dining ancillary spend.',
      summaryVi: 'Giảm chi phí dọn phòng luân chuyển và tăng chi tiêu ẩm thực, spa nội khu.',
    },
    {
      id: 'tet_festive_peak',
      labelEn: 'Tet / Festive Peak (+45%)',
      labelVi: 'Cao Điểm Tết & Lễ Hội (+45%)',
      deltaPercent: TET_FESTIVE_PEAK_DELTA_PERCENT,
      active: input.tetFestivePeak,
      summaryEn: 'Captures peak Phu Quoc dry-season & Lunar New Year tariff demand up to +45% cap.',
      summaryVi: 'Tối ưu biểu giá đỉnh mùa khô Phú Quốc & Tết Nguyên Đán chạm trần +45%.',
    },
    {
      id: 'direct_web_vip_perks',
      labelEn: 'Direct Web VIP Perks',
      labelVi: 'Đặc Quyền Đặt Trực Tiếp VIP',
      deltaPercent: null,
      active: input.directWebVipPerks,
      summaryEn: 'Free PQC Maybach Transfer + Daily Breakfast vs 18% Booking.com / Agoda commission.',
      summaryVi: 'Miễn phí Maybach sân bay PQC + Bữa sáng mỗi ngày thay vì mất 18% phí OTA.',
    },
  ];

  return {
    villaId: scope.resolvedId,
    villaCode: scope.code,
    villaNameEn: scope.nameEn,
    villaNameVi: scope.nameVi,
    nights,
    baseAdrVnd,
    baseAdrUsd: vndToUsd(baseAdrVnd),
    rawStackedAdjustmentPercent,
    effectiveAdjustmentPercent,
    floorGuardrailApplied,
    capGuardrailApplied,
    minAdrFloorVnd,
    maxAdrCapVnd,
    grossAdjustedAdrVnd,
    grossAdjustedAdrUsd: vndToUsd(grossAdjustedAdrVnd),
    directPerksTotalStayVnd,
    directPerksCostPerNightVnd,
    directSettlementFeePerNightVnd,
    netEffectiveDirectAdrVnd,
    netEffectiveDirectAdrUsd: vndToUsd(netEffectiveDirectAdrVnd),
    otaCommissionRate,
    otaCommissionPerNightVnd,
    otaNetAdrVnd,
    otaNetAdrUsd: vndToUsd(otaNetAdrVnd),
    directMarginRecoveryPerNightVnd,
    directMarginRecoveryPerNightUsd: vndToUsd(directMarginRecoveryPerNightVnd),
    stayDirectMarginRecoveryVnd,
    stayDirectMarginRecoveryUsd: vndToUsd(stayDirectMarginRecoveryVnd),
    baselineOtaOccupancyPercent,
    breakevenOccupancyVsOtaPercent,
    occupancyCushionPoints,
    directBeatsOta: netEffectiveDirectAdrVnd > otaNetAdrVnd,
    appliedRules,
  };
}
