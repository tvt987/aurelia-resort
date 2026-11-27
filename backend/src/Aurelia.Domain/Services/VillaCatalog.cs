using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

public static class VillaCatalog
{
    public const decimal ExchangeRateVndPerUsd = 25_400m;
    public const decimal ServiceChargeRate = 0.05m;
    public const decimal VatRate = 0.10m;
    public const decimal DepositRatio = 0.30m;
    public const decimal DefaultOtaCommissionRate = 0.18m;
    public const decimal DirectSettlementFeeRate = 0.012m;

    public static readonly IReadOnlyList<VillaCategory> Villas =
    [
        new VillaCategory(
            Id: "oceanfront-pool",
            Code: "V-01",
            NameEn: "Oceanfront Infinity Pool Villa",
            NameVi: "Biet Thu Ho Boi Vo Cuc Sat Bien",
            ViewType: "oceanfront",
            Bedrooms: 1,
            AreaSqm: 240,
            PoolLengthM: 12,
            ElevationM: 4,
            SunsetBearing: "268° WSW",
            DirectSunset: true,
            BaseRateVnd: 21_800_000,
            BaseOccupancy: 2,
            MaxAdults: 3,
            MaxGuests: 4,
            ExtraGuestFeeVnd: 3_200_000,
            AvailableUnits: 3,
            EstateInventoryUnits: 8),
        new VillaCategory(
            Id: "cliffside-horizon",
            Code: "V-02",
            NameEn: "Cliffside Sunset Horizon Suite",
            NameVi: "Suite Vach Da Don Hoang Hon",
            ViewType: "cliffside",
            Bedrooms: 1,
            AreaSqm: 265,
            PoolLengthM: 11,
            ElevationM: 24,
            SunsetBearing: "274° W",
            DirectSunset: true,
            BaseRateVnd: 24_500_000,
            BaseOccupancy: 2,
            MaxAdults: 2,
            MaxGuests: 3,
            ExtraGuestFeeVnd: 3_500_000,
            AvailableUnits: 2,
            EstateInventoryUnits: 6),
        new VillaCategory(
            Id: "lagoon-garden",
            Code: "V-03",
            NameEn: "Lagoon Garden Pool Villa",
            NameVi: "Biet Thu Vuon Pha & Ho Boi Rieng",
            ViewType: "lagoon",
            Bedrooms: 1,
            AreaSqm: 185,
            PoolLengthM: 9,
            ElevationM: 8,
            SunsetBearing: "252° WSW",
            DirectSunset: false,
            BaseRateVnd: 14_500_000,
            BaseOccupancy: 2,
            MaxAdults: 3,
            MaxGuests: 3,
            ExtraGuestFeeVnd: 2_400_000,
            AvailableUnits: 4,
            EstateInventoryUnits: 7),
        new VillaCategory(
            Id: "beachfront-two-bed",
            Code: "V-04",
            NameEn: "Two-Bedroom Beachfront Residence",
            NameVi: "Dinh Thu 2 Phong Ngu Mat Bien",
            ViewType: "oceanfront",
            Bedrooms: 2,
            AreaSqm: 380,
            PoolLengthM: 16,
            ElevationM: 5,
            SunsetBearing: "264° WSW",
            DirectSunset: true,
            BaseRateVnd: 36_000_000,
            BaseOccupancy: 4,
            MaxAdults: 5,
            MaxGuests: 6,
            ExtraGuestFeeVnd: 3_800_000,
            AvailableUnits: 2,
            EstateInventoryUnits: 4),
        new VillaCategory(
            Id: "peninsula-three-bed",
            Code: "V-05",
            NameEn: "Three-Bedroom Peninsula Sanctuary",
            NameVi: "Thanh Dia Ban Dao 3 Phong Ngu",
            ViewType: "cliffside",
            Bedrooms: 3,
            AreaSqm: 540,
            PoolLengthM: 18,
            ElevationM: 18,
            SunsetBearing: "270° W",
            DirectSunset: true,
            BaseRateVnd: 52_000_000,
            BaseOccupancy: 6,
            MaxAdults: 7,
            MaxGuests: 8,
            ExtraGuestFeeVnd: 4_200_000,
            AvailableUnits: 1,
            EstateInventoryUnits: 2),
        new VillaCategory(
            Id: "imperial-headland",
            Code: "V-06",
            NameEn: "Aurelia Imperial Headland Estate",
            NameVi: "Dinh Thu Hoang Gia Mui Bien Aurelia",
            ViewType: "cliffside",
            Bedrooms: 4,
            AreaSqm: 820,
            PoolLengthM: 22,
            ElevationM: 32,
            SunsetBearing: "278° WNW",
            DirectSunset: true,
            BaseRateVnd: 84_000_000,
            BaseOccupancy: 8,
            MaxAdults: 10,
            MaxGuests: 12,
            ExtraGuestFeeVnd: 4_800_000,
            AvailableUnits: 1,
            EstateInventoryUnits: 1)
    ];

    public static readonly IReadOnlyList<CuratedAddOn> CuratedAddOns =
    [
        new CuratedAddOn("sunset-yacht", "yacht", "Private 52ft Sunset Yacht Charter", 18_500_000, AddOnPricingMode.PerStay),
        new CuratedAddOn("airport-limousine", "transfer", "Phu Quoc Airport Maybach Limousine", 4_200_000, AddOnPricingMode.PerStay),
        new CuratedAddOn("floating-breakfast", "culinary", "Floating Champagne Breakfast", 2_400_000, AddOnPricingMode.PerStay),
        new CuratedAddOn("couples-spa", "wellness", "Couples Aromatherapy & Sound Bath Spa", 6_800_000, AddOnPricingMode.PerStay),
        new CuratedAddOn("beach-firelight", "culinary", "Beachfront Firelight Lobster & Wagyu Grill", 9_500_000, AddOnPricingMode.PerStay),
        new CuratedAddOn("sommelier-tasting", "culinary", "In-Villa Rare Vintage Sommelier Tasting", 2_600_000, AddOnPricingMode.PerGuest)
    ];

    public static readonly IReadOnlyDictionary<string, PromoRule> PromoCodes = new Dictionary<string, PromoRule>(StringComparer.OrdinalIgnoreCase)
    {
        ["AURELIA15"] = new PromoRule("AURELIA15", 15, 15_000_000, 2, 0),
        ["HONEYMOON"] = new PromoRule("HONEYMOON", 12, 12_000_000, 3, 0),
        ["EARLYBIRD10"] = new PromoRule("EARLYBIRD10", 10, 10_000_000, 2, 30)
    };

    public static VillaCategory? FindVilla(string villaId) =>
        Villas.FirstOrDefault(v => string.Equals(v.Id, villaId, StringComparison.OrdinalIgnoreCase));

    public static CuratedAddOn? FindAddOn(string addOnId) =>
        CuratedAddOns.FirstOrDefault(a => string.Equals(a.Id, addOnId, StringComparison.OrdinalIgnoreCase));

    public static IReadOnlyList<string> GetUnitCodesForVilla(VillaCategory villa)
    {
        var codes = new List<string>(villa.AvailableUnits);
        for (var i = 1; i <= villa.AvailableUnits; i++)
        {
            codes.Add($"{villa.Code}-U{i}");
        }
        return codes;
    }

    public static decimal VndToUsd(long amountVnd) =>
        Math.Round(amountVnd / ExchangeRateVndPerUsd, 2, MidpointRounding.AwayFromZero);
}
