using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

public sealed class RevParYieldAnalyzer
{
    public const int MinHorizonDays = 7;
    public const int MaxHorizonDays = 60;
    public const int MinPeakSurgePercent = 0;
    public const int MaxPeakSurgePercent = 45;
    public const int MinDirectDiscountPercent = 0;
    public const int MaxDirectDiscountPercent = 15;
    public const int MinStayNights = 1;
    public const int MaxStayNights = 5;

    public static string? ValidateRequest(YieldForecastRequest request)
    {
        if (request.HorizonDays < MinHorizonDays || request.HorizonDays > MaxHorizonDays)
            return $"HorizonDays must be between {MinHorizonDays} and {MaxHorizonDays}.";
        if (request.PeakWeekendSurgePercent < MinPeakSurgePercent || request.PeakWeekendSurgePercent > MaxPeakSurgePercent)
            return $"PeakWeekendSurgePercent must be between {MinPeakSurgePercent} and {MaxPeakSurgePercent}.";
        if (request.DirectBookingDiscountPercent < MinDirectDiscountPercent || request.DirectBookingDiscountPercent > MaxDirectDiscountPercent)
            return $"DirectBookingDiscountPercent must be between {MinDirectDiscountPercent} and {MaxDirectDiscountPercent}.";
        if (request.MinStayNights < MinStayNights || request.MinStayNights > MaxStayNights)
            return $"MinStayNights must be between {MinStayNights} and {MaxStayNights}.";
        if (request.OtaCommissionRate < 0.05m || request.OtaCommissionRate > 0.35m)
            return "OtaCommissionRate must be between 0.05 and 0.35.";
        if (!string.Equals(request.VillaId, "all", StringComparison.OrdinalIgnoreCase) &&
            VillaCatalog.FindVilla(request.VillaId) is null)
            return $"Unknown villaId '{request.VillaId}'.";

        return null;
    }

    public YieldForecastResponse Forecast(YieldForecastRequest request)
    {
        var startDate = request.StartDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var horizonDays = Math.Clamp(request.HorizonDays, MinHorizonDays, MaxHorizonDays);
        var surgePercent = Math.Clamp(request.PeakWeekendSurgePercent, MinPeakSurgePercent, MaxPeakSurgePercent);
        var discountPercent = Math.Clamp(request.DirectBookingDiscountPercent, MinDirectDiscountPercent, MaxDirectDiscountPercent);
        var minStay = Math.Clamp(request.MinStayNights, MinStayNights, MaxStayNights);
        var otaRate = Math.Clamp(request.OtaCommissionRate, 0.05m, 0.35m);

        var isAll = string.Equals(request.VillaId, "all", StringComparison.OrdinalIgnoreCase);
        var targetVillas = isAll
            ? VillaCatalog.Villas
            : [VillaCatalog.FindVilla(request.VillaId) ?? VillaCatalog.Villas[0]];

        var resolvedId = isAll ? "all" : targetVillas[0].Id;
        var scopeNameEn = isAll ? "Full 28-Villa Peninsula Estate" : targetVillas[0].NameEn;
        var totalUnits = targetVillas.Sum(v => v.EstateInventoryUnits);

        var directSharePercent = (int)Math.Round(
            Math.Clamp(42m + discountPercent * 2.5m, 35m, 82m),
            0,
            MidpointRounding.AwayFromZero);

        var extraMinStay = minStay - 1;
        var minStayAdrBonus = 1m + extraMinStay * 0.016m;

        var days = new List<YieldDayForecast>(horizonDays);

        for (var i = 0; i < horizonDays; i++)
        {
            var date = startDate.AddDays(i);
            var (seasonTier, seasonMultiplier) = DynamicPricingEngine.GetSeasonForDate(date);
            var isWeekend = date.DayOfWeek is DayOfWeek.Friday or DayOfWeek.Saturday;
            var isPeakOrWeekend = isWeekend || seasonTier == "peak";

            decimal weightedBaseRate = 0m;
            foreach (var villa in targetVillas)
            {
                weightedBaseRate += villa.BaseRateVnd * seasonMultiplier * villa.EstateInventoryUnits;
            }
            var basePortfolioRate = weightedBaseRate / Math.Max(1, totalUnits);

            var seasonOccOffset = seasonTier == "peak" ? 14m : seasonTier == "green" ? -7m : 4m;
            var weekendOccOffset = isWeekend ? 15m : date.DayOfWeek == DayOfWeek.Thursday ? 5m : -2m;
            var waveOffset = DeterministicDayWave($"{resolvedId}|{date:yyyy-MM-dd}|revpar-v3");
            var baselineOcc = Math.Clamp(66m + seasonOccOffset + weekendOccOffset + waveOffset, 44m, 93m);

            var surgeWeight = isPeakOrWeekend
                ? 1.0m
                : date.DayOfWeek is DayOfWeek.Thursday or DayOfWeek.Sunday
                    ? 0.2m
                    : 0.0m;

            var effectiveSurgeMultiplier = 1m + (surgePercent / 100m) * surgeWeight;
            var grossAdrVnd = DynamicPricingEngine.RoundToNearest10k(
                basePortfolioRate * effectiveSurgeMultiplier * minStayAdrBonus);

            var surgeOccPenalty = surgePercent * surgeWeight * 0.26m;
            var directDiscountOccLift = discountPercent * 0.35m;
            var minStayOccPenalty = extraMinStay * (isPeakOrWeekend ? 1.1m : 2.4m);

            var otaOcc = Math.Clamp(baselineOcc - surgeOccPenalty - minStayOccPenalty, 28m, 97m);
            var directOcc = Math.Clamp(otaOcc + directDiscountOccLift, 30m, 98m);

            var otaNetAdrVnd = (long)Math.Round(grossAdrVnd * (1m - otaRate), 0, MidpointRounding.AwayFromZero);
            var directNetAdrVnd = (long)Math.Round(
                grossAdrVnd * (1m - discountPercent / 100m) * (1m - VillaCatalog.DirectSettlementFeeRate),
                0,
                MidpointRounding.AwayFromZero);

            var otaNetRevParVnd = (long)Math.Round(otaNetAdrVnd * (otaOcc / 100m), 0, MidpointRounding.AwayFromZero);
            var directNetRevParVnd = (long)Math.Round(directNetAdrVnd * (directOcc / 100m), 0, MidpointRounding.AwayFromZero);

            var dailyProfitRecoveryVnd = (directNetRevParVnd - otaNetRevParVnd) * totalUnits;
            var occupiedVillas = Math.Round((directOcc / 100m) * totalUnits, 1, MidpointRounding.AwayFromZero);

            days.Add(new YieldDayForecast(
                DayIndex: i + 1,
                Date: date,
                SeasonTier: seasonTier,
                IsWeekend: isWeekend,
                BaselineOccupancyPercent: Math.Round(baselineOcc, 1, MidpointRounding.AwayFromZero),
                ProjectedOccupancyPercent: Math.Round(directOcc, 1, MidpointRounding.AwayFromZero),
                GrossAdrVnd: grossAdrVnd,
                DirectNetAdrVnd: directNetAdrVnd,
                OtaNetAdrVnd: otaNetAdrVnd,
                DirectNetRevParVnd: directNetRevParVnd,
                OtaNetRevParVnd: otaNetRevParVnd,
                DailyProfitRecoveryVnd: dailyProfitRecoveryVnd,
                OccupiedVillas: occupiedVillas));
        }

        var count = Math.Max(1, days.Count);
        var avgOcc = Math.Round(days.Average(d => d.ProjectedOccupancyPercent), 1, MidpointRounding.AwayFromZero);
        var avgGrossAdr = (long)Math.Round(days.Average(d => (decimal)d.GrossAdrVnd), 0, MidpointRounding.AwayFromZero);
        var avgDirectAdr = (long)Math.Round(days.Average(d => (decimal)d.DirectNetAdrVnd), 0, MidpointRounding.AwayFromZero);
        var avgOtaAdr = (long)Math.Round(days.Average(d => (decimal)d.OtaNetAdrVnd), 0, MidpointRounding.AwayFromZero);
        var avgDirectRevPar = (long)Math.Round(days.Average(d => (decimal)d.DirectNetRevParVnd), 0, MidpointRounding.AwayFromZero);
        var avgOtaRevPar = (long)Math.Round(days.Average(d => (decimal)d.OtaNetRevParVnd), 0, MidpointRounding.AwayFromZero);

        var revParLiftVnd = avgDirectRevPar - avgOtaRevPar;
        var revParLiftPct = avgOtaRevPar > 0
            ? Math.Round((decimal)revParLiftVnd / avgOtaRevPar * 100m, 1, MidpointRounding.AwayFromZero)
            : 0m;

        var monthlyDirectRev = days.Sum(d => d.DirectNetRevParVnd * totalUnits);
        var monthlyOtaRev = days.Sum(d => d.OtaNetRevParVnd * totalUnits);
        var monthlyRecovery = monthlyDirectRev - monthlyOtaRev;
        var annualizedRecovery = (long)Math.Round((decimal)monthlyRecovery / count * 365m, 0, MidpointRounding.AwayFromZero);
        var peakDay = days.MaxBy(d => d.DirectNetRevParVnd) ?? days[0];

        return new YieldForecastResponse(
            VillaId: resolvedId,
            VillaNameEn: scopeNameEn,
            InventoryUnits: totalUnits,
            StartDate: startDate,
            HorizonDays: horizonDays,
            PeakWeekendSurgePercent: surgePercent,
            DirectBookingDiscountPercent: discountPercent,
            MinStayNights: minStay,
            OtaCommissionRate: otaRate,
            DirectChannelSharePercent: directSharePercent,
            AvgOccupancyPercent: avgOcc,
            AvgGrossAdrVnd: avgGrossAdr,
            AvgDirectNetAdrVnd: avgDirectAdr,
            AvgOtaNetAdrVnd: avgOtaAdr,
            AvgDirectNetRevParVnd: avgDirectRevPar,
            AvgDirectNetRevParUsd: VillaCatalog.VndToUsd(avgDirectRevPar),
            AvgOtaNetRevParVnd: avgOtaRevPar,
            AvgOtaNetRevParUsd: VillaCatalog.VndToUsd(avgOtaRevPar),
            RevParLiftVnd: revParLiftVnd,
            RevParLiftPercent: revParLiftPct,
            MonthlyDirectNetRevenueVnd: monthlyDirectRev,
            MonthlyOtaNetRevenueVnd: monthlyOtaRev,
            MonthlyProfitRecoveryVnd: monthlyRecovery,
            MonthlyProfitRecoveryUsd: VillaCatalog.VndToUsd(monthlyRecovery),
            AnnualizedProfitRecoveryVnd: annualizedRecovery,
            AnnualizedProfitRecoveryUsd: VillaCatalog.VndToUsd(annualizedRecovery),
            PeakRevParDay: peakDay,
            Days: days);
    }

    private static decimal DeterministicDayWave(string seedKey)
    {
        unchecked
        {
            uint hash = 2166136261u;
            foreach (var ch in seedKey)
            {
                hash ^= ch;
                hash *= 16777619u;
            }
            var normalized = hash % 1000u;
            return (normalized / 1000m) * 12m - 6m;
        }
    }
}
