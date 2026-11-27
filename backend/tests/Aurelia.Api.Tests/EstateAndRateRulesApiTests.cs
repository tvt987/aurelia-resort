using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurelia.Domain.Models;
using Aurelia.Domain.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Aurelia.Api.Tests;

public sealed class EstateAndRateRulesApiTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    [Fact]
    public async Task EstateMasterplan_ReturnsAllSixBeachfrontVillasWithCoordinatesPoolAndSunsetAzimuth()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/estate/masterplan");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var masterplan = await response.Content.ReadFromJsonAsync<EstateMasterplanResponse>(JsonOptions);
        Assert.NotNull(masterplan);
        Assert.Equal(28, masterplan.TotalEstateVillas);
        Assert.Equal(258, masterplan.CanonicalSunsetAzimuthDeg);
        Assert.Equal("258° WSW", masterplan.CanonicalSunsetAzimuthLabel);
        Assert.Equal(6, masterplan.Villas.Count);
        Assert.Equal(
            new[] { "V-01", "V-02", "V-03", "V-04", "V-05", "V-06" },
            masterplan.Villas.Select(v => v.Code).ToArray());

        foreach (var villa in masterplan.Villas)
        {
            Assert.True(villa.SvgX > 80);
            Assert.True(villa.SvgY > 80);
            Assert.True(villa.ElevationM > 0);
            Assert.True(villa.PoolAreaSqm >= 32);
            Assert.True(villa.DistanceToBeachM > 0);
            Assert.Contains("WSW", villa.SunsetAzimuthLabel);
            Assert.True(villa.BaseRateUsd > 400m);
        }
    }

    [Fact]
    public async Task EstateMasterplan_IncludesCoastalLandmarksAndThreeOccupancyStates()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/estate/masterplan?date=2027-03-10");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var masterplan = await response.Content.ReadFromJsonAsync<EstateMasterplanResponse>(JsonOptions);
        Assert.NotNull(masterplan);
        Assert.Equal(new DateOnly(2027, 3, 10), masterplan.ReferenceDate);
        Assert.Contains(masterplan.Landmarks, l => l.Id == "coral-reef-jetty");
        Assert.Contains(masterplan.Landmarks, l => l.Id == "holistic-spa-sanctuary");
        Assert.Contains(masterplan.Landmarks, l => l.Id == "private-beach-dining-deck");

        var statuses = masterplan.Villas.Select(v => v.OccupancyStatus).ToHashSet();
        Assert.Contains("available", statuses);
        Assert.Contains("reserved", statuses);
        Assert.Contains("vip_hold", statuses);
    }

    [Fact]
    public async Task EstateMasterplan_ReflectsLiveReservationOccupancyOnBookedDates()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // Book the sole V-06 Imperial Headland Estate for 2027-04-10..2027-04-13
        var bookingReq = new CreateReservationRequest(
            VillaId: "imperial-headland",
            CheckIn: new DateOnly(2027, 4, 10),
            CheckOut: new DateOnly(2027, 4, 13),
            Adults: 4,
            Children: 0,
            GuestName: "Truong Van Tinh",
            GuestEmail: "tinh@aurelia.vn");

        using var postMsg = new HttpRequestMessage(HttpMethod.Post, "/api/v1/reservations")
        {
            Content = JsonContent.Create(bookingReq)
        };
        postMsg.Headers.Add("Idempotency-Key", "masterplan-live-sync-001");
        var createRes = await client.SendAsync(postMsg);
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);

        // Query masterplan during stay -> V-06 must flip to reserved with 0 open units
        var duringStay = await client.GetFromJsonAsync<EstateMasterplanResponse>(
            "/api/v1/estate/masterplan?date=2027-04-11",
            JsonOptions);
        Assert.NotNull(duringStay);
        var v06During = duringStay.Villas.Single(v => v.Code == "V-06");
        Assert.Equal(0, v06During.AvailableUnits);
        Assert.Equal("reserved", v06During.OccupancyStatus);

        // Query masterplan on checkout date (half-open [CheckIn, CheckOut)) -> V-06 is available again
        var onCheckout = await client.GetFromJsonAsync<EstateMasterplanResponse>(
            "/api/v1/estate/masterplan?date=2027-04-13",
            JsonOptions);
        Assert.NotNull(onCheckout);
        var v06After = onCheckout.Villas.Single(v => v.Code == "V-06");
        Assert.Equal(1, v06After.AvailableUnits);
        Assert.Equal("available", v06After.OccupancyStatus);
    }

    [Fact]
    public async Task EstateMasterplan_RejectsMalformedDateQueryParameterWith400BadRequest()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/estate/masterplan?date=12-31-2027");
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);

        var body = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("INVALID_REFERENCE_DATE", body.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task RateRules_BaselineWithNoRules_ReturnsExact18PercentOtaComparisonAndPositiveRecovery()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "oceanfront-pool",
            Nights: 5,
            EarlyBird30D: false,
            LongStay5N: false,
            TetFestivePeak: false,
            DirectWebVipPerks: false);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal("V-01", result.VillaCode);
        Assert.Equal(21_800_000L, result.BaseAdrVnd);
        Assert.Equal(21_800_000L, result.GrossAdjustedAdrVnd);
        Assert.Equal(0, result.EffectiveAdjustmentPercent);
        Assert.False(result.FloorGuardrailApplied);
        Assert.False(result.CapGuardrailApplied);
        Assert.Equal(3_924_000L, result.OtaCommissionPerNightVnd);
        Assert.Equal(17_876_000L, result.OtaNetAdrVnd);
        Assert.True(result.DirectBeatsOta);
        Assert.True(result.DirectMarginRecoveryPerNightVnd > 3_600_000L);
    }

    [Fact]
    public async Task RateRules_EarlyBirdAlone_AppliesMinus15PercentWithoutFloorClipping()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "oceanfront-pool",
            Nights: 4,
            EarlyBird30D: true,
            LongStay5N: false,
            TetFestivePeak: false,
            DirectWebVipPerks: false);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(-15, result.RawStackedAdjustmentPercent);
        Assert.Equal(-15, result.EffectiveAdjustmentPercent);
        Assert.False(result.FloorGuardrailApplied);
        Assert.Equal(18_530_000L, result.GrossAdjustedAdrVnd);
    }

    [Fact]
    public async Task RateRules_EarlyBirdAndLongStayStacking_EnforcesStrictMinus25PercentFloorGuardrail()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // -15% + -12% = -27% raw -> strictly clamped to -25% ADR Floor
        var req = new RateRulesEvaluationRequest(
            VillaId: "oceanfront-pool",
            Nights: 5,
            EarlyBird30D: true,
            LongStay5N: true,
            TetFestivePeak: false,
            DirectWebVipPerks: true);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(-27, result.RawStackedAdjustmentPercent);
        Assert.Equal(RateRulesOptimizerEngine.MinStackedAdjustmentPercent, result.EffectiveAdjustmentPercent);
        Assert.True(result.FloorGuardrailApplied);
        Assert.False(result.CapGuardrailApplied);
        Assert.Equal(result.MinAdrFloorVnd, result.GrossAdjustedAdrVnd);
        Assert.Equal(16_350_000L, result.GrossAdjustedAdrVnd);
    }

    [Fact]
    public async Task RateRules_TetFestivePeakAndWeekendSurge_EnforcesStrictPlus45PercentCapGuardrail()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // +45% Tet Peak + 12% Weekend Surge = +57% raw -> strictly capped at +45% ceiling
        var req = new RateRulesEvaluationRequest(
            VillaId: "imperial-headland",
            Nights: 4,
            EarlyBird30D: false,
            LongStay5N: false,
            TetFestivePeak: true,
            DirectWebVipPerks: true,
            WeekendSurgePercent: 12);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(57, result.RawStackedAdjustmentPercent);
        Assert.Equal(RateRulesOptimizerEngine.MaxStackedAdjustmentPercent, result.EffectiveAdjustmentPercent);
        Assert.True(result.CapGuardrailApplied);
        Assert.False(result.FloorGuardrailApplied);
        Assert.Equal(result.MaxAdrCapVnd, result.GrossAdjustedAdrVnd);
    }

    [Fact]
    public async Task RateRules_TetPeakOffsetByEarlyBird_NetsToPlus30PercentCleanly()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "beachfront-two-bed",
            Nights: 4,
            EarlyBird30D: true,
            LongStay5N: false,
            TetFestivePeak: true,
            DirectWebVipPerks: true);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal(30, result.RawStackedAdjustmentPercent);
        Assert.Equal(30, result.EffectiveAdjustmentPercent);
        Assert.False(result.FloorGuardrailApplied);
        Assert.False(result.CapGuardrailApplied);
        Assert.Equal(46_800_000L, result.GrossAdjustedAdrVnd);
    }

    [Fact]
    public async Task RateRules_DirectWebVipPerks_AmortizesTransferAndBreakfastAcrossStayAndBeatsOta18Percent()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "oceanfront-pool",
            Nights: 5,
            EarlyBird30D: false,
            LongStay5N: false,
            TetFestivePeak: false,
            DirectWebVipPerks: true);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        // Transfer 4.2M + Breakfast 1.2M * 5 = 10.2M total stay -> 2.04M / night
        Assert.Equal(10_200_000L, result.DirectPerksTotalStayVnd);
        Assert.Equal(2_040_000L, result.DirectPerksCostPerNightVnd);
        Assert.True(result.DirectBeatsOta);
        Assert.True(result.DirectMarginRecoveryPerNightVnd > 1_500_000L);
        Assert.Equal(result.DirectMarginRecoveryPerNightVnd * 5, result.StayDirectMarginRecoveryVnd);
        Assert.True(result.StayDirectMarginRecoveryUsd > 300m);
    }

    [Fact]
    public async Task RateRules_CalculatesAccurateBreakevenOccupancyAndCushionVsOta18Percent()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "cliffside-horizon",
            Nights: 5,
            EarlyBird30D: false,
            LongStay5N: false,
            TetFestivePeak: false,
            DirectWebVipPerks: true,
            OtaCommissionRate: 0.18m,
            BaselineOtaOccupancyPercent: 78m);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        var expectedBreakeven = Math.Round(
            78m * ((decimal)result.OtaNetAdrVnd / result.NetEffectiveDirectAdrVnd),
            1,
            MidpointRounding.AwayFromZero);

        Assert.Equal(expectedBreakeven, result.BreakevenOccupancyVsOtaPercent);
        Assert.True(result.BreakevenOccupancyVsOtaPercent < 78m);
        Assert.Equal(Math.Round(78m - expectedBreakeven, 1, MidpointRounding.AwayFromZero), result.OccupancyCushionPoints);
        Assert.True(result.OccupancyCushionPoints > 5m);
    }

    [Fact]
    public async Task RateRules_SupportsEstateWideAllScopeWithFourRuleDescriptors()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new RateRulesEvaluationRequest(
            VillaId: "all",
            Nights: 5,
            EarlyBird30D: false,
            LongStay5N: true,
            TetFestivePeak: true,
            DirectWebVipPerks: true);

        var response = await client.PostAsJsonAsync("/api/v1/pricing/rate-rules", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var result = await response.Content.ReadFromJsonAsync<RateRulesEvaluationResponse>(JsonOptions);
        Assert.NotNull(result);
        Assert.Equal("all", result.VillaId);
        Assert.Equal("ALL-28", result.VillaCode);
        Assert.Equal(33, result.EffectiveAdjustmentPercent);
        Assert.Equal(4, result.AppliedRules.Count);
        Assert.Equal(3, result.AppliedRules.Count(r => r.Active));
    }

    [Fact]
    public async Task RateRules_RejectsUnknownVillaOrOutOfRangeNightsWith400BadRequest()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var badVillaRes = await client.PostAsJsonAsync(
            "/api/v1/pricing/rate-rules",
            new RateRulesEvaluationRequest(VillaId: "non-existent-villa", Nights: 3));
        Assert.Equal(HttpStatusCode.BadRequest, badVillaRes.StatusCode);

        var badNightsRes = await client.PostAsJsonAsync(
            "/api/v1/pricing/rate-rules",
            new RateRulesEvaluationRequest(VillaId: "oceanfront-pool", Nights: 45));
        Assert.Equal(HttpStatusCode.BadRequest, badNightsRes.StatusCode);

        var badSurgeRes = await client.PostAsJsonAsync(
            "/api/v1/pricing/rate-rules",
            new RateRulesEvaluationRequest(VillaId: "oceanfront-pool", Nights: 3, WeekendSurgePercent: 35));
        Assert.Equal(HttpStatusCode.BadRequest, badSurgeRes.StatusCode);
    }
}
