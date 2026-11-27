namespace Aurelia.Domain.Models;

public sealed record CreateReservationRequest(
    string VillaId,
    DateOnly CheckIn,
    DateOnly CheckOut,
    int Adults,
    int Children,
    string GuestName,
    string GuestEmail,
    string? GuestPhone = null,
    string? ArrivalTime = "14:00",
    string? SpecialRequests = null,
    IReadOnlyList<string>? AddOnIds = null,
    string? PromoCode = null,
    string? VillaUnitCode = null);

public sealed record ReservationRecord(
    string BookingCode,
    string IdempotencyKey,
    string Status,
    string VillaId,
    string VillaCode,
    string VillaUnitCode,
    string VillaNameEn,
    DateOnly CheckIn,
    DateOnly CheckOut,
    int Nights,
    int Adults,
    int Children,
    string GuestName,
    string GuestEmail,
    string GuestPhone,
    string ArrivalTime,
    string SpecialRequests,
    string? PromoCode,
    IReadOnlyList<string> AddOnIds,
    long RoomNetSubtotalVnd,
    long AddOnsSubtotalVnd,
    long ServiceChargeVnd,
    long VatVnd,
    long GrandTotalVnd,
    decimal GrandTotalUsd,
    long DepositVnd,
    decimal DepositUsd,
    DateTimeOffset CreatedAtUtc);

public enum ReservationOutcomeKind
{
    Created,
    IdempotentReplay,
    ConflictOverlappingDates,
    ConflictIdempotencyMismatch,
    ValidationFailed
}

public sealed record ReservationOutcome(
    ReservationOutcomeKind Kind,
    ReservationRecord? Reservation = null,
    string? ErrorCode = null,
    string? ErrorDetail = null,
    string? ConflictingBookingCode = null,
    DateOnly? ConflictingCheckIn = null,
    DateOnly? ConflictingCheckOut = null);
