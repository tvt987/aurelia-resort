namespace Aurelia.Domain.Models;

public sealed record VillaCategory(
    string Id,
    string Code,
    string NameEn,
    string NameVi,
    string ViewType,
    int Bedrooms,
    int AreaSqm,
    int PoolLengthM,
    int ElevationM,
    string SunsetBearing,
    bool DirectSunset,
    long BaseRateVnd,
    int BaseOccupancy,
    int MaxAdults,
    int MaxGuests,
    long ExtraGuestFeeVnd,
    int AvailableUnits,
    int EstateInventoryUnits);

public enum AddOnPricingMode
{
    PerStay,
    PerGuest,
    PerNight
}

public sealed record CuratedAddOn(
    string Id,
    string Category,
    string NameEn,
    long PriceVnd,
    AddOnPricingMode PricingMode);

public sealed record PromoRule(
    string Code,
    int DiscountPercent,
    long MaxDiscountVnd,
    int MinNights,
    int MinLeadDays);
