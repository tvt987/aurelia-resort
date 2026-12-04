using System.Text.Json;
using System.Text.Json.Serialization;
using Aurelia.Domain.Models;
using Aurelia.Domain.Services;

var builder = WebApplication.CreateBuilder(args);

builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull;
    options.SerializerOptions.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase));
});

builder.Services.AddProblemDetails();

var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? ["http://localhost:4332", "http://localhost:8080"];

builder.Services.AddCors(options =>
{
    options.AddPolicy("AureliaFrontend", policy =>
    {
        policy.WithOrigins(allowedOrigins)
            .AllowAnyHeader()
            .AllowAnyMethod()
            .WithExposedHeaders("Idempotency-Replayed", "Location");
    });
});

builder.Services.AddSingleton<DynamicPricingEngine>();
builder.Services.AddSingleton<RevParYieldAnalyzer>();
builder.Services.AddSingleton<VillaReservationConflictGuard>();
builder.Services.AddSingleton<EstateMasterplanService>();
builder.Services.AddSingleton<RateRulesOptimizerEngine>();
builder.Services.AddSingleton<SuiteHold72hLocker>();

var app = builder.Build();

app.UseExceptionHandler();
app.UseCors("AureliaFrontend");

// Strict hospitality security headers
app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["X-Frame-Options"] = "DENY";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    await next();
});

// GET /health
app.MapGet("/health", (VillaReservationConflictGuard guard) => Results.Ok(new
{
    status = "healthy",
    service = "aurelia-phu-quoc-pms-api",
    version = "4.0.0",
    runtime = Environment.Version.ToString(),
    villaCategories = VillaCatalog.Villas.Count,
    totalEstateVillas = VillaCatalog.Villas.Sum(v => v.EstateInventoryUnits),
    activeReservations = guard.ActiveReservationCount,
    timestampUtc = DateTimeOffset.UtcNow
}));

// GET /api/v1/villas
app.MapGet("/api/v1/villas", () => Results.Ok(new
{
    resort = "Aurelia Phu Quoc Resort & Villas",
    location = "Bai Kem South Peninsula, An Thoi, Phu Quoc, Vietnam",
    totalCategories = VillaCatalog.Villas.Count,
    totalEstateVillas = VillaCatalog.Villas.Sum(v => v.EstateInventoryUnits),
    villas = VillaCatalog.Villas.Select(v => new
    {
        v.Id,
        v.Code,
        v.NameEn,
        v.NameVi,
        v.ViewType,
        v.Bedrooms,
        v.AreaSqm,
        v.PoolLengthM,
        v.ElevationM,
        v.SunsetBearing,
        v.DirectSunset,
        v.BaseRateVnd,
        baseRateUsd = VillaCatalog.VndToUsd(v.BaseRateVnd),
        v.BaseOccupancy,
        v.MaxAdults,
        v.MaxGuests,
        v.ExtraGuestFeeVnd,
        v.AvailableUnits,
        v.EstateInventoryUnits,
        unitCodes = VillaCatalog.GetUnitCodesForVilla(v)
    })
}));

// POST /api/v1/pricing/quote
app.MapPost("/api/v1/pricing/quote", (PricingQuoteRequest request, DynamicPricingEngine pricingEngine) =>
{
    var quote = pricingEngine.CalculateQuote(request);
    if (!quote.Valid)
    {
        return Results.Problem(
            title: "Invalid pricing quote request",
            detail: $"Validation failed with code '{quote.ValidationError}'.",
            statusCode: StatusCodes.Status400BadRequest,
            extensions: new Dictionary<string, object?>
            {
                ["errorCode"] = quote.ValidationError
            });
    }

    return Results.Ok(quote);
});

// POST /api/v1/reservations (requires Idempotency-Key; 201 Created, 200 OK replay, 409 Conflict overlap)
app.MapPost("/api/v1/reservations", (
    HttpContext httpContext,
    CreateReservationRequest request,
    VillaReservationConflictGuard guard) =>
{
    var idempotencyKey = httpContext.Request.Headers["Idempotency-Key"].FirstOrDefault();
    var outcome = guard.TryCreateReservation(request, idempotencyKey);

    return outcome.Kind switch
    {
        ReservationOutcomeKind.Created when outcome.Reservation is not null =>
            Results.Created($"/api/v1/reservations/{outcome.Reservation.BookingCode}", outcome.Reservation),

        ReservationOutcomeKind.IdempotentReplay when outcome.Reservation is not null =>
            ReplayOk(httpContext, outcome.Reservation),

        ReservationOutcomeKind.ConflictOverlappingDates =>
            Results.Problem(
                title: "Villa reservation date conflict",
                detail: outcome.ErrorDetail,
                statusCode: StatusCodes.Status409Conflict,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = outcome.ErrorCode,
                    ["conflictingBookingCode"] = outcome.ConflictingBookingCode,
                    ["conflictingCheckIn"] = outcome.ConflictingCheckIn?.ToString("yyyy-MM-dd"),
                    ["conflictingCheckOut"] = outcome.ConflictingCheckOut?.ToString("yyyy-MM-dd")
                }),

        ReservationOutcomeKind.ConflictIdempotencyMismatch =>
            Results.Problem(
                title: "Idempotency key payload mismatch",
                detail: outcome.ErrorDetail,
                statusCode: StatusCodes.Status409Conflict,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = outcome.ErrorCode,
                    ["conflictingBookingCode"] = outcome.ConflictingBookingCode
                }),

        _ =>
            Results.Problem(
                title: "Reservation validation failed",
                detail: outcome.ErrorDetail ?? "Invalid reservation request.",
                statusCode: StatusCodes.Status400BadRequest,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = outcome.ErrorCode ?? "VALIDATION_FAILED"
                })
    };
});

// GET /api/v1/reservations/{bookingCode}
app.MapGet("/api/v1/reservations/{bookingCode}", (string bookingCode, VillaReservationConflictGuard guard) =>
{
    var record = guard.GetByBookingCode(bookingCode);
    if (record is null)
    {
        return Results.Problem(
            title: "Reservation not found",
            detail: $"No active reservation found for booking code '{bookingCode}'.",
            statusCode: StatusCodes.Status404NotFound);
    }

    return Results.Ok(record);
});

// POST /api/v1/yield/revpar-forecast
app.MapPost("/api/v1/yield/revpar-forecast", (YieldForecastRequest request, RevParYieldAnalyzer analyzer) =>
{
    var validationError = RevParYieldAnalyzer.ValidateRequest(request);
    if (validationError is not null)
    {
        return Results.Problem(
            title: "Invalid RevPAR yield forecast parameters",
            detail: validationError,
            statusCode: StatusCodes.Status400BadRequest);
    }

    var result = analyzer.Forecast(request);
    return Results.Ok(result);
});

// GET /api/v1/estate/masterplan?date=YYYY-MM-DD
app.MapGet("/api/v1/estate/masterplan", (string? date, EstateMasterplanService masterplanService) =>
{
    DateOnly? parsedDate = null;
    if (!string.IsNullOrWhiteSpace(date))
    {
        if (!DateOnly.TryParseExact(date.Trim(), "yyyy-MM-dd", out var validDate))
        {
            return Results.Problem(
                title: "Invalid reference date query parameter",
                detail: $"Query parameter 'date' must follow ISO format YYYY-MM-DD (received '{date}').",
                statusCode: StatusCodes.Status400BadRequest,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = "INVALID_REFERENCE_DATE"
                });
        }
        parsedDate = validDate;
    }

    return Results.Ok(masterplanService.GetMasterplan(parsedDate));
});

// POST /api/v1/pricing/rate-rules
app.MapPost("/api/v1/pricing/rate-rules", (RateRulesEvaluationRequest request, RateRulesOptimizerEngine engine) =>
{
    var validationError = RateRulesOptimizerEngine.ValidateRequest(request);
    if (validationError is not null)
    {
        return Results.Problem(
            title: "Invalid rate rules optimization request",
            detail: validationError,
            statusCode: StatusCodes.Status400BadRequest,
            extensions: new Dictionary<string, object?>
            {
                ["errorCode"] = "INVALID_RATE_RULES_REQUEST"
            });
    }

    return Results.Ok(engine.Evaluate(request));
});

// GET /api/v1/villas/inventory-18 (Wave 11 18-Villa Spatial Registry)
app.MapGet("/api/v1/villas/inventory-18", () => Results.Ok(new
{
    resort = "Aurelia Phu Quoc Resort & Villas v6.0",
    totalVillas = CoastalSpatialEngine.Villas18.Count,
    currencies = CoastalSpatialEngine.FxVndPerUnit,
    villas = CoastalSpatialEngine.Villas18
}));

// GET /api/v1/microclimate/{villaCode}?hour=17.25&season=vernal&breeze=calm
app.MapGet("/api/v1/microclimate/{villaCode}", (string villaCode, double? hour, string? season, string? breeze) =>
{
    var villa = CoastalSpatialEngine.FindVilla18(villaCode);
    if (villa is null)
    {
        return Results.Problem(
            title: "Villa not found",
            detail: $"Villa '{villaCode}' was not found in the 18-villa registry.",
            statusCode: StatusCodes.Status404NotFound);
    }

    var result = CoastalSpatialEngine.ComputeCoastalMicroclimate(
        villa,
        hour ?? 17.25,
        season ?? "vernal",
        breeze ?? "calm");
    return Results.Ok(result);
});

// GET /api/v1/holds (active 72h suite holds)
app.MapGet("/api/v1/holds", (SuiteHold72hLocker locker) => Results.Ok(new
{
    activeCount = locker.ListActiveHolds().Count,
    holds = locker.ListActiveHolds()
}));

// POST /api/v1/holds (72h Suite Hold Lock: 201 Created, 200 OK replay, 409 Conflict overlap/mismatch)
app.MapPost("/api/v1/holds", (
    HttpContext httpContext,
    SuiteHoldRequest request,
    SuiteHold72hLocker locker) =>
{
    var idempotencyKey = httpContext.Request.Headers["Idempotency-Key"].FirstOrDefault();
    var outcome = locker.TryAcquireHold(request, idempotencyKey);

    return outcome.Kind switch
    {
        SuiteHoldOutcomeKind.Created when outcome.Hold is not null =>
            Results.Created($"/api/v1/holds/{outcome.Hold.HoldId}", outcome.Hold),

        SuiteHoldOutcomeKind.IdempotentReplay when outcome.Hold is not null =>
            ReplayHoldOk(httpContext, outcome.Hold),

        SuiteHoldOutcomeKind.ConflictOverlap or SuiteHoldOutcomeKind.ConflictVipReserved or SuiteHoldOutcomeKind.ConflictIdempotencyMismatch =>
            Results.Problem(
                title: "Suite 72h hold conflict",
                detail: outcome.ErrorDetail,
                statusCode: StatusCodes.Status409Conflict,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = outcome.ErrorCode,
                    ["conflictingHoldId"] = outcome.ConflictingHoldId
                }),

        SuiteHoldOutcomeKind.NotFound =>
            Results.Problem(
                title: "Villa not found",
                detail: outcome.ErrorDetail,
                statusCode: StatusCodes.Status404NotFound),

        _ =>
            Results.Problem(
                title: "Invalid suite hold request",
                detail: outcome.ErrorDetail ?? "Invalid suite hold request.",
                statusCode: StatusCodes.Status400BadRequest,
                extensions: new Dictionary<string, object?>
                {
                    ["errorCode"] = outcome.ErrorCode ?? "INVALID_HOLD_REQUEST"
                })
    };
});

app.Run();

static IResult ReplayOk(HttpContext context, ReservationRecord reservation)
{
    context.Response.Headers["Idempotency-Replayed"] = "true";
    return Results.Ok(reservation);
}

static IResult ReplayHoldOk(HttpContext context, SuiteHoldRecord hold)
{
    context.Response.Headers["Idempotency-Replayed"] = "true";
    return Results.Ok(hold);
}

public partial class Program;
