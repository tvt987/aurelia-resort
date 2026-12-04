using System.Security.Cryptography;
using System.Text;

namespace Aurelia.Domain.Services;

public sealed record Villa18Spec(
    string Code,
    string CategoryId,
    string ViewType,
    int Bedrooms,
    double AreaSqm,
    double IndoorSqm,
    double OutdoorSqm,
    double PoolLengthM,
    int ElevationM,
    double SunsetAzimuthDeg,
    bool DirectSunset,
    int PrivacyIndex,
    long BaseRateVnd,
    string DefaultStatus);

public sealed record PhuQuocSolarResult(
    double LocalHour,
    string Season,
    double SolarAltitudeDeg,
    double SolarAzimuthDeg,
    bool DirectSunHit,
    int ExteriorFacadeIrradianceWm2,
    int InteriorSolarGainWm2,
    double UvIndex);

public sealed record CoastalMicroclimateResult(
    string VillaCode,
    int ElevationM,
    double TideHeightM,
    string TidePhase,
    double SignificantWaveHeightM,
    double WavePeriodSec,
    double SeaSurfaceTempC,
    double AirTempC,
    double CoastalWindMs,
    double ExteriorSurfDb,
    double InteriorSanctuaryDb,
    double UvIndex,
    double SolarAltitudeDeg,
    double SolarAzimuthDeg);

public sealed record SuiteHoldRequest(
    string VillaCode,
    string? VillaCategoryId,
    string GuestName,
    string GuestEmail,
    DateOnly CheckIn,
    DateOnly CheckOut,
    long DepositVnd);

public sealed record SuiteHoldRecord(
    string HoldId,
    string IdempotencyKey,
    string VillaCode,
    string GuestMask,
    DateOnly CheckIn,
    DateOnly CheckOut,
    long DepositVnd,
    string TransferMemo,
    DateTimeOffset ExpiresAtUtc);

public enum SuiteHoldOutcomeKind
{
    Created,
    IdempotentReplay,
    ConflictOverlap,
    ConflictVipReserved,
    ConflictIdempotencyMismatch,
    NotFound,
    ValidationFailed
}

public sealed record SuiteHoldOutcome(
    SuiteHoldOutcomeKind Kind,
    SuiteHoldRecord? Hold = null,
    string? ErrorCode = null,
    string? ErrorDetail = null,
    string? ConflictingHoldId = null);

public static class CoastalSpatialEngine
{
    private const double PhuQuocLatDeg = 10.04;

    public static readonly IReadOnlyDictionary<string, decimal> FxVndPerUnit =
        new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase)
        {
            ["VND"] = 1m,
            ["USD"] = 25_400m,
            ["EUR"] = 27_600m,
            ["SGD"] = 18_950m
        };

    public static readonly IReadOnlyList<Villa18Spec> Villas18 =
    [
        new("V-01", "oceanfront-pool", "oceanfront", 1, 240, 118, 122, 12, 4, 268, true, 84, 21_800_000, "AVAILABLE"),
        new("V-02", "oceanfront-pool", "oceanfront", 1, 240, 118, 122, 12, 4, 265, true, 82, 21_800_000, "AVAILABLE"),
        new("V-03", "oceanfront-pool", "oceanfront", 1, 240, 118, 122, 12, 5, 262, true, 85, 22_400_000, "AVAILABLE"),
        new("V-04", "cliffside-horizon", "cliffside", 1, 265, 126, 139, 11, 22, 274, true, 93, 24_500_000, "AVAILABLE"),
        new("V-05", "cliffside-horizon", "cliffside", 1, 265, 126, 139, 11, 26, 276, true, 95, 25_600_000, "AVAILABLE"),
        new("V-06", "cliffside-horizon", "cliffside", 1, 265, 126, 139, 11, 24, 272, true, 92, 24_500_000, "AVAILABLE"),
        new("V-07", "cliffside-horizon", "cliffside", 1, 265, 126, 139, 11, 28, 279, true, 96, 26_800_000, "VIP_RESERVED"),
        new("V-08", "lagoon-garden", "lagoon", 1, 185, 96, 89, 9, 8, 252, false, 91, 14_500_000, "AVAILABLE"),
        new("V-09", "lagoon-garden", "lagoon", 1, 185, 96, 89, 9, 10, 250, false, 94, 14_500_000, "AVAILABLE"),
        new("V-10", "lagoon-garden", "lagoon", 1, 185, 96, 89, 9, 12, 256, false, 92, 15_200_000, "AVAILABLE"),
        new("V-11", "lagoon-garden", "lagoon", 1, 185, 96, 89, 9, 9, 248, false, 90, 14_500_000, "AVAILABLE"),
        new("V-12", "beachfront-two-bed", "oceanfront", 2, 380, 192, 188, 16, 10, 266, true, 87, 36_000_000, "AVAILABLE"),
        new("V-13", "beachfront-two-bed", "oceanfront", 2, 380, 192, 188, 16, 11, 264, true, 86, 36_000_000, "AVAILABLE"),
        new("V-14", "beachfront-two-bed", "cliffside", 2, 380, 192, 188, 16, 16, 270, true, 90, 38_200_000, "AVAILABLE"),
        new("V-15", "peninsula-three-bed", "cliffside", 3, 540, 280, 260, 18, 24, 273, true, 95, 52_000_000, "AVAILABLE"),
        new("V-16", "peninsula-three-bed", "cliffside", 3, 540, 280, 260, 18, 21, 268, true, 93, 52_000_000, "AVAILABLE"),
        new("V-17", "imperial-headland", "cliffside", 4, 820, 440, 380, 22, 34, 278, true, 99, 84_000_000, "AVAILABLE"),
        new("V-18", "imperial-headland", "cliffside", 4, 820, 440, 380, 22, 36, 275, true, 98, 88_000_000, "VIP_RESERVED")
    ];

    public static Villa18Spec? FindVilla18(string code) =>
        Villas18.FirstOrDefault(v => string.Equals(v.Code, code.Trim(), StringComparison.OrdinalIgnoreCase));

    public static decimal ConvertVndToCurrency(long amountVnd, string currency)
    {
        var code = currency.Trim().ToUpperInvariant();
        if (code == "VND") return amountVnd;
        if (!FxVndPerUnit.TryGetValue(code, out var rate))
        {
            throw new ArgumentOutOfRangeException(nameof(currency), $"Unsupported currency '{currency}'.");
        }
        return Math.Round(amountVnd / rate, 2, MidpointRounding.AwayFromZero);
    }

    public static PhuQuocSolarResult ComputePhuQuocSolarState(
        double localHour,
        string season,
        double facadeAzimuthDeg)
    {
        var declDeg = season.ToLowerInvariant() switch
        {
            "summer" => 23.44,
            "autumnal" => -2.0,
            "winter" => -23.44,
            _ => 0.0
        };

        var declRad = declDeg * Math.PI / 180.0;
        var latRad = PhuQuocLatDeg * Math.PI / 180.0;
        var hourAngleRad = (localHour - 12.07) * 15.0 * Math.PI / 180.0;

        var sinAlt = Math.Clamp(
            Math.Sin(latRad) * Math.Sin(declRad) +
            Math.Cos(latRad) * Math.Cos(declRad) * Math.Cos(hourAngleRad),
            -1.0,
            1.0);
        var altRad = Math.Asin(sinAlt);
        var solarAltDeg = Math.Round(altRad * 180.0 / Math.PI, 2, MidpointRounding.AwayFromZero);

        var cosAlt = Math.Max(Math.Cos(altRad), 1e-4);
        var cosAz = Math.Clamp(
            (Math.Sin(declRad) - Math.Sin(latRad) * sinAlt) / (Math.Cos(latRad) * cosAlt),
            -1.0,
            1.0);
        var solarAzDeg = Math.Acos(cosAz) * 180.0 / Math.PI;
        if (hourAngleRad > 0) solarAzDeg = 360.0 - solarAzDeg;
        solarAzDeg = Math.Round(solarAzDeg, 1, MidpointRounding.AwayFromZero);

        var azDiffDeg = Math.Abs(((solarAzDeg - facadeAzimuthDeg + 540.0) % 360.0) - 180.0);
        var directSunHit = solarAltDeg > 1.5 && azDiffDeg < 88.0;

        var extIrradiance = 0;
        var intGain = 0;
        var uvIndex = 0.0;

        if (solarAltDeg > 0)
        {
            var airMass = 1.0 / (Math.Sin(altRad) + 0.15 * Math.Pow(solarAltDeg + 3.885, -1.253));
            var dni = 960.0 * Math.Pow(0.72, Math.Pow(Math.Min(airMass, 12.0), 0.678));
            var incidenceCos = directSunHit
                ? Math.Max(0.0, Math.Cos(altRad) * Math.Cos(azDiffDeg * Math.PI / 180.0))
                : 0.0;
            var diffuse = 95.0 * Math.Sin(altRad);
            extIrradiance = (int)Math.Round(dni * incidenceCos + diffuse, MidpointRounding.AwayFromZero);
            intGain = (int)Math.Round(extIrradiance * 0.24, MidpointRounding.AwayFromZero);
            uvIndex = Math.Round(11.4 * Math.Pow(Math.Sin(altRad), 1.25), 1, MidpointRounding.AwayFromZero);
        }

        return new PhuQuocSolarResult(
            LocalHour: Math.Round(localHour, 2, MidpointRounding.AwayFromZero),
            Season: season.ToLowerInvariant(),
            SolarAltitudeDeg: solarAltDeg,
            SolarAzimuthDeg: solarAzDeg,
            DirectSunHit: directSunHit,
            ExteriorFacadeIrradianceWm2: extIrradiance,
            InteriorSolarGainWm2: intGain,
            UvIndex: uvIndex);
    }

    public static CoastalMicroclimateResult ComputeCoastalMicroclimate(
        Villa18Spec villa,
        double hours,
        string season,
        string breeze)
    {
        var solar = ComputePhuQuocSolarState(hours, season, villa.SunsetAzimuthDeg);

        var omegaM2 = 2.0 * Math.PI / 12.42;
        var omegaK1 = 2.0 * Math.PI / 23.93;
        var tideRaw = 0.88 + 0.42 * Math.Sin(omegaM2 * hours - 0.65) + 0.18 * Math.Cos(omegaK1 * hours - 1.2);
        var tideSlope = 0.42 * omegaM2 * Math.Cos(omegaM2 * hours - 0.65) - 0.18 * omegaK1 * Math.Sin(omegaK1 * hours - 1.2);
        var tideHeightM = Math.Round(tideRaw, 2, MidpointRounding.AwayFromZero);
        var tidePhase = tideHeightM >= 1.22
            ? "HIGH"
            : tideHeightM <= 0.56
                ? "LOW"
                : tideSlope >= 0
                    ? "RISING"
                    : "FALLING";

        var isBreeze = string.Equals(breeze, "breeze", StringComparison.OrdinalIgnoreCase);
        var hs = isBreeze ? 0.68 : 0.24;
        var tp = isBreeze ? 6.4 : 4.8;
        var v10 = isBreeze ? 6.2 : 2.6;
        var zClamped = Math.Max(2.0, villa.ElevationM);
        var windMs = Math.Round(v10 * Math.Pow(zClamped / 10.0, 0.24), 2, MidpointRounding.AwayFromZero);

        var breezeBump = isBreeze ? 4.8 : 0.0;
        var lagoonShield = string.Equals(villa.ViewType, "lagoon", StringComparison.OrdinalIgnoreCase) ? -3.4 : 0.0;
        var extSurfDb = Math.Round(
            58.5 + breezeBump + lagoonShield - 11.2 * Math.Log10(Math.Max(4.0, villa.ElevationM) / 4.0),
            1,
            MidpointRounding.AwayFromZero);
        var intDb = Math.Round(Math.Max(21.0, extSurfDb - 34.0), 1, MidpointRounding.AwayFromZero);

        var seaTemp = season.ToLowerInvariant() switch
        {
            "summer" => 29.8,
            "winter" => 27.6,
            _ => 28.9
        };
        var diurnalTemp = 26.2 + 4.4 * Math.Max(0.0, Math.Sin(((hours - 6.5) / 12.5) * Math.PI));
        var airTemp = Math.Round(diurnalTemp - villa.ElevationM * 0.018, 1, MidpointRounding.AwayFromZero);

        return new CoastalMicroclimateResult(
            VillaCode: villa.Code,
            ElevationM: villa.ElevationM,
            TideHeightM: tideHeightM,
            TidePhase: tidePhase,
            SignificantWaveHeightM: hs,
            WavePeriodSec: tp,
            SeaSurfaceTempC: seaTemp,
            AirTempC: airTemp,
            CoastalWindMs: windMs,
            ExteriorSurfDb: extSurfDb,
            InteriorSanctuaryDb: intDb,
            UvIndex: solar.UvIndex,
            SolarAltitudeDeg: solar.SolarAltitudeDeg,
            SolarAzimuthDeg: solar.SolarAzimuthDeg);
    }
}

public sealed class SuiteHold72hLocker
{
    private readonly Lock _syncLock = new();
    private readonly Dictionary<string, (string Fingerprint, SuiteHoldRecord Record)> _byKey = new(StringComparer.Ordinal);
    private readonly List<SuiteHoldRecord> _activeHolds = [];

    public IReadOnlyList<SuiteHoldRecord> ListActiveHolds()
    {
        var now = DateTimeOffset.UtcNow;
        lock (_syncLock)
        {
            return _activeHolds.Where(h => h.ExpiresAtUtc > now).ToList();
        }
    }

    public SuiteHoldOutcome TryAcquireHold(SuiteHoldRequest request, string? rawIdempotencyKey)
    {
        var key = (rawIdempotencyKey ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(key) ||
            string.IsNullOrWhiteSpace(request.GuestName) ||
            string.IsNullOrWhiteSpace(request.GuestEmail) ||
            !request.GuestEmail.Contains('@') ||
            request.CheckOut <= request.CheckIn ||
            request.DepositVnd < 2_000_000)
        {
            return new SuiteHoldOutcome(
                SuiteHoldOutcomeKind.ValidationFailed,
                ErrorCode: "INVALID_HOLD_REQUEST",
                ErrorDetail: "Valid Idempotency-Key, guest details, stay dates, and deposit >= 2M VND are required.");
        }

        var villa = CoastalSpatialEngine.FindVilla18(request.VillaCode);
        if (villa is null)
        {
            return new SuiteHoldOutcome(
                SuiteHoldOutcomeKind.NotFound,
                ErrorCode: "VILLA_NOT_FOUND",
                ErrorDetail: $"Villa '{request.VillaCode}' was not found in the 18-villa registry.");
        }

        var fingerprint = $"{villa.Code}|{request.CheckIn:yyyy-MM-dd}|{request.CheckOut:yyyy-MM-dd}|{request.DepositVnd}";
        var now = DateTimeOffset.UtcNow;

        lock (_syncLock)
        {
            if (_byKey.TryGetValue(key, out var existingEntry))
            {
                if (string.Equals(existingEntry.Fingerprint, fingerprint, StringComparison.Ordinal))
                {
                    return new SuiteHoldOutcome(SuiteHoldOutcomeKind.IdempotentReplay, Hold: existingEntry.Record);
                }

                return new SuiteHoldOutcome(
                    SuiteHoldOutcomeKind.ConflictIdempotencyMismatch,
                    ErrorCode: "IDEMPOTENCY_KEY_MISMATCH",
                    ErrorDetail: $"Idempotency-Key '{key}' was already bound to hold '{existingEntry.Record.HoldId}'.",
                    ConflictingHoldId: existingEntry.Record.HoldId);
            }

            if (string.Equals(villa.DefaultStatus, "VIP_RESERVED", StringComparison.OrdinalIgnoreCase))
            {
                return new SuiteHoldOutcome(
                    SuiteHoldOutcomeKind.ConflictVipReserved,
                    ErrorCode: "VIP_RESERVED_CONFLICT",
                    ErrorDetail: $"Villa '{villa.Code}' is under Private Chairman VIP Reserve.",
                    ConflictingHoldId: $"VIP-{villa.Code}");
            }

            var overlap = _activeHolds.FirstOrDefault(h =>
                h.ExpiresAtUtc > now &&
                string.Equals(h.VillaCode, villa.Code, StringComparison.OrdinalIgnoreCase) &&
                VillaReservationConflictGuard.IntervalsOverlap(h.CheckIn, h.CheckOut, request.CheckIn, request.CheckOut));

            if (overlap is not null)
            {
                return new SuiteHoldOutcome(
                    SuiteHoldOutcomeKind.ConflictOverlap,
                    ErrorCode: "SUITE_HOLD_OVERLAP_CONFLICT",
                    ErrorDetail: $"Villa '{villa.Code}' is locked in 72h hold '{overlap.HoldId}' for {overlap.CheckIn:yyyy-MM-dd}..{overlap.CheckOut:yyyy-MM-dd}.",
                    ConflictingHoldId: overlap.HoldId);
            }

            var holdId = BuildHoldCode($"{villa.Code}|{key}|{request.CheckIn:yyyy-MM-dd}|{request.CheckOut:yyyy-MM-dd}");
            var cleanCode = villa.Code.Replace("-", string.Empty);
            var cleanHold = holdId.Replace("-", string.Empty);
            var record = new SuiteHoldRecord(
                HoldId: holdId,
                IdempotencyKey: key,
                VillaCode: villa.Code,
                GuestMask: MaskName(request.GuestName),
                CheckIn: request.CheckIn,
                CheckOut: request.CheckOut,
                DepositVnd: request.DepositVnd,
                TransferMemo: $"AURELIA HOLD {cleanCode} {cleanHold}",
                ExpiresAtUtc: now.AddHours(72));

            _activeHolds.Add(record);
            _byKey[key] = (fingerprint, record);
            return new SuiteHoldOutcome(SuiteHoldOutcomeKind.Created, Hold: record);
        }
    }

    private static string MaskName(string name)
    {
        var parts = name.Trim().Split(' ', StringSplitOptions.RemoveEmptyEntries);
        return string.Join(' ', parts.Select(p =>
            p.Length <= 2 ? $"{p[0]}*" : $"{p[0]}{new string('*', Math.Min(4, p.Length - 1))}"));
    }

    private static string BuildHoldCode(string seed)
    {
        const string alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(seed));
        Span<char> chars = stackalloc char[6];
        for (var i = 0; i < 6; i++)
        {
            chars[i] = alphabet[hash[i] % alphabet.Length];
        }
        return $"AUR-H72-{new string(chars)}";
    }
}
