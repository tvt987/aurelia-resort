import { describe, expect, it } from 'vitest';
import {
  DIRECT_AIRPORT_TRANSFER_COST_VND,
  DIRECT_DAILY_BREAKFAST_COST_VND,
  EARLY_BIRD_30D_DELTA_PERCENT,
  evaluateRateRules,
  LONG_STAY_5N_DELTA_PERCENT,
  MAX_STACKED_ADJUSTMENT_PERCENT,
  MIN_STACKED_ADJUSTMENT_PERCENT,
  TET_FESTIVE_PEAK_DELTA_PERCENT,
} from '../rateRulesEngine';
import { DIRECT_SETTLEMENT_FEE_RATE, OTA_COMMISSION_RATE } from '../yieldRevenueEngine';

describe('Dynamic Hospitality Rate-Rule & Channel Mix Optimizer Engine (v4.0)', () => {
  it('evaluates baseline ADR accurately when all 4 rules are disabled', () => {
    const res = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 5,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: false,
    });

    expect(res.villaCode).toBe('V-01');
    expect(res.baseAdrVnd).toBe(21800000);
    expect(res.grossAdjustedAdrVnd).toBe(21800000);
    expect(res.effectiveAdjustmentPercent).toBe(0);
    expect(res.floorGuardrailApplied).toBe(false);
    expect(res.capGuardrailApplied).toBe(false);
    expect(res.directPerksCostPerNightVnd).toBe(0);
    expect(res.otaCommissionPerNightVnd).toBe(Math.round(21800000 * OTA_COMMISSION_RATE));
    expect(res.directSettlementFeePerNightVnd).toBe(
      Math.round(21800000 * DIRECT_SETTLEMENT_FEE_RATE)
    );
    expect(res.netEffectiveDirectAdrVnd).toBeGreaterThan(res.otaNetAdrVnd);
    expect(res.directMarginRecoveryPerNightVnd).toBeGreaterThan(3600000);
  });

  it('applies Early-Bird 30D+ (-15%) independently without triggering floor guardrail', () => {
    const res = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 3,
      earlyBird30D: true,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: false,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(EARLY_BIRD_30D_DELTA_PERCENT);
    expect(res.effectiveAdjustmentPercent).toBe(-15);
    expect(res.floorGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(18530000);
  });

  it('applies Long-Stay 5N+ (-12%) independently without triggering floor guardrail', () => {
    const res = evaluateRateRules({
      villaId: 'cliffside-horizon',
      nights: 5,
      earlyBird30D: false,
      longStay5N: true,
      tetFestivePeak: false,
      directWebVipPerks: false,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(LONG_STAY_5N_DELTA_PERCENT);
    expect(res.effectiveAdjustmentPercent).toBe(-12);
    expect(res.floorGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(21560000);
  });

  it('applies Tet / Festive Peak (+45%) right up to the statutory +45% tariff ceiling', () => {
    const res = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 4,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: true,
      directWebVipPerks: true,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(TET_FESTIVE_PEAK_DELTA_PERCENT);
    expect(res.effectiveAdjustmentPercent).toBe(45);
    expect(res.capGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(31610000);
  });

  it('enforces the strict -25% Luxury ADR Floor Guardrail when Early-Bird (-15%) and Long-Stay (-12%) stack to -27%', () => {
    const res = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 5,
      earlyBird30D: true,
      longStay5N: true,
      tetFestivePeak: false,
      directWebVipPerks: true,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(-27);
    expect(res.effectiveAdjustmentPercent).toBe(MIN_STACKED_ADJUSTMENT_PERCENT);
    expect(res.floorGuardrailApplied).toBe(true);
    expect(res.capGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(res.minAdrFloorVnd);
    expect(res.grossAdjustedAdrVnd).toBe(16350000);
  });

  it('enforces the strict +45% Peak Cap Guardrail when Tet Peak (+45%) stacks with Weekend Surge (+12%)', () => {
    const res = evaluateRateRules({
      villaId: 'imperial-headland',
      nights: 4,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: true,
      directWebVipPerks: true,
      weekendSurgePercent: 12,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(57);
    expect(res.effectiveAdjustmentPercent).toBe(MAX_STACKED_ADJUSTMENT_PERCENT);
    expect(res.capGuardrailApplied).toBe(true);
    expect(res.floorGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(res.maxAdrCapVnd);
  });

  it('nets Tet Peak (+45%) against Early-Bird (-15%) cleanly to +30% without guardrail clipping', () => {
    const res = evaluateRateRules({
      villaId: 'beachfront-two-bed',
      nights: 4,
      earlyBird30D: true,
      longStay5N: false,
      tetFestivePeak: true,
      directWebVipPerks: true,
    });

    expect(res.rawStackedAdjustmentPercent).toBe(30);
    expect(res.effectiveAdjustmentPercent).toBe(30);
    expect(res.floorGuardrailApplied).toBe(false);
    expect(res.capGuardrailApplied).toBe(false);
    expect(res.grossAdjustedAdrVnd).toBe(46800000);
  });

  it('amortizes Direct Web VIP Perks (Airport Transfer + Daily Breakfast) over stay length accurately', () => {
    const stay2N = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 2,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
    });
    const stay5N = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 5,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
    });

    expect(stay2N.directPerksTotalStayVnd).toBe(
      DIRECT_AIRPORT_TRANSFER_COST_VND + DIRECT_DAILY_BREAKFAST_COST_VND * 2
    );
    expect(stay5N.directPerksTotalStayVnd).toBe(
      DIRECT_AIRPORT_TRANSFER_COST_VND + DIRECT_DAILY_BREAKFAST_COST_VND * 5
    );
    // Longer stay spreads the 4.2M Maybach airport transfer over more nights -> lower nightly perk cost -> higher Net Direct ADR
    expect(stay5N.directPerksCostPerNightVnd).toBeLessThan(stay2N.directPerksCostPerNightVnd);
    expect(stay5N.netEffectiveDirectAdrVnd).toBeGreaterThan(stay2N.netEffectiveDirectAdrVnd);
  });

  it('still delivers positive Direct Margin Recovery over 18% OTA commission even with VIP Perks enabled on 5N oceanfront stay', () => {
    const res = evaluateRateRules({
      villaId: 'oceanfront-pool',
      nights: 5,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
    });

    expect(res.directBeatsOta).toBe(true);
    expect(res.directMarginRecoveryPerNightVnd).toBeGreaterThan(1500000);
    expect(res.directMarginRecoveryPerNightUsd).toBeGreaterThan(55);
    expect(res.stayDirectMarginRecoveryVnd).toBe(res.directMarginRecoveryPerNightVnd * 5);
    expect(res.stayDirectMarginRecoveryUsd).toBeGreaterThan(300);
  });

  it('calculates exact Breakeven Occupancy vs 18% OTA Commission and positive occupancy cushion', () => {
    const res = evaluateRateRules({
      villaId: 'cliffside-horizon',
      nights: 5,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
      baselineOtaOccupancyPercent: 78,
    });

    const expectedBreakeven =
      Math.round(78 * (res.otaNetAdrVnd / res.netEffectiveDirectAdrVnd) * 10) / 10;
    expect(res.breakevenOccupancyVsOtaPercent).toBe(expectedBreakeven);
    expect(res.breakevenOccupancyVsOtaPercent).toBeLessThan(78);
    expect(res.occupancyCushionPoints).toBe(
      Math.round((78 - expectedBreakeven) * 10) / 10
    );
    expect(res.occupancyCushionPoints).toBeGreaterThan(5);
  });

  it('supports blended estate-wide ADR scope when villaId is "all"', () => {
    const estateRes = evaluateRateRules({
      villaId: 'all',
      nights: 5,
      earlyBird30D: false,
      longStay5N: true,
      tetFestivePeak: true,
      directWebVipPerks: true,
    });

    expect(estateRes.villaId).toBe('all');
    expect(estateRes.villaCode).toBe('ALL-28');
    expect(estateRes.baseAdrVnd).toBeGreaterThan(20000000);
    expect(estateRes.effectiveAdjustmentPercent).toBe(33);
  });

  it('clamps extreme nights, occupancy, and OTA commission inputs safely without NaN', () => {
    const res = evaluateRateRules({
      villaId: 'unknown-id',
      nights: 99,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
      weekendSurgePercent: 50,
      otaCommissionRate: 0.9,
      baselineOtaOccupancyPercent: 120,
    });

    expect(res.villaId).toBe('oceanfront-pool');
    expect(res.nights).toBe(30);
    expect(res.otaCommissionRate).toBe(0.35);
    expect(res.baselineOtaOccupancyPercent).toBe(98);
    expect(Number.isFinite(res.netEffectiveDirectAdrVnd)).toBe(true);
    expect(Number.isFinite(res.breakevenOccupancyVsOtaPercent)).toBe(true);
  });

  it('exposes all 4 revenue rule descriptors cleanly with active state flags and zero emojis', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
    const res = evaluateRateRules({
      villaId: 'peninsula-three-bed',
      nights: 5,
      earlyBird30D: true,
      longStay5N: false,
      tetFestivePeak: true,
      directWebVipPerks: true,
    });

    expect(res.appliedRules).toHaveLength(4);
    expect(res.appliedRules.filter((r) => r.active)).toHaveLength(3);
    for (const rule of res.appliedRules) {
      expect(emojiRe.test(rule.labelEn)).toBe(false);
      expect(emojiRe.test(rule.labelVi)).toBe(false);
      expect(emojiRe.test(rule.summaryEn)).toBe(false);
    }
  });

  it('produces 100% deterministic output for identical evaluations', () => {
    const input = {
      villaId: 'beachfront-two-bed',
      nights: 6,
      earlyBird30D: true,
      longStay5N: true,
      tetFestivePeak: true,
      directWebVipPerks: true,
      weekendSurgePercent: 8,
    };
    expect(evaluateRateRules(input)).toEqual(evaluateRateRules(input));
  });
});
