# ADR-001: Interval-Overlap Villa Reservation Conflict Guard & Idempotency-Key Replay

- **Status**: Accepted & Implemented (v3.0)
- **Author**: Truong Van Tinh — Principal Solution Architect
- **Date**: 2026-11-28
- **Components**: `backend/src/Aurelia.Domain/Services/VillaReservationConflictGuard.cs`, `backend/src/Aurelia.Api/Program.cs`, `backend/tests/Aurelia.Api.Tests/ReservationConflictGuardApiTests.cs`

---

## 1. Context & Business Risk

Luxury beachfront resorts operate scarce, ultra-high-ADR physical assets (e.g., Aurelia Phu Quoc's single flagship `V-06-U1` Imperial Headland Estate at **84,000,000 VND / night**). During peak festive releases (Christmas, Lunar New Year, April 30 holidays) or viral direct-booking campaigns, two distinct concurrency hazards threaten revenue and brand trust:

1. **Double-Booking Race Condition**: Multiple guests simultaneously submit reservations for overlapping date windows on the same villa unit. Naive `SELECT COUNT(*) ... INSERT` checks under PostgreSQL `READ COMMITTED` suffer write skew and allow two competing transactions to both commit.
2. **Duplicate Charge / Inventory Exhaustion on Network Retry**: Mobile guests on ferry/airport cellular connections retry `POST /api/v1/reservations` after a gateway timeout. Without strict idempotency semantics, retries either consume a second villa unit in a multi-unit pool (`V-01-U2`) or fail spuriously with `409 Conflict` against the guest's own reservation.

---

## 2. Decision

We enforce a **two-layer concurrency and correctness contract** in `VillaReservationConflictGuard`:

### 2.1 Half-Open Date Interval Intersection (`[checkIn, checkOut)`)

Hotel stays occupy overnight slots starting at `checkIn` (14:00) and releasing on `checkOut` morning (12:00). Modeling stays as half-open intervals `[start, end)` yields a branchless, exact overlap predicate:

```csharp
public static bool IntervalsOverlap(DateOnly startA, DateOnly endA, DateOnly startB, DateOnly endB)
    => startA < endB && startB < endA;
```

- **Back-to-back check-out/check-in** (`[Jan 1, Jan 3)` and `[Jan 3, Jan 5)`): `Jan 1 < Jan 5 && Jan 3 < Jan 3` evaluates to **`false`** — cleanly **allowed** with zero wasted turnaround nights.
- **Partial, enclosed, enclosing, or identical overlaps**: Evaluates to **`true`** — strictly **rejected** with HTTP **`409 Conflict`** and RFC 7807 `ProblemDetails` naming the conflicting booking window.

### 2.2 Atomic Critical Section + Deterministic Unit Pool Assignment

Inside an exclusive `.NET 10` `System.Threading.Lock` critical section:
1. **Idempotency lookup** checks `_byIdempotencyKey` using a SHA-256 canonical fingerprint of `(villaId, villaUnitCode, checkIn, checkOut, adults, children, promoCode, sortedAddOnIds, guestEmail)`:
   - Matching key + matching fingerprint -> returns **`200 OK`** with `Idempotency-Replayed: true` and the original `ReservationRecord` (zero duplicate rows).
   - Matching key + different fingerprint -> returns **`409 Conflict`** (`IDEMPOTENCY_KEY_REUSED_WITH_DIFFERENT_PAYLOAD`), protecting against client bugs reusing stale keys.
2. **Physical unit assignment**: If `villaUnitCode` is specified (e.g., `V-06-U1`), conflict checking runs exclusively against that unit. If omitted, the guard scans `{VillaCode}-U1..U{N}` and allocates the first unit with zero overlapping active reservations; if all units are occupied, returns **`409 Conflict`**.

### 2.3 PostgreSQL 16 Production Persistence Mapping

When scaling horizontally across multiple API pods (`docker-compose.yml` -> `postgres:16-alpine` + `redis:7-alpine`), the exact same invariant is enforced directly at the storage engine level via PostgreSQL's `btree_gist` exclusion constraint, eliminating application-layer lock contention across replicas:

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE reservations (
    booking_code     VARCHAR(16) PRIMARY KEY,
    idempotency_key  VARCHAR(128) NOT NULL UNIQUE,
    request_hash     CHAR(64) NOT NULL,
    villa_unit_code  VARCHAR(16) NOT NULL,
    stay_period      DATERANGE NOT NULL, -- daterange(check_in, check_out, '[)')
    status           VARCHAR(32) NOT NULL,
    CONSTRAINT no_overlapping_active_stays
        EXCLUDE USING gist (
            villa_unit_code WITH =,
            stay_period WITH &&
        )
        WHERE (status <> 'cancelled')
);
```

SQLSTATE `23P01` (`exclusion_violation`) maps directly to `ReservationOutcomeKind.ConflictOverlappingDates` (`409 Conflict`), while SQLSTATE `23505` (`unique_violation` on `idempotency_key`) triggers atomic read-back and fingerprint verification (`200 OK` replay vs `409 Conflict` mismatch).

---

## 3. Alternatives Considered

| Option | Pros | Cons | Decision |
|---|---|---|---|
| **Half-open interval lock + PG GiST Exclusion + Idempotency Key (Chosen)** | Mathematically airtight against write skew; permits back-to-back stays; safe under retries; O(1) idempotency replay | Requires `btree_gist` extension in PostgreSQL | **Adopted** |
| **Per-Night Inventory Rows (`villa_nights` table)** | Simple unique key `(unit_code, stay_date)` | Multi-row insert amplification on 30-night stays; complex partial cleanup on cancellations | Rejected |
| **Redis Redlock Only** | Fast distributed mutex | Non-transactional if Redis fails over or GC pauses exceed TTL; violates financial durability | Rejected as sole guard (retained for read-through availability caching) |

---

## 4. Verification Evidence

Verified deterministically via `Aurelia.Api.Tests` (`WebApplicationFactory<Program>`):
- Back-to-back stays (`[2027-02-27..03-01]`, `[2027-03-01..03-03]`, `[2027-03-03..03-05]`) on `V-06-U1`: **3/3 return `201 Created`**.
- All 5 overlap topologies (head overlap, tail overlap, enclosed, enclosing, identical): **5/5 return `409 Conflict`**.
- **10-way concurrent booking race** (`Task.WhenAll`, 10 distinct keys on `V-06-U1` same dates): **strictly `1× 201 Created` + `9× 409 Conflict`**, `activeReservations == 1`.
- **10-way concurrent idempotent retry storm** (`Task.WhenAll`, 1 shared key): **strictly `1× 201 Created` + `9× 200 OK`**, all returning identical `BookingCode`.
