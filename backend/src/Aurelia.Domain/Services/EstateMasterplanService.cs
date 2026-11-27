using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

/// <summary>
/// Architectural Bai Kem / Phu Quoc Peninsula estate site-plan service providing
/// villa coordinates, oceanfront elevation, infinity pool area, 258° WSW sunset azimuth,
/// beach proximity, and live occupancy status synchronized with VillaReservationConflictGuard.
/// </summary>
public sealed class EstateMasterplanService
{
    public const int CanonicalSunsetAzimuthDeg = 258;
    public const string CanonicalSunsetAzimuthLabel = "258° WSW";

    private sealed record VillaSiteMetadata(
        string VillaId,
        string ZoneEn,
        string ZoneVi,
        int SvgX,
        int SvgY,
        int PoolAreaSqm,
        int SunsetAzimuthDeg,
        string SunsetAzimuthLabel,
        int DistanceToBeachM,
        string DefaultOccupancyStatus);

    private static readonly IReadOnlyList<VillaSiteMetadata> VillaSites =
    [
        new("oceanfront-pool", "Turquoise Shoreline Cove", "Vinh Bo Bien Ngoc Lam", 342, 306, 48, 258, "258° WSW", 12, "available"),
        new("cliffside-horizon", "Infinity Cliffside Escarpment", "Vach Da Hoang Hon Phia Tay", 214, 230, 44, 262, "262° WSW", 28, "available"),
        new("lagoon-garden", "Lagoon Pavilions & Lotus Basin", "Phan Khu Vuon Pha & Ho Sen", 598, 236, 32, 254, "254° WSW", 85, "available"),
        new("beachfront-two-bed", "South Crescent Beachfront", "Dai Cat Vong Cung Phia Nam", 478, 358, 72, 258, "258° WSW", 10, "reserved"),
        new("peninsula-three-bed", "Upper Peninsula Promontory", "Thuong Dinh Mui Ban Dao", 284, 148, 90, 260, "260° WSW", 35, "vip_hold"),
        new("imperial-headland", "Imperial Western Headland", "Mui Da Hoang Gia Cuc Tay", 138, 168, 121, 258, "258° WSW", 42, "available")
    ];

    private static readonly IReadOnlyList<EstateLandmarkPin> Landmarks =
    [
        new("coral-reef-jetty", "L-01", "Coral Reef Jetty & Sunset Pier", "An Thoi Coral Reef", 424, 438, 2, 0, "258° WSW", true, "sunset-yacht"),
        new("holistic-spa-sanctuary", "L-02", "Holistic Spa Sanctuary", "Lotus Lagoon Basin", 682, 184, 10, 92, "258° WSW", false, "couples-spa"),
        new("private-beach-dining-deck", "L-03", "Private Beach Dining Deck", "Bai Kem White-Sand Crescent", 590, 344, 3, 4, "258° WSW", true, "beach-firelight"),
        new("arrival-helipad-pavilion", "L-04", "Private Helipad & Maybach Arrival Hub", "North Limestone Ridge", 786, 122, 36, 180, "264° WSW", false, "airport-limousine")
    ];

    private readonly VillaReservationConflictGuard _conflictGuard;

    public EstateMasterplanService(VillaReservationConflictGuard conflictGuard)
    {
        _conflictGuard = conflictGuard;
    }

    public EstateMasterplanResponse GetMasterplan(DateOnly? referenceDate = null)
    {
        var targetDate = referenceDate ?? DateOnly.FromDateTime(DateTime.UtcNow);
        var activeReservations = _conflictGuard.ListActiveReservations();

        var villaPins = new List<EstateVillaMasterplanPin>(VillaSites.Count);
        foreach (var site in VillaSites)
        {
            var villa = VillaCatalog.FindVilla(site.VillaId) ?? VillaCatalog.Villas[0];
            var occupiedOnDate = activeReservations.Count(r =>
                string.Equals(r.VillaId, villa.Id, StringComparison.OrdinalIgnoreCase) &&
                r.CheckIn <= targetDate &&
                targetDate < r.CheckOut);

            var remainingUnits = Math.Max(0, villa.AvailableUnits - occupiedOnDate);
            var status = site.DefaultOccupancyStatus;
            if (occupiedOnDate > 0 && remainingUnits == 0)
            {
                status = "reserved";
            }
            else if (occupiedOnDate > 0 && string.Equals(status, "available", StringComparison.Ordinal))
            {
                status = remainingUnits <= 1 ? "reserved" : "available";
            }

            villaPins.Add(new EstateVillaMasterplanPin(
                VillaId: villa.Id,
                Code: villa.Code,
                NameEn: villa.NameEn,
                NameVi: villa.NameVi,
                ZoneEn: site.ZoneEn,
                ZoneVi: site.ZoneVi,
                SvgX: site.SvgX,
                SvgY: site.SvgY,
                ElevationM: villa.ElevationM,
                PoolAreaSqm: site.PoolAreaSqm,
                PoolLengthM: villa.PoolLengthM,
                SunsetAzimuthDeg: site.SunsetAzimuthDeg,
                SunsetAzimuthLabel: site.SunsetAzimuthLabel,
                DirectSunset: villa.DirectSunset,
                DistanceToBeachM: site.DistanceToBeachM,
                OccupancyStatus: status,
                AvailableUnits: remainingUnits,
                EstateInventoryUnits: villa.EstateInventoryUnits,
                BaseRateVnd: villa.BaseRateVnd,
                BaseRateUsd: VillaCatalog.VndToUsd(villa.BaseRateVnd),
                Bedrooms: villa.Bedrooms,
                AreaSqm: villa.AreaSqm,
                MaxGuests: villa.MaxGuests));
        }

        return new EstateMasterplanResponse(
            Resort: "Aurelia Phu Quoc Resort & Villas",
            Peninsula: "Bai Kem South Peninsula, Phu Quoc, Vietnam",
            Coordinates: "10°02'18\"N 104°02'04\"E",
            CanonicalSunsetAzimuthDeg: CanonicalSunsetAzimuthDeg,
            CanonicalSunsetAzimuthLabel: CanonicalSunsetAzimuthLabel,
            ReferenceDate: targetDate,
            TotalEstateVillas: VillaCatalog.Villas.Sum(v => v.EstateInventoryUnits),
            Villas: villaPins,
            Landmarks: Landmarks,
            GeneratedAtUtc: DateTimeOffset.UtcNow);
    }
}
