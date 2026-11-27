using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

public sealed class DynamicPricingEngine
{
    public const int MaxStayNights = 30;

    /// <summary>
    /// Phu Quoc coastal hospitality seasonal calendar:
    /// - Peak Festive: Dec 20 – Jan 10, Feb 1 – Feb 15, Apr 28 – May 3 (1.28x)
    /// - Green Tropical Season: May 4 – Oct 31 (0.90x)
    /// - High Dry Season: remaining dates (1.00x)
    /// </summary>
    public static (string Tier, decimal Multiplier) GetSeasonForDate(DateOnly date)
    {
        var month = date.Month;
        var day = date.Day;

        var isFestiveDecJan = (month == 12 && day >= 20) || (month == 1 && day <= 10);
        var isLunarFebPeak = month == 2 && day >= 1 && day <= 15;
        var isSpringHolidayPeak = (month == 4 && day >= 28) || (month == 5 && day <= 3);

        if (isFestiveDecJan || isLunarFebPeak || isSpringHolidayPeak)
        {
            return ("peak", 1.28m);
        }

        if (month >= 5 && month <= 10)
        {
            return ("green", 0.90m);
        }

        return ("high", 1.00m);
    }

    public static NightRateBreakdown GetNightBreakdown(VillaCategory villa, DateOnly date)
    {
        var (tier, seasonMultiplier) = GetSeasonForDate(date);
        var isWeekend = date.DayOfWeek is DayOfWeek.Friday or DayOfWeek.Saturday;
        var weekendMultiplier = isWeekend ? 1.12m : 1.00m;

        var rawRate = villa.BaseRateVnd * seasonMultiplier * weekendMultiplier;
        var nightlyRateVnd = RoundToNearest10k(rawRate);

        return new NightRateBreakdown(
            Date: date,
            SeasonTier: tier,
            SeasonMultiplier: seasonMultiplier,
            IsWeekend: isWeekend,
            WeekendMultiplier: weekendMultiplier,
            NightlyRateVnd: nightlyRateVnd);
    }

    public static PromoEvaluationResult EvaluatePromoCode(
        string? rawCode,
        long roomGrossSubtotalVnd,
        int nights,
        int leadDays)
    {
        var normalized = (rawCode ?? string.Empty).Trim().ToUpperInvariant();
        if (string.IsNullOrEmpty(normalized))
        {
            return new PromoEvaluationResult(null, "none", 0, 0, false);
        }

        if (!VillaCatalog.PromoCodes.TryGetValue(normalized, out var rule))
        {
            return new PromoEvaluationResult(null, "invalid_code", 0, 0, false);
        }

        if (nights < rule.MinNights)
        {
            return new PromoEvaluationResult(
                null,
                "min_nights_not_met",
                rule.DiscountPercent,
                0,
                false,
                RequiredNights: rule.MinNights);
        }

        if (leadDays < rule.MinLeadDays)
        {
            return new PromoEvaluationResult(
                null,
                "min_lead_days_not_met",
                rule.DiscountPercent,
                0,
                false,
                RequiredLeadDays: rule.MinLeadDays);
        }

        var rawDiscount = (long)Math.Round(
            roomGrossSubtotalVnd * (rule.DiscountPercent / 100m),
            0,
            MidpointRounding.AwayFromZero);
        var capApplied = rawDiscount > rule.MaxDiscountVnd;
        var discountVnd = Math.Min(rawDiscount, rule.MaxDiscountVnd);

        return new PromoEvaluationResult(
            AppliedCode: rule.Code,
            Status: "valid",
            DiscountPercent: rule.DiscountPercent,
            DiscountVnd: discountVnd,
            CapApplied: capApplied);
    }

    public PricingQuoteResult CalculateQuote(PricingQuoteRequest request)
    {
        var villa = VillaCatalog.FindVilla(request.VillaId);
        var today = request.ReferenceToday ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var nights = request.CheckOut.DayNumber - request.CheckIn.DayNumber;
        var leadDays = Math.Max(0, request.CheckIn.DayNumber - today.DayNumber);

        if (villa is null)
        {
            return InvalidQuote("INVALID_VILLA", VillaCatalog.Villas[0], request, leadDays);
        }

        if (nights <= 0)
        {
            return InvalidQuote("CHECKOUT_BEFORE_CHECKIN", villa, request, leadDays);
        }

        if (nights > MaxStayNights)
        {
            return InvalidQuote("MAX_STAY_EXCEEDED", villa, request, leadDays);
        }

        if (request.Adults < 1)
        {
            return InvalidQuote("MIN_ONE_ADULT", villa, request, leadDays);
        }

        if (request.Adults > villa.MaxAdults)
        {
            return InvalidQuote("EXCEEDS_MAX_ADULTS", villa, request, leadDays);
        }

        var safeChildren = Math.Max(0, request.Children);
        var totalGuests = request.Adults + safeChildren;
        if (totalGuests > villa.MaxGuests)
        {
            return InvalidQuote("EXCEEDS_MAX_GUESTS", villa, request, leadDays);
        }

        var breakdowns = new List<NightRateBreakdown>(nights);
        for (var i = 0; i < nights; i++)
        {
            breakdowns.Add(GetNightBreakdown(villa, request.CheckIn.AddDays(i)));
        }

        var roomBaseSubtotalVnd = breakdowns.Sum(b => b.NightlyRateVnd);
        var extraGuests = Math.Max(0, totalGuests - villa.BaseOccupancy);
        var extraGuestSubtotalVnd = extraGuests * villa.ExtraGuestFeeVnd * nights;
        var roomGrossSubtotalVnd = roomBaseSubtotalVnd + extraGuestSubtotalVnd;

        var promo = EvaluatePromoCode(request.PromoCode, roomGrossSubtotalVnd, nights, leadDays);
        var roomNetSubtotalVnd = Math.Max(0, roomGrossSubtotalVnd - promo.DiscountVnd);

        var addOnItems = new List<AddOnLineItemResult>();
        if (request.AddOnIds is { Count: > 0 })
        {
            foreach (var addOnId in request.AddOnIds.Distinct(StringComparer.OrdinalIgnoreCase))
            {
                var def = VillaCatalog.FindAddOn(addOnId);
                if (def is null) continue;

                var qty = def.PricingMode switch
                {
                    AddOnPricingMode.PerGuest => Math.Max(1, totalGuests),
                    AddOnPricingMode.PerNight => Math.Max(1, nights),
                    _ => 1
                };
                addOnItems.Add(new AddOnLineItemResult(
                    Id: def.Id,
                    NameEn: def.NameEn,
                    Quantity: qty,
                    UnitPriceVnd: def.PriceVnd,
                    TotalVnd: def.PriceVnd * qty));
            }
        }

        var addOnsSubtotalVnd = addOnItems.Sum(a => a.TotalVnd);
        var taxableSubtotalVnd = roomNetSubtotalVnd + addOnsSubtotalVnd;

        // Vietnam 5-star hospitality standard: 5% Service Charge + 10% compounded VAT on (Net + Service Charge)
        var serviceChargeVnd = (long)Math.Round(taxableSubtotalVnd * VillaCatalog.ServiceChargeRate, 0, MidpointRounding.AwayFromZero);
        var vatVnd = (long)Math.Round((taxableSubtotalVnd + serviceChargeVnd) * VillaCatalog.VatRate, 0, MidpointRounding.AwayFromZero);
        var grandTotalVnd = taxableSubtotalVnd + serviceChargeVnd + vatVnd;
        var grandTotalUsd = VillaCatalog.VndToUsd(grandTotalVnd);

        var depositVnd = RoundToNearest10k(grandTotalVnd * VillaCatalog.DepositRatio);
        var depositUsd = VillaCatalog.VndToUsd(depositVnd);
        var balanceOnArrivalVnd = Math.Max(0, grandTotalVnd - depositVnd);
        var averageNightlyVnd = (long)Math.Round((decimal)roomBaseSubtotalVnd / nights, 0, MidpointRounding.AwayFromZero);

        return new PricingQuoteResult(
            Valid: true,
            ValidationError: null,
            VillaId: villa.Id,
            VillaCode: villa.Code,
            VillaNameEn: villa.NameEn,
            CheckIn: request.CheckIn,
            CheckOut: request.CheckOut,
            Nights: nights,
            Adults: request.Adults,
            Children: safeChildren,
            TotalGuests: totalGuests,
            LeadDays: leadDays,
            NightBreakdowns: breakdowns,
            AverageNightlyVnd: averageNightlyVnd,
            RoomBaseSubtotalVnd: roomBaseSubtotalVnd,
            ExtraGuests: extraGuests,
            ExtraGuestSubtotalVnd: extraGuestSubtotalVnd,
            RoomGrossSubtotalVnd: roomGrossSubtotalVnd,
            Promo: promo,
            RoomNetSubtotalVnd: roomNetSubtotalVnd,
            AddOnItems: addOnItems,
            AddOnsSubtotalVnd: addOnsSubtotalVnd,
            TaxableSubtotalVnd: taxableSubtotalVnd,
            ServiceChargeVnd: serviceChargeVnd,
            VatVnd: vatVnd,
            GrandTotalVnd: grandTotalVnd,
            GrandTotalUsd: grandTotalUsd,
            DepositVnd: depositVnd,
            DepositUsd: depositUsd,
            BalanceOnArrivalVnd: balanceOnArrivalVnd,
            FreeCancellationUntil: request.CheckIn.AddDays(-7),
            ComplimentaryTransferUnlocked: nights >= 3 || villa.Bedrooms >= 3);
    }

    public static long RoundToNearest10k(decimal amount) =>
        (long)Math.Round(amount / 10_000m, 0, MidpointRounding.AwayFromZero) * 10_000L;

    private static PricingQuoteResult InvalidQuote(
        string errorCode,
        VillaCategory fallbackVilla,
        PricingQuoteRequest req,
        int leadDays)
    {
        return new PricingQuoteResult(
            Valid: false,
            ValidationError: errorCode,
            VillaId: req.VillaId,
            VillaCode: fallbackVilla.Code,
            VillaNameEn: fallbackVilla.NameEn,
            CheckIn: req.CheckIn,
            CheckOut: req.CheckOut,
            Nights: 0,
            Adults: req.Adults,
            Children: Math.Max(0, req.Children),
            TotalGuests: Math.Max(0, req.Adults) + Math.Max(0, req.Children),
            LeadDays: leadDays,
            NightBreakdowns: Array.Empty<NightRateBreakdown>(),
            AverageNightlyVnd: fallbackVilla.BaseRateVnd,
            RoomBaseSubtotalVnd: 0,
            ExtraGuests: 0,
            ExtraGuestSubtotalVnd: 0,
            RoomGrossSubtotalVnd: 0,
            Promo: new PromoEvaluationResult(null, "none", 0, 0, false),
            RoomNetSubtotalVnd: 0,
            AddOnItems: Array.Empty<AddOnLineItemResult>(),
            AddOnsSubtotalVnd: 0,
            TaxableSubtotalVnd: 0,
            ServiceChargeVnd: 0,
            VatVnd: 0,
            GrandTotalVnd: 0,
            GrandTotalUsd: 0m,
            DepositVnd: 0,
            DepositUsd: 0m,
            BalanceOnArrivalVnd: 0,
            FreeCancellationUntil: req.CheckIn,
            ComplimentaryTransferUnlocked: false);
    }
}
