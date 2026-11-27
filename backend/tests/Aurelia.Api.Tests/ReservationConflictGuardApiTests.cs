using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Aurelia.Domain.Models;
using Aurelia.Domain.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Xunit;

namespace Aurelia.Api.Tests;

public sealed class ReservationConflictGuardApiTests
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private static HttpRequestMessage BuildReservationPost(CreateReservationRequest payload, string? idempotencyKey)
    {
        var message = new HttpRequestMessage(HttpMethod.Post, "/api/v1/reservations")
        {
            Content = JsonContent.Create(payload)
        };
        if (idempotencyKey is not null)
        {
            message.Headers.Add("Idempotency-Key", idempotencyKey);
        }
        return message;
    }

    [Fact]
    public async Task CreateReservation_MissingIdempotencyKey_Returns400BadRequest()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new CreateReservationRequest(
            VillaId: "imperial-headland",
            CheckIn: new DateOnly(2027, 1, 10),
            CheckOut: new DateOnly(2027, 1, 13),
            Adults: 4,
            Children: 0,
            GuestName: "Truong Van Tinh",
            GuestEmail: "tinh@aurelia.vn");

        using var httpReq = BuildReservationPost(req, idempotencyKey: null);
        var response = await client.SendAsync(httpReq);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("MISSING_IDEMPOTENCY_KEY", body.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task CreateReservation_ValidRequest_Returns201CreatedAndCanBeFetchedByBookingCode()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new CreateReservationRequest(
            VillaId: "cliffside-horizon",
            CheckIn: new DateOnly(2027, 1, 15),
            CheckOut: new DateOnly(2027, 1, 18),
            Adults: 2,
            Children: 0,
            GuestName: "Nguyen Minh Anh",
            GuestEmail: "minhanh@aurelia.vn",
            PromoCode: "HONEYMOON",
            AddOnIds: ["floating-breakfast"]);

        using var httpReq = BuildReservationPost(req, "idem-create-001");
        var response = await client.SendAsync(httpReq);

        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
        Assert.NotNull(response.Headers.Location);

        var created = await response.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);
        Assert.NotNull(created);
        Assert.StartsWith("AUR-", created.BookingCode);
        Assert.Equal("V-02-U1", created.VillaUnitCode);
        Assert.Equal(3, created.Nights);
        Assert.Equal("HONEYMOON", created.PromoCode);

        var fetchedRes = await client.GetAsync($"/api/v1/reservations/{created.BookingCode}");
        Assert.Equal(HttpStatusCode.OK, fetchedRes.StatusCode);
        var fetched = await fetchedRes.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);
        Assert.Equal(created.BookingCode, fetched?.BookingCode);
    }

    [Fact]
    public async Task CreateReservation_SameIdempotencyKeyReplay_Returns200OkWithReplayHeaderAndNoDuplicate()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req = new CreateReservationRequest(
            VillaId: "imperial-headland",
            CheckIn: new DateOnly(2027, 2, 1),
            CheckOut: new DateOnly(2027, 2, 4),
            Adults: 4,
            Children: 0,
            GuestName: "Elena Rostova",
            GuestEmail: "elena@horizon.io");

        using var firstReq = BuildReservationPost(req, "idem-replay-key-99");
        var firstRes = await client.SendAsync(firstReq);
        Assert.Equal(HttpStatusCode.Created, firstRes.StatusCode);
        var firstRecord = await firstRes.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);

        using var replayReq = BuildReservationPost(req, "idem-replay-key-99");
        var replayRes = await client.SendAsync(replayReq);
        Assert.Equal(HttpStatusCode.OK, replayRes.StatusCode);
        Assert.True(replayRes.Headers.TryGetValues("Idempotency-Replayed", out var headerValues));
        Assert.Equal("true", Assert.Single(headerValues));

        var replayedRecord = await replayRes.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);
        Assert.Equal(firstRecord?.BookingCode, replayedRecord?.BookingCode);
        Assert.Equal(firstRecord?.GrandTotalVnd, replayedRecord?.GrandTotalVnd);
    }

    [Fact]
    public async Task CreateReservation_SameIdempotencyKeyDifferentPayload_Returns409Conflict()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var req1 = new CreateReservationRequest(
            VillaId: "imperial-headland",
            CheckIn: new DateOnly(2027, 2, 10),
            CheckOut: new DateOnly(2027, 2, 12),
            Adults: 2,
            Children: 0,
            GuestName: "Guest A",
            GuestEmail: "a@aurelia.vn");

        var req2 = req1 with { CheckOut = new DateOnly(2027, 2, 14) };

        using var first = BuildReservationPost(req1, "idem-mismatch-1");
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(first)).StatusCode);

        using var second = BuildReservationPost(req2, "idem-mismatch-1");
        var conflictRes = await client.SendAsync(second);
        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        var problem = await conflictRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD", problem.GetProperty("errorCode").GetString());
    }

    [Fact]
    public async Task BackToBackCheckoutAndCheckIn_SameDateBoundary_BothSucceed201Created()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // Stay 1: [2027-03-01 .. 2027-03-03) on single-unit V-06-U1
        var stay1 = new CreateReservationRequest(
            VillaId: "imperial-headland",
            VillaUnitCode: "V-06-U1",
            CheckIn: new DateOnly(2027, 3, 1),
            CheckOut: new DateOnly(2027, 3, 3),
            Adults: 4,
            Children: 0,
            GuestName: "BackToBack First",
            GuestEmail: "first@aurelia.vn");

        // Stay 2: [2027-03-03 .. 2027-03-05) starts on exact checkout morning of Stay 1 -> MUST SUCCEED
        var stay2 = stay1 with
        {
            CheckIn = new DateOnly(2027, 3, 3),
            CheckOut = new DateOnly(2027, 3, 5),
            GuestName = "BackToBack Second",
            GuestEmail = "second@aurelia.vn"
        };

        using var req1 = BuildReservationPost(stay1, "idem-b2b-1");
        var res1 = await client.SendAsync(req1);
        Assert.Equal(HttpStatusCode.Created, res1.StatusCode);

        using var req2 = BuildReservationPost(stay2, "idem-b2b-2");
        var res2 = await client.SendAsync(req2);
        Assert.Equal(HttpStatusCode.Created, res2.StatusCode);

        // Also allow immediately preceding stay [2027-02-27 .. 2027-03-01)
        var stay0 = stay1 with
        {
            CheckIn = new DateOnly(2027, 2, 27),
            CheckOut = new DateOnly(2027, 3, 1),
            GuestName = "BackToBack Zero",
            GuestEmail = "zero@aurelia.vn"
        };
        using var req0 = BuildReservationPost(stay0, "idem-b2b-0");
        var res0 = await client.SendAsync(req0);
        Assert.Equal(HttpStatusCode.Created, res0.StatusCode);
    }

    [Theory]
    [InlineData("2027-04-02", "2027-04-06")] // Partial overlap at tail
    [InlineData("2027-04-05", "2027-04-12")] // Partial overlap at head
    [InlineData("2027-04-05", "2027-04-08")] // Fully enclosed inside existing stay
    [InlineData("2027-04-01", "2027-04-15")] // Fully enclosing existing stay
    [InlineData("2027-04-04", "2027-04-10")] // Exact identical date window
    public async Task OverlappingDateWindows_AreRejectedWith409Conflict(string candidateIn, string candidateOut)
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // Anchor reservation: [2027-04-04 .. 2027-04-10) on single-unit V-05-U1
        var anchor = new CreateReservationRequest(
            VillaId: "peninsula-three-bed",
            VillaUnitCode: "V-05-U1",
            CheckIn: new DateOnly(2027, 4, 4),
            CheckOut: new DateOnly(2027, 4, 10),
            Adults: 4,
            Children: 0,
            GuestName: "Anchor Guest",
            GuestEmail: "anchor@aurelia.vn");

        using var anchorReq = BuildReservationPost(anchor, "idem-anchor-1");
        Assert.Equal(HttpStatusCode.Created, (await client.SendAsync(anchorReq)).StatusCode);

        var overlapping = anchor with
        {
            CheckIn = DateOnly.Parse(candidateIn),
            CheckOut = DateOnly.Parse(candidateOut),
            GuestName = "Overlap Challenger",
            GuestEmail = "challenger@aurelia.vn"
        };

        using var overlapReq = BuildReservationPost(overlapping, $"idem-overlap-{candidateIn}-{candidateOut}");
        var conflictRes = await client.SendAsync(overlapReq);

        Assert.Equal(HttpStatusCode.Conflict, conflictRes.StatusCode);
        var problem = await conflictRes.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("VILLA_DATE_OVERLAP_CONFLICT", problem.GetProperty("errorCode").GetString());
        Assert.Equal("2027-04-04", problem.GetProperty("conflictingCheckIn").GetString());
        Assert.Equal("2027-04-10", problem.GetProperty("conflictingCheckOut").GetString());
    }

    [Fact]
    public async Task TenWayConcurrentBookingRace_SameVillaUnitAndDates_ProducesExactlyOne201AndNine409()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var tasks = Enumerable.Range(1, 10).Select(async idx =>
        {
            var req = new CreateReservationRequest(
                VillaId: "imperial-headland",
                VillaUnitCode: "V-06-U1",
                CheckIn: new DateOnly(2027, 5, 10),
                CheckOut: new DateOnly(2027, 5, 14),
                Adults: 6,
                Children: 0,
                GuestName: $"Concurrent Guest {idx}",
                GuestEmail: $"guest{idx}@aurelia.vn");

            using var msg = BuildReservationPost(req, $"race-key-{idx}");
            return await client.SendAsync(msg);
        });

        var responses = await Task.WhenAll(tasks);

        var createdCount = responses.Count(r => r.StatusCode == HttpStatusCode.Created);
        var conflictCount = responses.Count(r => r.StatusCode == HttpStatusCode.Conflict);

        Assert.Equal(1, createdCount);
        Assert.Equal(9, conflictCount);

        var health = await client.GetFromJsonAsync<JsonElement>("/health", JsonOptions);
        Assert.Equal(1, health.GetProperty("activeReservations").GetInt32());
    }

    [Fact]
    public async Task TenWayConcurrentIdempotentRetryStorm_SameKey_CreatesExactlyOneReservation()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var payload = new CreateReservationRequest(
            VillaId: "peninsula-three-bed",
            CheckIn: new DateOnly(2027, 6, 1),
            CheckOut: new DateOnly(2027, 6, 4),
            Adults: 4,
            Children: 0,
            GuestName: "Retry Storm Guest",
            GuestEmail: "retry@aurelia.vn");

        var tasks = Enumerable.Range(1, 10).Select(async _ =>
        {
            using var msg = BuildReservationPost(payload, "shared-retry-storm-key-42");
            var res = await client.SendAsync(msg);
            var rec = await res.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);
            return (res.StatusCode, rec!.BookingCode);
        });

        var results = await Task.WhenAll(tasks);

        Assert.Equal(1, results.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(9, results.Count(r => r.StatusCode == HttpStatusCode.OK));
        Assert.Single(results.Select(r => r.BookingCode).Distinct());
    }

    [Fact]
    public async Task MultiUnitVillaPool_AllocatesAllThreeUnitsThenRejectsFourthOverlapWith409()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        // oceanfront-pool (V-01) has 3 physical units: V-01-U1, V-01-U2, V-01-U3
        var allocatedUnits = new List<string>();
        for (var i = 1; i <= 3; i++)
        {
            var req = new CreateReservationRequest(
                VillaId: "oceanfront-pool",
                CheckIn: new DateOnly(2027, 7, 10),
                CheckOut: new DateOnly(2027, 7, 13),
                Adults: 2,
                Children: 0,
                GuestName: $"Pool Guest {i}",
                GuestEmail: $"pool{i}@aurelia.vn");

            using var msg = BuildReservationPost(req, $"pool-key-{i}");
            var res = await client.SendAsync(msg);
            Assert.Equal(HttpStatusCode.Created, res.StatusCode);
            var rec = await res.Content.ReadFromJsonAsync<ReservationRecord>(JsonOptions);
            allocatedUnits.Add(rec!.VillaUnitCode);
        }

        Assert.Equal(["V-01-U1", "V-01-U2", "V-01-U3"], allocatedUnits);

        // 4th overlapping reservation for same dates MUST be rejected with 409 Conflict
        var fourthReq = new CreateReservationRequest(
            VillaId: "oceanfront-pool",
            CheckIn: new DateOnly(2027, 7, 11),
            CheckOut: new DateOnly(2027, 7, 14),
            Adults: 2,
            Children: 0,
            GuestName: "Pool Guest 4",
            GuestEmail: "pool4@aurelia.vn");

        using var fourthMsg = BuildReservationPost(fourthReq, "pool-key-4");
        var fourthRes = await client.SendAsync(fourthMsg);
        Assert.Equal(HttpStatusCode.Conflict, fourthRes.StatusCode);
    }

    [Fact]
    public void DomainIntervalPredicate_VerifiesExactHalfOpenIntervalIntersectionMath()
    {
        var d1 = new DateOnly(2027, 1, 1);
        var d3 = new DateOnly(2027, 1, 3);
        var d5 = new DateOnly(2027, 1, 5);
        var d2 = new DateOnly(2027, 1, 2);

        Assert.False(VillaReservationConflictGuard.IntervalsOverlap(d1, d3, d3, d5));
        Assert.False(VillaReservationConflictGuard.IntervalsOverlap(d3, d5, d1, d3));
        Assert.True(VillaReservationConflictGuard.IntervalsOverlap(d1, d3, d2, d5));
        Assert.True(VillaReservationConflictGuard.IntervalsOverlap(d2, d5, d1, d3));
    }

    [Fact]
    public async Task GetReservation_UnknownCode_Returns404NotFound()
    {
        using var factory = new WebApplicationFactory<Program>();
        using var client = factory.CreateClient();

        var response = await client.GetAsync("/api/v1/reservations/AUR-ZZZZ");
        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
    }
}
