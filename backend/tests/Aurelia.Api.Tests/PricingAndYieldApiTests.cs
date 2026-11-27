using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurelia.Domain.Models;
using Aurelia.Domain.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Aurelia.Api.Tests;

public sealed class PricingAndYieldApiTests : IClassFixture<WebApplicationFactory<Program>>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly WebApplicationFactory<Program> _factory;

    public PricingAndYieldApiTests(WebApplicationFactory<Program> factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task HealthEndpoint_ReturnsHealthyStatusAndEstateCounts()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("healthy", json.GetProperty("status").GetString());
        Assert.Equal("4.0.0", json.GetProperty("version").GetString());
        Assert.Equal(6, json.GetProperty("villaCategories").GetInt32());
        Assert.Equal(28, json.GetProperty("totalEstateVillas").GetInt32());
    }

    [Fact]
    public async Task GetVillas_ReturnsAllSixSignatureVillasWithUnitCodes()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/api/v1/villas");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal(6, json.GetProperty("totalCategories").GetInt32());
        Assert.Equal(28, json.GetProperty("totalEstateVillas").GetInt32());

        var villas = json.GetProperty("villas");
        Assert.Equal(6, villas.GetArrayLength());
        Assert.Equal("oceanfront-pool", villas[0].GetProperty("id").GetString());
        Assert.Equal(3, villas[0].GetProperty("unitCodes").GetArrayLength());
    }

    [Fact]
    public async Task PricingQuote_HighSeasonWeekdays_CalculatesExactVietnamFiveStarTaxesAndDeposit()
    {
        using var client = _factory.CreateClient();
        // 2026-11-09 (Mon) to 2026-11-11 (Wed) -> 2 High Season weekday nights @ 21.8M VND
        var req = new PricingQuoteRequest(
            VillaId: "oceanfront-pool",
            CheckIn: new DateOnly(2026, 11, 9),
            CheckOut: new DateOnly(2026, 11, 11),
            Adults: 2,
            Children: 0,
            ReferenceToday: new DateOnly(2026, 11, 1));

        var response = await client.PostAsJsonAsync("/api/v1/pricing/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
        Assert.NotNull(quote);
        Assert.True(quote.Valid);
        Assert.Equal(2, quote.Nights);
        Assert.Equal(43_600_000L, quote.RoomBaseSubtotalVnd);
        Assert.Equal(2_180_000L, quote.ServiceChargeVnd); // 5%
        Assert.Equal(4_578_000L, quote.VatVnd);           // 10% on (43.6M + 2.18M)
        Assert.Equal(50_358_000L, quote.GrandTotalVnd);
        Assert.Equal(15_110_000L, quote.DepositVnd);      // 30% rounded to 10k VND
        Assert.Equal(new DateOnly(2026, 11, 2), quote.FreeCancellationUntil);
    }

    [Fact]
    public async Task PricingQuote_PeakFestiveWeekend_AppliesCompounded128And112Multipliers()
    {
        using var client = _factory.CreateClient();
        // 2026-12-25 is Friday (Peak Festive 1.28x + Weekend 1.12x)
        var req = new PricingQuoteRequest(
            VillaId: "oceanfront-pool",
            CheckIn: new DateOnly(2026, 12, 25),
            CheckOut: new DateOnly(2026, 12, 26),
            Adults: 2,
            Children: 0,
            ReferenceToday: new DateOnly(2026, 11, 1));

        var response = await client.PostAsJsonAsync("/api/v1/pricing/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
        Assert.NotNull(quote);
        var night = Assert.Single(quote.NightBreakdowns);
        Assert.Equal("peak", night.SeasonTier);
        Assert.True(night.IsWeekend);
        Assert.Equal(1.28m, night.SeasonMultiplier);
        Assert.Equal(1.12m, night.WeekendMultiplier);

        var expected = DynamicPricingEngine.RoundToNearest10k(21_800_000m * 1.28m * 1.12m);
        Assert.Equal(expected, night.NightlyRateVnd);
    }

    [Fact]
    public async Task PricingQuote_GreenTropicalSeason_Applies090Multiplier()
    {
        using var client = _factory.CreateClient();
        // 2026-07-07 (Tue) -> Green Tropical Season 0.90x
        var req = new PricingQuoteRequest(
            VillaId: "lagoon-garden",
            CheckIn: new DateOnly(2026, 7, 7),
            CheckOut: new DateOnly(2026, 7, 9),
            Adults: 2,
            Children: 0,
            ReferenceToday: new DateOnly(2026, 6, 1));

        var response = await client.PostAsJsonAsync("/api/v1/pricing/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
        Assert.NotNull(quote);
        Assert.All(quote.NightBreakdowns, n =>
        {
            Assert.Equal("green", n.SeasonTier);
            Assert.Equal(0.90m, n.SeasonMultiplier);
            Assert.Equal(13_050_000L, n.NightlyRateVnd);
        });
    }

    [Fact]
    public async Task PricingQuote_EnforcesPromoCodeMaxCapAndScalesPerGuestAddOns()
    {
        using var client = _factory.CreateClient();
        // Imperial Headland (84M/night * 3 nights = 252M -> 15% = 37.8M -> capped at 15M VND)
        var req = new PricingQuoteRequest(
            VillaId: "imperial-headland",
            CheckIn: new DateOnly(2026, 11, 9),
            CheckOut: new DateOnly(2026, 11, 12),
            Adults: 9, // 1 extra guest over baseOccupancy 8 -> +4.8M/night * 3 = 14.4M
            Children: 0,
            AddOnIds: ["sunset-yacht", "sommelier-tasting"], // 18.5M + 9 * 2.6M (23.4M) = 41.9M
            PromoCode: "AURELIA15",
            ReferenceToday: new DateOnly(2026, 11, 1));

        var response = await client.PostAsJsonAsync("/api/v1/pricing/quote", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var quote = await response.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
        Assert.NotNull(quote);
        Assert.Equal(1, quote.ExtraGuests);
        Assert.Equal(14_400_000L, quote.ExtraGuestSubtotalVnd);
        Assert.Equal("valid", quote.Promo.Status);
        Assert.True(quote.Promo.CapApplied);
        Assert.Equal(15_000_000L, quote.Promo.DiscountVnd);
        Assert.Equal(41_900_000L, quote.AddOnsSubtotalVnd);
        Assert.True(quote.ComplimentaryTransferUnlocked);
    }

    [Fact]
    public async Task PricingQuote_EarlyBirdRejectsShortLeadDays_AndInvalidDateRangeReturns400()
    {
        using var client = _factory.CreateClient();
        var shortLeadReq = new PricingQuoteRequest(
            VillaId: "oceanfront-pool",
            CheckIn: new DateOnly(2026, 11, 10),
            CheckOut: new DateOnly(2026, 11, 12),
            Adults: 2,
            Children: 0,
            PromoCode: "EARLYBIRD10",
            ReferenceToday: new DateOnly(2026, 11, 1)); // Only 9 days lead < 30

        var okRes = await client.PostAsJsonAsync("/api/v1/pricing/quote", shortLeadReq);
        Assert.Equal(HttpStatusCode.OK, okRes.StatusCode);
        var quote = await okRes.Content.ReadFromJsonAsync<PricingQuoteResult>(JsonOptions);
        Assert.NotNull(quote);
        Assert.Equal("min_lead_days_not_met", quote.Promo.Status);
        Assert.Equal(0L, quote.Promo.DiscountVnd);

        // Checkout before check-in returns 400 Bad Request
        var badDateReq = shortLeadReq with
        {
            CheckIn = new DateOnly(2026, 11, 15),
            CheckOut = new DateOnly(2026, 11, 12)
        };
        var badRes = await client.PostAsJsonAsync("/api/v1/pricing/quote", badDateReq);
        Assert.Equal(HttpStatusCode.BadRequest, badRes.StatusCode);
    }

    [Fact]
    public async Task RevParForecast_DirectNetRevParExceedsOta18PercentCommissionWithPositiveMonthlyRecovery()
    {
        using var client = _factory.CreateClient();
        var req = new YieldForecastRequest(
            VillaId: "all",
            StartDate: new DateOnly(2026, 12, 1),
            HorizonDays: 30,
            PeakWeekendSurgePercent: 22,
            DirectBookingDiscountPercent: 8,
            MinStayNights: 2,
            OtaCommissionRate: 0.18m);

        var response = await client.PostAsJsonAsync("/api/v1/yield/revpar-forecast", req);
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        var forecast = await response.Content.ReadFromJsonAsync<YieldForecastResponse>(JsonOptions);
        Assert.NotNull(forecast);
        Assert.Equal(28, forecast.InventoryUnits);
        Assert.Equal(30, forecast.Days.Count);
        Assert.True(forecast.AvgDirectNetRevParVnd > forecast.AvgOtaNetRevParVnd);
        Assert.True(forecast.RevParLiftPercent > 0m);
        Assert.True(forecast.MonthlyProfitRecoveryVnd > 0L);
        Assert.True(forecast.AnnualizedProfitRecoveryUsd > forecast.MonthlyProfitRecoveryUsd * 12m);
        Assert.Equal(
            forecast.Days.Sum(d => d.DailyProfitRecoveryVnd),
            forecast.MonthlyProfitRecoveryVnd);
    }

    [Fact]
    public async Task RevParForecast_RespondsDynamicallyToSurgeDiscountAndMinStayLevers()
    {
        using var client = _factory.CreateClient();
        var start = new DateOnly(2026, 12, 1);

        var baseline = await (await client.PostAsJsonAsync("/api/v1/yield/revpar-forecast",
            new YieldForecastRequest("cliffside-horizon", start, 30, 0, 5, 1, 0.18m)))
            .Content.ReadFromJsonAsync<YieldForecastResponse>(JsonOptions);

        var highSurge = await (await client.PostAsJsonAsync("/api/v1/yield/revpar-forecast",
            new YieldForecastRequest("cliffside-horizon", start, 30, 38, 5, 1, 0.18m)))
            .Content.ReadFromJsonAsync<YieldForecastResponse>(JsonOptions);

        var highDiscountAndMinStay = await (await client.PostAsJsonAsync("/api/v1/yield/revpar-forecast",
            new YieldForecastRequest("cliffside-horizon", start, 30, 18, 14, 4, 0.18m)))
            .Content.ReadFromJsonAsync<YieldForecastResponse>(JsonOptions);

        Assert.NotNull(baseline);
        Assert.NotNull(highSurge);
        Assert.NotNull(highDiscountAndMinStay);

        Assert.True(highSurge.AvgGrossAdrVnd > baseline.AvgGrossAdrVnd);
        Assert.True(highSurge.AvgOccupancyPercent < baseline.AvgOccupancyPercent);
        Assert.True(highDiscountAndMinStay.DirectChannelSharePercent > baseline.DirectChannelSharePercent);
        Assert.True(highDiscountAndMinStay.AvgDirectNetRevParVnd > highDiscountAndMinStay.AvgOtaNetRevParVnd);
    }

    [Fact]
    public async Task RevParForecast_RejectsOutOfRangeParametersWith400BadRequest()
    {
        using var client = _factory.CreateClient();
        var invalidReq = new YieldForecastRequest(
            VillaId: "all",
            StartDate: new DateOnly(2026, 12, 1),
            HorizonDays: 30,
            PeakWeekendSurgePercent: 80, // > 45% max
            DirectBookingDiscountPercent: 8,
            MinStayNights: 2);

        var response = await client.PostAsJsonAsync("/api/v1/yield/revpar-forecast", invalidReq);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
