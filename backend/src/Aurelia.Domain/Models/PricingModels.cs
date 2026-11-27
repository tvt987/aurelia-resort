namespace Aurelia.Domain.Models;

public sealed record PricingQuoteRequest(
    string VillaId,
    DateOnly CheckIn,
    DateOnly CheckOut,
    int Adults = 2,
    int Children = 0,
    IReadOnlyList<string>? AddOnIds = null,
    string? PromoCode = null,
    DateOnly? ReferenceToday = null);

public sealed record NightRateBreakdown(
    DateOnly Date,
    string SeasonTier,
    decimal SeasonMultiplier,
    bool IsWeekend,
    decimal WeekendMultiplier,
    long NightlyRateVnd);

public sealed record PromoEvaluationResult(
    string? AppliedCode,
    string Status,
    int DiscountPercent,
    long DiscountVnd,
    bool CapApplied,
    int? RequiredNights = null,
    int? RequiredLeadDays = null);

public sealed record AddOnLineItemResult(
    string Id,
    string NameEn,
    int Quantity,
    long UnitPriceVnd,
    long TotalVnd);

public sealed record PricingQuoteResult(
    bool Valid,
    string? ValidationError,
    string VillaId,
    string VillaCode,
    string VillaNameEn,
    DateOnly CheckIn,
    DateOnly CheckOut,
    int Nights,
    int Adults,
    int Children,
    int TotalGuests,
    int LeadDays,
    IReadOnlyList<NightRateBreakdown> NightBreakdowns,
    long AverageNightlyVnd,
    long RoomBaseSubtotalVnd,
    int ExtraGuests,
    long ExtraGuestSubtotalVnd,
    long RoomGrossSubtotalVnd,
    PromoEvaluationResult Promo,
    long RoomNetSubtotalVnd,
    IReadOnlyList<AddOnLineItemResult> AddOnItems,
    long AddOnsSubtotalVnd,
    long TaxableSubtotalVnd,
    long ServiceChargeVnd,
    long VatVnd,
    long GrandTotalVnd,
    decimal GrandTotalUsd,
    long DepositVnd,
    decimal DepositUsd,
    long BalanceOnArrivalVnd,
    DateOnly FreeCancellationUntil,
    bool ComplimentaryTransferUnlocked);
