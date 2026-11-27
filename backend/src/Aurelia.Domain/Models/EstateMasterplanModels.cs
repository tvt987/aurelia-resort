namespace Aurelia.Domain.Models;

public sealed record EstateVillaMasterplanPin(
    string VillaId,
    string Code,
    string NameEn,
    string NameVi,
    string ZoneEn,
    string ZoneVi,
    int SvgX,
    int SvgY,
    int ElevationM,
    int PoolAreaSqm,
    int PoolLengthM,
    int SunsetAzimuthDeg,
    string SunsetAzimuthLabel,
    bool DirectSunset,
    int DistanceToBeachM,
    string OccupancyStatus,
    int AvailableUnits,
    int EstateInventoryUnits,
    long BaseRateVnd,
    decimal BaseRateUsd,
    int Bedrooms,
    int AreaSqm,
    int MaxGuests);

public sealed record EstateLandmarkPin(
    string Id,
    string Code,
    string NameEn,
    string ZoneEn,
    int SvgX,
    int SvgY,
    int ElevationM,
    int DistanceToBeachM,
    string SunsetAzimuthLabel,
    bool DirectSunset,
    string LinkedAddOnId);

public sealed record EstateMasterplanResponse(
    string Resort,
    string Peninsula,
    string Coordinates,
    int CanonicalSunsetAzimuthDeg,
    string CanonicalSunsetAzimuthLabel,
    DateOnly ReferenceDate,
    int TotalEstateVillas,
    IReadOnlyList<EstateVillaMasterplanPin> Villas,
    IReadOnlyList<EstateLandmarkPin> Landmarks,
    DateTimeOffset GeneratedAtUtc);
