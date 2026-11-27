using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

/// <summary>
/// Evaluates stacked seasonal hospitality rate rules with strict luxury ADR floor (-25%)
/// and peak ceiling (+45%) guardrails, Direct Web VIP Perks cost amortization,
/// 18% OTA margin recovery, and Breakeven Occupancy vs Booking.com / Agoda.
/// </summary>
public sealed class RateRulesOptimizerEngine
{
    public const int EarlyBird30DDeltaPercent = -15;
    public const int LongStay5NDeltaPercent = -12;
    public const int TetFestivePeakDeltaPercent = 45;

    public const int MinStackedAdjustmentPercent = -25; // Floor: 0.75x base ADR
    public const int MaxStackedAdjustmentPercent = 45;  // Cap: 1.45x base ADR

    public const long DirectAirportTransferCostVnd = 4_200_000L;
    public const long DirectDailyBreakfastCostVnd = 1_200_000L;

    public static string? ValidateRequest(RateRulesEvaluationRequest request)
    {
        if (string.IsNullOrWhiteSpace(request.VillaId))
            return "VillaId is required (either 'all' or a valid villa id).";
        if (!string.Equals(request.VillaId, "all", StringComparison.OrdinalIgnoreCase) &&
            VillaCatalog.FindVilla(request.VillaId) is null)
            return $"Unknown villaId '{request.VillaId}'.";
        if (request.Nights < 1 || request.Nights > 30)
            return "Nights must be between 1 and 30.";
        if (request.WeekendSurgePercent < 0 || request.WeekendSurgePercent > 20)
            return "WeekendSurgePercent must be between 0 and 20.";
        if (request.OtaCommissionRate < 0.05m || request.OtaCommissionRate > 0.35m)
            return "OtaCommissionRate must be between 0.05 and 0.35.";
        if (request.BaselineOtaOccupancyPercent < 30m || request.BaselineOtaOccupancyPercent > 98m)
            return "BaselineOtaOccupancyPercent must be between 30 and 98.";

        return null;
    }

    public RateRulesEvaluationResponse Evaluate(RateRulesEvaluationRequest request)
    {
        var nights = Math.Clamp(request.Nights, 1, 30);
        var weekendSurge = Math.Clamp(request.WeekendSurgePercent, 0, 20);
        var otaRate = Math.Clamp(request.OtaCommissionRate, 0.05m, 0.35m);
        var baselineOtaOcc = Math.Round(Math.Clamp(request.BaselineOtaOccupancyPercent, 30m, 98m), 1, MidpointRounding.AwayFromZero);

        var (resolvedId, villaCode, villaNameEn, baseAdrVnd) = ResolveScope(request.VillaId);

        var earlyBirdDelta = request.EarlyBird30D ? EarlyBird30DDeltaPercent : 0;
        var longStayDelta = request.LongStay5N ? LongStay5NDeltaPercent : 0;
        var tetPeakDelta = request.TetFestivePeak ? TetFestivePeakDeltaPercent : 0;

        var rawStackedPercent = earlyBirdDelta + longStayDelta + tetPeakDelta + weekendSurge;
        var floorGuardrailApplied = rawStackedPercent < MinStackedAdjustmentPercent;
        var capGuardrailApplied = rawStackedPercent > MaxStackedAdjustmentPercent;
        var effectiveAdjustmentPercent = Math.Clamp(
            rawStackedPercent,
            MinStackedAdjustmentPercent,
            MaxStackedAdjustmentPercent);

        var minAdrFloorVnd = DynamicPricingEngine.RoundToNearest10k(
            baseAdrVnd * (1m + MinStackedAdjustmentPercent / 100m));
        var maxAdrCapVnd = DynamicPricingEngine.RoundToNearest10k(
            baseAdrVnd * (1m + MaxStackedAdjustmentPercent / 100m));
        var grossAdjustedAdrVnd = DynamicPricingEngine.RoundToNearest10k(
            baseAdrVnd * (1m + effectiveAdjustmentPercent / 100m));

        var directPerksTotalStayVnd = request.DirectWebVipPerks
            ? DirectAirportTransferCostVnd + DirectDailyBreakfastCostVnd * nights
            : 0L;
        var directPerksCostPerNightVnd = request.DirectWebVipPerks
            ? (long)Math.Round((decimal)directPerksTotalStayVnd / nights, 0, MidpointRounding.AwayFromZero)
            : 0L;

        var directSettlementFeePerNightVnd = (long)Math.Round(
            grossAdjustedAdrVnd * VillaCatalog.DirectSettlementFeeRate,
            0,
            MidpointRounding.AwayFromZero);
        var netEffectiveDirectAdrVnd = Math.Max(
            100_000L,
            grossAdjustedAdrVnd - directSettlementFeePerNightVnd - directPerksCostPerNightVnd);

        var otaCommissionPerNightVnd = (long)Math.Round(
            grossAdjustedAdrVnd * otaRate,
            0,
            MidpointRounding.AwayFromZero);
        var otaNetAdrVnd = Math.Max(100_000L, grossAdjustedAdrVnd - otaCommissionPerNightVnd);

        var directMarginRecoveryPerNightVnd = netEffectiveDirectAdrVnd - otaNetAdrVnd;
        var stayDirectMarginRecoveryVnd = directMarginRecoveryPerNightVnd * nights;

        var rawBreakevenOcc = baselineOtaOcc * ((decimal)otaNetAdrVnd / Math.Max(1L, netEffectiveDirectAdrVnd));
        var breakevenOcc = Math.Round(Math.Clamp(rawBreakevenOcc, 10m, 100m), 1, MidpointRounding.AwayFromZero);
        var occupancyCushion = Math.Round(baselineOtaOcc - breakevenOcc, 1, MidpointRounding.AwayFromZero);

        IReadOnlyList<AppliedRateRuleItem> appliedRules =
        [
            new("early_bird_30d", "Early-Bird 30D+ (-15%)", EarlyBird30DDeltaPercent, request.EarlyBird30D),
            new("long_stay_5n", "Long-Stay 5N+ (-12%)", LongStay5NDeltaPercent, request.LongStay5N),
            new("tet_festive_peak", "Tet / Festive Peak (+45%)", TetFestivePeakDeltaPercent, request.TetFestivePeak),
            new("direct_web_vip_perks", "Direct Web VIP Perks (Transfer + Breakfast vs 18% OTA)", null, request.DirectWebVipPerks)
        ];

        return new RateRulesEvaluationResponse(
            VillaId: resolvedId,
            VillaCode: villaCode,
            VillaNameEn: villaNameEn,
            Nights: nights,
            BaseAdrVnd: baseAdrVnd,
            BaseAdrUsd: VillaCatalog.VndToUsd(baseAdrVnd),
            RawStackedAdjustmentPercent: rawStackedPercent,
            EffectiveAdjustmentPercent: effectiveAdjustmentPercent,
            FloorGuardrailApplied: floorGuardrailApplied,
            CapGuardrailApplied: capGuardrailApplied,
            MinAdrFloorVnd: minAdrFloorVnd,
            MaxAdrCapVnd: maxAdrCapVnd,
            GrossAdjustedAdrVnd: grossAdjustedAdrVnd,
            GrossAdjustedAdrUsd: VillaCatalog.VndToUsd(grossAdjustedAdrVnd),
            DirectPerksTotalStayVnd: directPerksTotalStayVnd,
            DirectPerksCostPerNightVnd: directPerksCostPerNightVnd,
            DirectSettlementFeePerNightVnd: directSettlementFeePerNightVnd,
            NetEffectiveDirectAdrVnd: netEffectiveDirectAdrVnd,
            NetEffectiveDirectAdrUsd: VillaCatalog.VndToUsd(netEffectiveDirectAdrVnd),
            OtaCommissionRate: otaRate,
            OtaCommissionPerNightVnd: otaCommissionPerNightVnd,
            OtaNetAdrVnd: otaNetAdrVnd,
            OtaNetAdrUsd: VillaCatalog.VndToUsd(otaNetAdrVnd),
            DirectMarginRecoveryPerNightVnd: directMarginRecoveryPerNightVnd,
            DirectMarginRecoveryPerNightUsd: VillaCatalog.VndToUsd(directMarginRecoveryPerNightVnd),
            StayDirectMarginRecoveryVnd: stayDirectMarginRecoveryVnd,
            StayDirectMarginRecoveryUsd: VillaCatalog.VndToUsd(stayDirectMarginRecoveryVnd),
            BaselineOtaOccupancyPercent: baselineOtaOcc,
            BreakevenOccupancyVsOtaPercent: breakevenOcc,
            OccupancyCushionPoints: occupancyCushion,
            DirectBeatsOta: netEffectiveDirectAdrVnd > otaNetAdrVnd,
            AppliedRules: appliedRules);
    }

    private static (string VillaId, string VillaCode, string VillaNameEn, long BaseAdrVnd) ResolveScope(string villaId)
    {
        if (string.Equals(villaId, "all", StringComparison.OrdinalIgnoreCase))
        {
            decimal weightedSum = 0m;
            var totalUnits = 0;
            foreach (var v in VillaCatalog.Villas)
            {
                weightedSum += v.BaseRateVnd * v.EstateInventoryUnits;
                totalUnits += v.EstateInventoryUnits;
            }
            var blendedAdr = DynamicPricingEngine.RoundToNearest10k(weightedSum / Math.Max(1, totalUnits));
            return ("all", "ALL-28", "Full 28-Villa Peninsula Estate", blendedAdr);
        }

        var found = VillaCatalog.FindVilla(villaId) ?? VillaCatalog.Villas[0];
        return (found.Id, found.Code, found.NameEn, found.BaseRateVnd);
    }
}
