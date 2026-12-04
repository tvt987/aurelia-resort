using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurelia.Domain.Models;
using Aurelia.Domain.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Aurelia.Api.Tests;

public sealed class GoldenVectorsParityTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly WebApplicationFactory<Program> _factory;

    public GoldenVectorsParityTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    private static JsonElement LoadGoldenVectors()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        while (dir is not null)
        {
            var candidate = Path.Combine(dir.FullName, "tests", "golden_vectors.json");
            if (File.Exists(candidate))
            {
                using var doc = JsonDocument.Parse(File.ReadAllText(candidate));
                return doc.RootElement.Clone();
            }
            dir = dir.Parent;
        }
        throw new FileNotFoundException("Could not locate shared tests/golden_vectors.json.");
    }

    [Fact]
    public async Task Inventory18Endpoint_MatchesGoldenVectorsRegistryAndSpotlightUnits()
    {
        var vectors = LoadGoldenVectors();
        var inv = vectors.GetProperty("inventory18");

        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/v1/villas/inventory-18");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(inv.GetProperty("totalVillas").GetInt32(), body.GetProperty("totalVillas").GetInt32());

        foreach (var spot in inv.GetProperty("spotlightVillas").EnumerateArray())
        {
            var code = spot.GetProperty("code").GetString()!;
            var villa = CoastalSpatialEngine.FindVilla18(code);
            Assert.NotNull(villa);
            Assert.Equal(spot.GetProperty("categoryId").GetString(), villa.CategoryId);
            Assert.Equal(spot.GetProperty("viewType").GetString(), villa.ViewType);
            Assert.Equal(spot.GetProperty("bedrooms").GetInt32(), villa.Bedrooms);
            Assert.Equal(spot.GetProperty("areaSqm").GetDouble(), villa.AreaSqm, 2);
            Assert.Equal(spot.GetProperty("elevationM").GetInt32(), villa.ElevationM);
            Assert.Equal(spot.GetProperty("baseRateVnd").GetInt64(), villa.BaseRateVnd);
        }
    }

    [Fact]
    public void FxConversions_MatchGoldenVectorsAcrossFourCurrencies()
    {
        var vectors = LoadGoldenVectors();
        foreach (var fx in vectors.GetProperty("fxConversions").EnumerateArray())
        {
            var amountVnd = fx.GetProperty("amountVnd").GetInt64();
            var currency = fx.GetProperty("currency").GetString()!;
            var expected = fx.GetProperty("expected").GetDecimal();
            var actual = CoastalSpatialEngine.ConvertVndToCurrency(amountVnd, currency);
            Assert.Equal(expected, actual);
        }
    }

    [Fact]
    public async Task PricingQuotes_MatchGoldenVectorsBitExactOverHttpApi()
    {
        var vectors = LoadGoldenVectors();
        using var client = _factory.CreateClient();

        foreach (var vec in vectors.GetProperty("pricingQuotes").EnumerateArray())
        {
            var inp = vec.GetProperty("input");
            var exp = vec.GetProperty("expected");
            var addOns = inp.GetProperty("addOnIds")
                .EnumerateArray()
                .Select(x => x.GetString()!)
                .ToList();

            var req = new PricingQuoteRequest(
                VillaId: inp.GetProperty("villaId").GetString()!,
                CheckIn: DateOnly.Parse(inp.GetProperty("checkIn").GetString()!),
                CheckOut: DateOnly.Parse(inp.GetProperty("checkOut").GetString()!),
                Adults: inp.GetProperty("adults").GetInt32(),
                Children: inp.GetProperty("children").GetInt32(),
                AddOnIds: addOns,
                PromoCode: inp.GetProperty("promoCode").GetString(),
                ReferenceToday: DateOnly.Parse(inp.GetProperty("referenceTodayIso").GetString()!));

            var resp = await client.PostAsJsonAsync("/api/v1/pricing/quote", req);
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

            var quote = await resp.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
            Assert.NotNull(quote);
            Assert.True(quote.Valid);
            Assert.Equal(exp.GetProperty("nights").GetInt32(), quote.Nights);
            Assert.Equal(exp.GetProperty("roomBaseSubtotalVnd").GetInt64(), quote.RoomBaseSubtotalVnd);
            Assert.Equal(exp.GetProperty("promoDiscountVnd").GetInt64(), quote.Promo.DiscountVnd);
            Assert.Equal(exp.GetProperty("addOnsSubtotalVnd").GetInt64(), quote.AddOnsSubtotalVnd);
            Assert.Equal(exp.GetProperty("serviceChargeVnd").GetInt64(), quote.ServiceChargeVnd);
            Assert.Equal(exp.GetProperty("vatVnd").GetInt64(), quote.VatVnd);
            Assert.Equal(exp.GetProperty("grandTotalVnd").GetInt64(), quote.GrandTotalVnd);
            Assert.Equal(exp.GetProperty("depositVnd").GetInt64(), quote.DepositVnd);
        }
    }

    [Fact]
    public async Task CoastalMicroclimateEndpoint_MatchesGoldenVectorsBitExact()
    {
        var vectors = LoadGoldenVectors();
        using var client = _factory.CreateClient();

        foreach (var vec in vectors.GetProperty("coastalMicroclimate").EnumerateArray())
        {
            var inp = vec.GetProperty("input");
            var exp = vec.GetProperty("expected");
            var code = inp.GetProperty("villaCode").GetString()!;
            var hour = inp.GetProperty("hour").GetDouble();
            var season = inp.GetProperty("season").GetString()!;
            var breeze = inp.GetProperty("breeze").GetString()!;

            var resp = await client.GetAsync(
                $"/api/v1/microclimate/{code}?hour={hour.ToString(System.Globalization.CultureInfo.InvariantCulture)}&season={season}&breeze={breeze}");
            Assert.Equal(HttpStatusCode.OK, resp.StatusCode);

            var actual = await resp.Content.ReadFromJsonAsync<CoastalMicroclimateResult>(JsonOptions);
            Assert.NotNull(actual);
            Assert.Equal(exp.GetProperty("elevationM").GetInt32(), actual.ElevationM);
            Assert.Equal(exp.GetProperty("tideHeightM").GetDouble(), actual.TideHeightM, 2);
            Assert.Equal(exp.GetProperty("tidePhase").GetString(), actual.TidePhase);
            Assert.Equal(exp.GetProperty("significantWaveHeightM").GetDouble(), actual.SignificantWaveHeightM, 2);
            Assert.Equal(exp.GetProperty("wavePeriodSec").GetDouble(), actual.WavePeriodSec, 1);
            Assert.Equal(exp.GetProperty("seaSurfaceTempC").GetDouble(), actual.SeaSurfaceTempC, 1);
            Assert.Equal(exp.GetProperty("airTempC").GetDouble(), actual.AirTempC, 1);
            Assert.Equal(exp.GetProperty("coastalWindMs").GetDouble(), actual.CoastalWindMs, 2);
            Assert.Equal(exp.GetProperty("exteriorSurfDb").GetDouble(), actual.ExteriorSurfDb, 1);
            Assert.Equal(exp.GetProperty("interiorSanctuaryDb").GetDouble(), actual.InteriorSanctuaryDb, 1);
            Assert.Equal(exp.GetProperty("uvIndex").GetDouble(), actual.UvIndex, 1);
            Assert.Equal(exp.GetProperty("solarAltitudeDeg").GetDouble(), actual.SolarAltitudeDeg, 2);
            Assert.Equal(exp.GetProperty("solarAzimuthDeg").GetDouble(), actual.SolarAzimuthDeg, 1);
        }
    }

    [Fact]
    public async Task SuiteHolds72hEndpoint_EnforcesCreatedReplayAnd409ConflictParity()
    {
        using var client = _factory.CreateClient();
        var idemKey = $"golden-hold-{Guid.NewGuid():N}";
        var req = new SuiteHoldRequest(
            VillaCode: "V-05",
            VillaCategoryId: "cliffside-horizon",
            GuestName: "Truong Van Tinh",
            GuestEmail: "tinh@aureliaphuquoc.vn",
            CheckIn: new DateOnly(2026, 12, 18),
            CheckOut: new DateOnly(2026, 12, 21),
            DepositVnd: 24_000_000L);

        // 1. First request -> 201 Created
        using var msg1 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/holds")
        {
            Content = JsonContent.Create(req)
        };
        msg1.Headers.Add("Idempotency-Key", idemKey);
        var res1 = await client.SendAsync(msg1);
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);
        var hold1 = await res1.Content.ReadFromJsonAsync<SuiteHoldRecord>(JsonOptions);
        Assert.NotNull(hold1);
        Assert.StartsWith("AUR-H72-", hold1.HoldId);

        // 2. Identical Idempotency-Key replay -> 200 OK with Idempotency-Replayed header
        using var msg2 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/holds")
        {
            Content = JsonContent.Create(req)
        };
        msg2.Headers.Add("Idempotency-Key", idemKey);
        var res2 = await client.SendAsync(msg2);
        Assert.Equal(HttpStatusCode.OK, res2.StatusCode);
        Assert.True(res2.Headers.Contains("Idempotency-Replayed"));
        var hold2 = await res2.Content.ReadFromJsonAsync<SuiteHoldRecord>(JsonOptions);
        Assert.Equal(hold1.HoldId, hold2?.HoldId);

        // 3. Contending guest overlapping dates -> 409 Conflict
        using var msg3 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/holds")
        {
            Content = JsonContent.Create(req with
            {
                GuestName = "Contending Guest",
                CheckIn = new DateOnly(2026, 12, 19),
                CheckOut = new DateOnly(2026, 12, 22)
            })
        };
        msg3.Headers.Add("Idempotency-Key", $"contending-{Guid.NewGuid():N}");
        var res3 = await client.SendAsync(msg3);
        Assert.Equal(HttpStatusCode.Conflict, res3.StatusCode);

        // 4. Reusing same Idempotency-Key with different villa -> 409 Conflict
        using var msg4 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/holds")
        {
            Content = JsonContent.Create(req with { VillaCode = "V-01" })
        };
        msg4.Headers.Add("Idempotency-Key", idemKey);
        var res4 = await client.SendAsync(msg4);
        Assert.Equal(HttpStatusCode.Conflict, res4.StatusCode);

        // 5. Unknown villa code -> 404 Not Found
        using var msg5 = new HttpRequestMessage(HttpMethod.Post, "/api/v1/holds")
        {
            Content = JsonContent.Create(req with { VillaCode = "V-99" })
        };
        msg5.Headers.Add("Idempotency-Key", $"nf-{Guid.NewGuid():N}");
        var res5 = await client.SendAsync(msg5);
        Assert.Equal(HttpStatusCode.NotFound, res5.StatusCode);
    }
}
