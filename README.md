# Aurelia Phu Quoc Resort & Villas v3.0 — Full-Stack `.NET 10` Hospitality PMS & Dynamic RevPAR Yield Monorepo

[![Live Demo](https://img.shields.io/badge/Live_Platform-GitHub_Pages-2c5e4f?style=flat-square)](https://tvt987.github.io/aurelia-resort/)
[![Frontend Tests](https://img.shields.io/badge/Vitest-70_Passing-2c5e4f?style=flat-square)](#verification--benchmark-matrix)
[![Backend Tests](https://img.shields.io/badge/.NET_10_xUnit-25_Passing-b4532a?style=flat-square)](#verification--benchmark-matrix)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1.0-1e4b52?style=flat-square)](docs/openapi.yaml)

**Aurelia Phu Quoc Resort & Villas v3.0** is an end-to-end luxury hospitality Property Management System (PMS), direct booking engine, and General Manager Dynamic RevPAR Yield Studio engineered as a production **React 19 + TypeScript + Vite 6** & **Clean Architecture `.NET 10` Minimal API** monorepo.

Engineered to eliminate **18% OTA commissions** (Agoda / Booking.com), guarantee **zero double-bookings** under concurrent reservation races via half-open interval locks + `Idempotency-Key` replay, and deliver a sunlit 5-star Bai Kem Phu Quoc editorial experience.

---

## System Architecture

```mermaid
flowchart LR
    Guest["Guest / Resort GM Browser<br/>React 19 + TS + Tailwind v4<br/>Code-Split SPA + IndexedDB Vault"]
    Nginx["Nginx 1.27 Gateway<br/>Strict CSP · Gzip · Static Assets<br/>Reverse Proxy /api/*"]
    Api[".NET 10 Minimal API<br/>Aurelia.Api<br/>ProblemDetails · CORS · Security Headers"]
    Domain["Aurelia.Domain<br/>DynamicPricingEngine<br/>RevParYieldAnalyzer<br/>VillaReservationConflictGuard"]
    Pg[("PostgreSQL 16<br/>GiST Exclusion Lock<br/>daterange '[)'")]
    Redis[("Redis 7<br/>Availability & Yield<br/>Read-Through Cache")]

    Guest -->|HTTPS / SPA| Nginx
    Nginx -->|/api/v1/* + /health| Api
    Api --> Domain
    Domain --> Pg
    Domain --> Redis
```

---

## Key Capabilities Shipped in v3.0

### 1. Frontend Craft (Sunlit Phu Quoc 5-Star Editorial SPA)
- **Interactive Revenue Management (RevPAR / ADR) Yield Studio** (`src/engines/yieldRevenueEngine.ts` + lazy `YieldRevenueStudio.tsx`):
  - Real-time GM levers for **Peak Weekend Surge (`+0%` to `+45%`)**, **Direct Booking Discount (`0%` to `15%`)**, and **Minimum Length of Stay (`1–5 nights`)** across the 28-villa estate or individual villa tiers.
  - Pure declarative SVG 30-day occupancy & **Direct Net RevPAR vs 18%-Commission OTA Net RevPAR** comparison curve with daily inspector and monthly/annualized profit recovery metrics (VND & USD).
- **Private Villa Itinerary Timeline Builder Synced to Booking Quote & A4 Dossier** (`src/engines/itineraryEngine.ts`, `ConciergeItinerarySection.tsx`, `PrintFolioSheet.tsx`):
  - One-click bespoke experience toggles (*Sunrise Catamaran*, *Private Beach Chef*, *Holistic Spa Ritual*, *VIP Airport Transfer*) linked directly to `BookingQuote` totals (`selectedAddOnIds`) and embedded into the printable A4 Confirmation Dossier.
  - Drag-and-drop & keyboard/mobile day reassignment (`D−` / `D+`) persisted in local Guest Vault + UTF-8 BOM Markdown export.
- **Lazy Code-Splitting & Guest Vault Drawer**:
  - `React.lazy` chunks for `YieldRevenueStudio`, `MiceWeddingPlanner`, `ReservationCheckoutModal`, and `ConciergeVaultDrawer`, plus Vite `manualChunks` (`react`, `engines`, `qrcode`).
- **30-Day Dynamic Yield Availability Heatmap, Interactive Estate Masterplan, CAD Villa Blueprints, Multi-Villa MICE Retreat Planner & Live EMVCo MBBank VietQR**.
- **Security Hardening**: Strict `Content-Security-Policy` + `Referrer-Policy`, zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`, zero UI emojis, zero custom mouse cursors.

### 2. Clean Architecture `.NET 10` Hospitality PMS Backend (`backend/`)
- **`backend/src/Aurelia.Domain/`**:
  - `DynamicPricingEngine`: Phu Quoc seasonal calendar (Peak Festive `1.28×`, High Dry `1.00×`, Green Tropical `0.90×`), Fri/Sat `+12%`, promo cap validation (`AURELIA15`, `HONEYMOON`, `EARLYBIRD10`), Vietnam 5% Service Charge + 10% compounded VAT, 30% VietQR deposit.
  - `VillaReservationConflictGuard`: Thread-safe half-open interval overlap guard (`startA < endB && startB < endA`) permitting back-to-back check-out/check-in (`[Jan 1..3]` + `[Jan 3..5]`), rejecting overlapping stays with **`409 Conflict`**, and enforcing SHA-256 fingerprinted **`Idempotency-Key`** safe replay (`200 OK` + `Idempotency-Replayed: true`).
  - `RevParYieldAnalyzer`: Server-side parity for 30-day Direct-vs-OTA 18% RevPAR forecasting.
- **`backend/src/Aurelia.Api/`**:
  - `GET /health`
  - `GET /api/v1/villas`
  - `POST /api/v1/pricing/quote`
  - `POST /api/v1/reservations` (requires `Idempotency-Key` header)
  - `GET /api/v1/reservations/{bookingCode}`
  - `POST /api/v1/yield/revpar-forecast`

### 3. Architecture Decision Records & OpenAPI 3.1 Contract
- [OpenAPI 3.1 Specification (`docs/openapi.yaml`)](docs/openapi.yaml)
- [ADR-001: Interval-Overlap Villa Reservation Conflict Guard & Idempotency-Key Replay](docs/ADR-001-Interval-Overlap-Villa-Reservation-Lock.md)
- [ADR-002: Direct-Booking Dynamic RevPAR Yield Engine & Cross-Stack Parity](docs/ADR-002-Direct-Booking-RevPAR-Yield-Engine.md)

---

## Quick Start

### Option A: Full-Stack Docker Compose (`web` + `.NET 10 api` + `postgres:16` + `redis:7`)

```bash
docker compose up --build -d
```

- **Frontend SPA + API Gateway**: `http://localhost:8080`
- **Direct `.NET 10` PMS API**: `http://localhost:8081/health`

### Option B: Run Locally Without Docker

#### Frontend (Node.js 22+)
```bash
npm ci
npm test          # 70 Vitest unit tests
npm run build     # Production code-split build
npm run preview   # Local preview at http://localhost:4332
```

#### Backend (`.NET 10 SDK`)
```bash
dotnet test backend/Aurelia.sln --verbosity normal   # 25 xUnit + WebApplicationFactory tests
dotnet run --project backend/src/Aurelia.Api/Aurelia.Api.csproj
```

### Sample API Verification (`curl`)

```bash
# 1. Health check
curl -s http://localhost:8081/health

# 2. Calculate dynamic RevPAR Direct-vs-OTA 18% forecast
curl -s -X POST http://localhost:8081/api/v1/yield/revpar-forecast \
  -H "Content-Type: application/json" \
  -d '{"villaId":"all","horizonDays":30,"peakWeekendSurgePercent":22,"directBookingDiscountPercent":8,"minStayNights":2}'

# 3. Create idempotent, overlap-guarded villa reservation
curl -i -X POST http://localhost:8081/api/v1/reservations \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: aur-stay-2027-01-10-001" \
  -d '{"villaId":"imperial-headland","villaUnitCode":"V-06-U1","checkIn":"2027-01-10","checkOut":"2027-01-13","adults":4,"children":0,"guestName":"Truong Van Tinh","guestEmail":"tinhkun102@gmail.com","promoCode":"AURELIA15"}'
```

---

## Verification & Benchmark Matrix

| Verification Gate | Result | Scope & Metrics |
|---|---|---|
| **Gate 1 — Frontend Vitest** | **70 / 70 PASS** | `booking` (26), `yieldRevenueEngine` (22), `availabilityEngine` (9), `retreatPlannerEngine` (7), `itineraryEngine` (6) |
| **Gate 2 — Vite Production Split** | **0 errors** | Lazy chunks: `ConciergeVaultDrawer` (7.94 kB), `ReservationCheckoutModal` (9.41 kB), `YieldRevenueStudio` (17.10 kB), `MiceWeddingPlanner` (17.99 kB); vendor/engine chunks: `qrcode` (25.39 kB), `engines` (57.22 kB), `react` (223.19 kB) |
| **Gate 3 — `.NET 10` xUnit** | **25 / 25 PASS** | `TreatWarningsAsErrors=true`, `WebApplicationFactory<Program>`, back-to-back check-out/check-in, 5 overlap topologies, **10-way concurrent race (`1× 201` + `9× 409`)**, 10-way idempotent retry storm, seasonal & RevPAR math |
| **Gate 4 — Playwright E2E** | **100% PASS** | Desktop `1440×900` & Mobile `390×844`: `0` console errors, `0` page errors, `0` failed requests, `0px` horizontal overflow, live RevPAR sliders + Itinerary quote sync + Vault Drawer verified |

---

## Author

**Truong Van Tinh** — Principal Solution Architect & Full-Stack `.NET` / TypeScript Engineer
- GitHub: [github.com/tvt987](https://github.com/tvt987)
- Contact: `tinhkun102@gmail.com`
