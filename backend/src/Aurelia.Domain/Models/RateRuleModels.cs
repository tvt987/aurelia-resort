namespace Aurelia.Domain.Models;

public sealed record RateRulesEvaluationRequest(
    string VillaId = "oceanfront-pool",
    int Nights = 5,
    bool EarlyBird30D = false,
    bool LongStay5N = false,
    bool TetFestivePeak = false,
    bool DirectWebVipPerks = true,
    int WeekendSurgePercent = 0,
    decimal OtaCommissionRate = 0.18m,
    decimal BaselineOtaOccupancyPercent = 78m);

public sealed record AppliedRateRuleItem(
    string Id,
    string LabelEn,
    int? DeltaPercent,
    bool Active);

public sealed record RateRulesEvaluationResponse(
    string VillaId,
    string VillaCode,
    string VillaNameEn,
    int Nights,
    long BaseAdrVnd,
    decimal BaseAdrUsd,
    int RawStackedAdjustmentPercent,
    int EffectiveAdjustmentPercent,
    bool FloorGuardrailApplied,
    bool CapGuardrailApplied,
    long MinAdrFloorVnd,
    long MaxAdrCapVnd,
    long GrossAdjustedAdrVnd,
    decimal GrossAdjustedAdrUsd,
    long DirectPerksTotalStayVnd,
    long DirectPerksCostPerNightVnd,
    long DirectSettlementFeePerNightVnd,
    long NetEffectiveDirectAdrVnd,
    decimal NetEffectiveDirectAdrUsd,
    decimal OtaCommissionRate,
    long OtaCommissionPerNightVnd,
    long OtaNetAdrVnd,
    decimal OtaNetAdrUsd,
    long DirectMarginRecoveryPerNightVnd,
    decimal DirectMarginRecoveryPerNightUsd,
    long StayDirectMarginRecoveryVnd,
    decimal StayDirectMarginRecoveryUsd,
    decimal BaselineOtaOccupancyPercent,
    decimal BreakevenOccupancyVsOtaPercent,
    decimal OccupancyCushionPoints,
    bool DirectBeatsOta,
    IReadOnlyList<AppliedRateRuleItem> AppliedRules);
