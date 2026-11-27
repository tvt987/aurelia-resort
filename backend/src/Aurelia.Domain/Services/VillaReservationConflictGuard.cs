using System.Security.Cryptography;
using System.Text;
using Aurelia.Domain.Models;

namespace Aurelia.Domain.Services;

/// <summary>
/// Thread-safe Overlapping-Date Villa Reservation Conflict Guard with Idempotency-Key safe replay.
/// Guarantees zero double-bookings under concurrent reservation storms using strict half-open
/// date-interval intersection: IntervalsOverlap(startA, endA, startB, endB) := startA &lt; endB &amp;&amp; startB &lt; endA.
/// </summary>
public sealed class VillaReservationConflictGuard
{
    private const string BookingAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

    private readonly DynamicPricingEngine _pricingEngine;
    private readonly Lock _syncLock = new();
    private readonly Dictionary<string, ReservationRecord> _byBookingCode = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, (string RequestFingerprint, ReservationRecord Record)> _byIdempotencyKey = new(StringComparer.Ordinal);
    private readonly List<ReservationRecord> _activeReservations = [];
    private int _sequenceCounter;

    public VillaReservationConflictGuard(DynamicPricingEngine pricingEngine)
    {
        _pricingEngine = pricingEngine;
    }

    /// <summary>
    /// Half-open interval intersection predicate [startA, endA) ∩ [startB, endB) != ∅.
    /// Permits back-to-back checkout/check-in on the same date (e.g. [Jan 1..Jan 3) and [Jan 3..Jan 5)).
    /// </summary>
    public static bool IntervalsOverlap(DateOnly startA, DateOnly endA, DateOnly startB, DateOnly endB) =>
        startA < endB && startB < endA;

    public int ActiveReservationCount
    {
        get
        {
            lock (_syncLock)
            {
                return _activeReservations.Count;
            }
        }
    }

    public ReservationRecord? GetByBookingCode(string bookingCode)
    {
        if (string.IsNullOrWhiteSpace(bookingCode)) return null;
        lock (_syncLock)
        {
            return _byBookingCode.TryGetValue(bookingCode.Trim(), out var found) ? found : null;
        }
    }

    public IReadOnlyList<ReservationRecord> ListActiveReservations()
    {
        lock (_syncLock)
        {
            return _activeReservations.ToList();
        }
    }

    public ReservationOutcome TryCreateReservation(
        CreateReservationRequest request,
        string? rawIdempotencyKey,
        DateOnly? referenceToday = null)
    {
        var idempotencyKey = (rawIdempotencyKey ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(idempotencyKey))
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: "MISSING_IDEMPOTENCY_KEY",
                ErrorDetail: "The Idempotency-Key HTTP header is required to create a villa reservation safely.");
        }

        if (idempotencyKey.Length > 128)
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: "INVALID_IDEMPOTENCY_KEY",
                ErrorDetail: "Idempotency-Key must be 128 characters or fewer.");
        }

        if (string.IsNullOrWhiteSpace(request.GuestName))
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: "INVALID_GUEST_NAME",
                ErrorDetail: "Primary guest full name is required.");
        }

        var email = (request.GuestEmail ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(email) || !email.Contains('@') || !email.Contains('.'))
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: "INVALID_GUEST_EMAIL",
                ErrorDetail: "A valid primary guest email address is required.");
        }

        var villa = VillaCatalog.FindVilla(request.VillaId);
        if (villa is null)
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: "INVALID_VILLA",
                ErrorDetail: $"Unknown villa category '{request.VillaId}'.");
        }

        var validUnits = VillaCatalog.GetUnitCodesForVilla(villa);
        string? requestedUnit = null;
        if (!string.IsNullOrWhiteSpace(request.VillaUnitCode))
        {
            var cleanedUnit = request.VillaUnitCode.Trim().ToUpperInvariant();
            if (!validUnits.Contains(cleanedUnit, StringComparer.OrdinalIgnoreCase))
            {
                return new ReservationOutcome(
                    Kind: ReservationOutcomeKind.ValidationFailed,
                    ErrorCode: "INVALID_VILLA_UNIT",
                    ErrorDetail: $"Unit '{cleanedUnit}' does not belong to villa '{villa.Id}'. Valid units: {string.Join(", ", validUnits)}.");
            }
            requestedUnit = cleanedUnit;
        }

        var quote = _pricingEngine.CalculateQuote(new PricingQuoteRequest(
            VillaId: villa.Id,
            CheckIn: request.CheckIn,
            CheckOut: request.CheckOut,
            Adults: request.Adults,
            Children: request.Children,
            AddOnIds: request.AddOnIds,
            PromoCode: request.PromoCode,
            ReferenceToday: referenceToday));

        if (!quote.Valid)
        {
            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.ValidationFailed,
                ErrorCode: quote.ValidationError ?? "INVALID_QUOTE",
                ErrorDetail: $"Reservation quote validation failed: {quote.ValidationError}.");
        }

        var fingerprint = ComputeRequestFingerprint(request, villa.Id, requestedUnit);

        // Atomic critical section: Idempotency verification + Interval-overlap conflict check + Persistence
        lock (_syncLock)
        {
            if (_byIdempotencyKey.TryGetValue(idempotencyKey, out var existingEntry))
            {
                if (string.Equals(existingEntry.RequestFingerprint, fingerprint, StringComparison.Ordinal))
                {
                    return new ReservationOutcome(
                        Kind: ReservationOutcomeKind.IdempotentReplay,
                        Reservation: existingEntry.Record);
                }

                return new ReservationOutcome(
                    Kind: ReservationOutcomeKind.ConflictIdempotencyMismatch,
                    ErrorCode: "IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD",
                    ErrorDetail: $"Idempotency-Key '{idempotencyKey}' was already bound to reservation '{existingEntry.Record.BookingCode}' with different parameters.",
                    ConflictingBookingCode: existingEntry.Record.BookingCode,
                    ConflictingCheckIn: existingEntry.Record.CheckIn,
                    ConflictingCheckOut: existingEntry.Record.CheckOut);
            }

            var candidateUnits = requestedUnit is not null ? [requestedUnit] : validUnits;
            string? allocatedUnit = null;
            ReservationRecord? firstConflict = null;

            foreach (var unitCode in candidateUnits)
            {
                var overlapping = _activeReservations.FirstOrDefault(existing =>
                    string.Equals(existing.VillaUnitCode, unitCode, StringComparison.OrdinalIgnoreCase) &&
                    IntervalsOverlap(existing.CheckIn, existing.CheckOut, request.CheckIn, request.CheckOut));

                if (overlapping is null)
                {
                    allocatedUnit = unitCode;
                    break;
                }

                firstConflict ??= overlapping;
            }

            if (allocatedUnit is null)
            {
                return new ReservationOutcome(
                    Kind: ReservationOutcomeKind.ConflictOverlappingDates,
                    ErrorCode: "VILLA_DATE_OVERLAP_CONFLICT",
                    ErrorDetail: $"Villa '{villa.Id}'{(requestedUnit is not null ? $" unit '{requestedUnit}'" : string.Empty)} has no open inventory for {request.CheckIn:yyyy-MM-dd} to {request.CheckOut:yyyy-MM-dd}. Overlaps reservation '{firstConflict?.BookingCode}' ({firstConflict?.CheckIn:yyyy-MM-dd}..{firstConflict?.CheckOut:yyyy-MM-dd}).",
                    ConflictingBookingCode: firstConflict?.BookingCode,
                    ConflictingCheckIn: firstConflict?.CheckIn,
                    ConflictingCheckOut: firstConflict?.CheckOut);
            }

            _sequenceCounter += 1;
            var bookingCode = GenerateBookingCode($"{idempotencyKey}|{allocatedUnit}|{_sequenceCounter}");
            while (_byBookingCode.ContainsKey(bookingCode))
            {
                _sequenceCounter += 1;
                bookingCode = GenerateBookingCode($"{idempotencyKey}|{allocatedUnit}|{_sequenceCounter}");
            }

            var record = new ReservationRecord(
                BookingCode: bookingCode,
                IdempotencyKey: idempotencyKey,
                Status: "confirmed_pending_deposit",
                VillaId: villa.Id,
                VillaCode: villa.Code,
                VillaUnitCode: allocatedUnit,
                VillaNameEn: villa.NameEn,
                CheckIn: quote.CheckIn,
                CheckOut: quote.CheckOut,
                Nights: quote.Nights,
                Adults: quote.Adults,
                Children: quote.Children,
                GuestName: request.GuestName.Trim(),
                GuestEmail: email,
                GuestPhone: (request.GuestPhone ?? string.Empty).Trim(),
                ArrivalTime: string.IsNullOrWhiteSpace(request.ArrivalTime) ? "14:00" : request.ArrivalTime.Trim(),
                SpecialRequests: (request.SpecialRequests ?? string.Empty).Trim(),
                PromoCode: quote.Promo.AppliedCode,
                AddOnIds: quote.AddOnItems.Select(a => a.Id).ToList(),
                RoomNetSubtotalVnd: quote.RoomNetSubtotalVnd,
                AddOnsSubtotalVnd: quote.AddOnsSubtotalVnd,
                ServiceChargeVnd: quote.ServiceChargeVnd,
                VatVnd: quote.VatVnd,
                GrandTotalVnd: quote.GrandTotalVnd,
                GrandTotalUsd: quote.GrandTotalUsd,
                DepositVnd: quote.DepositVnd,
                DepositUsd: quote.DepositUsd,
                CreatedAtUtc: DateTimeOffset.UtcNow);

            _activeReservations.Add(record);
            _byBookingCode[record.BookingCode] = record;
            _byIdempotencyKey[idempotencyKey] = (fingerprint, record);

            return new ReservationOutcome(
                Kind: ReservationOutcomeKind.Created,
                Reservation: record);
        }
    }

    private static string ComputeRequestFingerprint(
        CreateReservationRequest req,
        string normalizedVillaId,
        string? normalizedUnit)
    {
        var sortedAddOns = req.AddOnIds is { Count: > 0 }
            ? string.Join(",", req.AddOnIds.Select(x => x.Trim().ToLowerInvariant()).Distinct().OrderBy(x => x))
            : string.Empty;

        var canonical = string.Join("|",
            normalizedVillaId.ToLowerInvariant(),
            normalizedUnit ?? "*",
            req.CheckIn.ToString("yyyy-MM-dd"),
            req.CheckOut.ToString("yyyy-MM-dd"),
            req.Adults.ToString(),
            Math.Max(0, req.Children).ToString(),
            (req.PromoCode ?? string.Empty).Trim().ToUpperInvariant(),
            sortedAddOns,
            req.GuestEmail.Trim().ToLowerInvariant());

        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(canonical));
        return Convert.ToHexString(bytes);
    }

    private static string GenerateBookingCode(string seed)
    {
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(seed));
        Span<char> suffix = stackalloc char[4];
        for (var i = 0; i < 4; i++)
        {
            suffix[i] = BookingAlphabet[hash[i] % BookingAlphabet.Length];
        }
        return $"AUR-{new string(suffix)}";
    }
}
