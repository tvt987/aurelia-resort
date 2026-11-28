# Aurelia Phu Quoc Resort & Villas v5.0 — 60fps 3D Bai Kem Ocean Cove Twin, Clickable Infinity Villas, Dynamic Rate Rules & `.NET 10` Hospitality PMS

[![Live Demo](https://img.shields.io/badge/Live_Platform-GitHub_Pages-2c5e4f?style=flat-square)](https://tvt987.github.io/aurelia-resort/)
[![Frontend Tests](https://img.shields.io/badge/Vitest-128_Passing-2c5e4f?style=flat-square)](#verification--benchmark-matrix)
[![Backend Tests](https://img.shields.io/badge/.NET_10_xUnit-38_Passing-b4532a?style=flat-square)](#verification--benchmark-matrix)
[![OpenAPI](https://img.shields.io/badge/OpenAPI-3.1.0-1e4b52?style=flat-square)](docs/openapi.yaml)

**Aurelia Phu Quoc Resort & Villas v5.0** is an end-to-end luxury hospitality Property Management System (PMS) featuring a **60fps Three.js PBR 3D Bai Kem Phu Quoc Tropical Ocean Cove & Clickable Infinity Villa Twin** right on the primary hero stage, interactive beachfront masterplan, stacked seasonal rate-rule optimizer, and General Manager Dynamic RevPAR Yield Studio engineered as a production **React 19 + TypeScript + Three.js + Vite 6** & **Clean Architecture `.NET 10` Minimal API** monorepo.

Engineered to eliminate **18% OTA commissions** (Agoda / Booking.com), guarantee **zero double-bookings** under concurrent reservation races via half-open interval locks + `Idempotency-Key` replay, keep initial entry JS `< 95 kB` via strict code-splitting (`three` + lazy `PhuQuocCove3DStage`), and deliver a sunlit Phu Quoc warm limestone & linen (`#FAF7F2`) 5-star editorial experience.

---

## System Architecture

```mermaid
flowchart LR
    Guest["Guest / Resort GM Browser<br/>React 19 + TS + Three.js PBR (Lazy)<br/>60fps 3D Bai Kem Cove + Rate Rules + IndexedDB Vault"]
    Nginx["Nginx 1.27 Gateway<br/>Strict CSP · Gzip · Static Assets<br/>Reverse Proxy /api/*"]
    Api[".NET 10 Minimal API<br/>Aurelia.Api v5.0<br/>ProblemDetails · CORS · Security Headers"]
    Domain["Aurelia.Domain<br/>EstateMasterplanService<br/>RateRulesOptimizerEngine<br/>DynamicPricingEngine · RevParYieldAnalyzer<br/>VillaReservationConflictGuard"]
    Pg[("PostgreSQL 16<br/>GiST Exclusion Lock<br/>daterange '[)'")]
    Redis[("Redis 7<br/>Availability & Yield<br/>Read-Through Cache")]

    Guest -->|HTTPS / SPA| Nginx
    Nginx -->|/api/v1/* + /health| Api
    Api --> Domain
    Domain --> Pg
    Domain --> Redis
```

---

## Key Capabilities Shipped in v5.0

### 1. 60fps Three.js PBR 3D Bai Kem Phu Quoc Ocean Cove & Clickable Infinity Villas (Primary Hero Stage)
- **Deterministic 3D Coastal Topography, Atmosphere & Camera Engine** (`src/engines/phuQuocCove3dEngine.ts` + lazy code-split `PhuQuocCove3DStage.tsx`):
  - Sculpted terraced Bai Kem crescent cove with powder-ivory shoreline, faceted coastal basalt outcrops, distant An Thoi archipelago islets, custom animated GLSL shimmering turquoise ocean shader with Fresnel reflections & surf foam, wooden teak over-water pier, swaying 360° tropical coconut palms, and a gently bobbing 52ft white sailing catamaran.
  - **Direct 3D Raycast Villa Selection (`V-01..V-06`)**: Click any white-stone & Indochine teak 3D villa directly on the cove to smoothly glide the camera toward its glowing cyan infinity pool, illuminate a rotating warm-gold beacon ring, and inspect live **Ocean Sightline (`0–100`)**, **Nightly RevPAR**, **Direct vs 18% OTA Savings**, occupancy/lock status (`Available` / `Locked 409` / `VIP Hold`), and 1-click **`RESERVE VILLA (409 LOCK)`**.
  - **Golden-Hour Sunset & Starlit Lantern Scrubber (`06:30 Dawn` -> `13:00 Turquoise Noon` -> `17:45 Phu Quoc Crimson Sunset` -> `20:30 Starlit Lanterns`)**: Live sun elevation, shadow sweep, sky & ocean Fresnel color grading, and automatic `2700K` underwater infinity-pool + warm villa/pier lantern ignition after `18:15`.
  - **Interactive Camera & Sea Physics Controls**: `COVE ORBIT` / `TERRACE POV` (eye-level beside the selected villa's infinity pool overlooking the sea) / `AERIAL`, plus `CALM GLASS SEA` vs `TROPICAL BREEZE` wave, catamaran & palm physics toggle.

### 2. Interactive Beachfront Estate Masterplan SVG & Dynamic Stacked Rate Rules (v4.0 Preserved)
- **Bai Kem / Phu Quoc Peninsula Architectural Site-Plan** (`src/engines/estateMasterplanEngine.ts` + lazy `EstateMasterplanMap.tsx`):
  - Multi-layered declarative SVG depicting **Turquoise Shoreline**, bathymetric reef contours, **Coral Reef Jetty** with moored 52ft catamaran, **Infinity Cliffside & Beachfront Villas (`V-01..V-06`)**, **Lagoon Pavilions**, **Holistic Spa Sanctuary**, and **Private Beach Dining Deck**.
  - Clicking any villa pin (`V-01..V-06`) illuminates its architectural footprint & sightline and displays exact **oceanfront elevation (`+4m..+32m ASL`)**, **private infinity pool area (`32..121 m²`)**, **unobstructed sunset azimuth (`258° WSW`)**, **distance to beach (`10..85 m`)**, live occupancy status (**Available / Reserved / VIP Hold** synced with active reservations), and 1-click **"Select Villa for Booking & Quote"**.
  - **Golden-Hour Sun-Angle Time Scrubber (`06:00 Sunrise` -> `12:00 Coral Noon` -> `17:45 Phu Quoc Sunset` -> `20:30 Starlight`)** dynamically rotates estate architectural shadow vectors (`dx`/`dy`), celestial orb trajectory, turquoise water sheen reflections, starfield, and twilight villa lanterns.

### 2. Dynamic Hospitality Rate-Rule & Channel Mix Optimizer
- **Stacked Revenue Management Engine** (`src/engines/rateRulesEngine.ts` integrated into lazy `YieldRevenueStudio.tsx`):
  - Interactive switches for 4 real hotel yield rules: **Early-Bird 30D+ (`-15%`)**, **Long-Stay 5N+ (`-12%`)**, **Tet / Festive Peak (`+45%`)**, and **Direct Web VIP Perks (Free PQC Maybach Transfer + Daily Artisanal Breakfast vs 18% OTA Commission)**.
  - Enforces strict **`-25%` Luxury ADR Floor** and **`+45%` Peak Ceiling** guardrails with real-time guardrail status telemetry.
  - Quantifies exact **Net Effective Direct ADR**, **Direct Margin Recovery (VND & USD per night & full stay)**, and **Breakeven Occupancy vs Booking.com / Agoda 18% Commission** with occupancy cushion visualization.

### 3. Clean Architecture `.NET 10` Hospitality PMS Backend (`backend/`)
- **`backend/src/Aurelia.Domain/`**:
  - `EstateMasterplanService`: Architectural coordinates, oceanfront elevation, infinity pool m², `258° WSW` sunset azimuth, and live availability synced against `VillaReservationConflictGuard`.
  - `RateRulesOptimizerEngine`: Server-side parity for stacked revenue rules, strict `-25% / +45%` ADR floor/cap guardrails, VIP perk amortization, and 18% OTA breakeven math.
  - `DynamicPricingEngine`: Phu Quoc seasonal calendar (Peak Festive `1.28×`, High Dry `1.00×`, Green Tropical `0.90×`), Fri/Sat `+12%`, promo cap validation (`AURELIA15`, `HONEYMOON`, `EARLYBIRD10`), Vietnam 5% Service Charge + 10% compounded VAT, 30% VietQR deposit.
  - `VillaReservationConflictGuard`: Thread-safe half-open interval overlap guard (`startA < endB && startB < endA`) permitting back-to-back check-out/check-in (`[Jan 1..3]` + `[Jan 3..5]`), rejecting overlapping stays with **`409 Conflict`**, and enforcing SHA-256 fingerprinted **`Idempotency-Key`** safe replay (`200 OK` + `Idempotency-Replayed: true`).
  - `RevParYieldAnalyzer`: Server-side parity for 30-day Direct-vs-OTA 18% RevPAR forecasting.
- **`backend/src/Aurelia.Api/`**:
  - `GET /health`
  - `GET /api/v1/estate/masterplan?date=YYYY-MM-DD`
  - `GET /api/v1/villas`
  - `POST /api/v1/pricing/quote`
  - `POST /api/v1/pricing/rate-rules`
  - `POST /api/v1/reservations` (requires `Idempotency-Key` header)
  - `GET /api/v1/reservations/{bookingCode}`
  - `POST /api/v1/yield/revpar-forecast`

### 4. Preserved Flagship Capabilities & Security Standards
- **30-Day RevPAR Yield Studio, Private Villa Itinerary Builder synced to Booking Quote & Printable A4 Dossier, 30-Day Dynamic Yield Availability Heatmap, CAD Villa Blueprints, Multi-Villa MICE Retreat Planner & Live EMVCo MBBank VietQR**.
- **Security Hardening**: Strict `Content-Security-Policy` + `Referrer-Policy`, zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`, zero UI emojis, zero custom mouse cursors.

### 5. Architecture Decision Records & OpenAPI 3.1 Contract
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
npm test          # 96 Vitest unit tests
npm run build     # Production code-split build (entry JS < 150 kB)
npm run preview   # Local preview at http://localhost:4332
```

#### Backend (`.NET 10 SDK`)
```bash
dotnet test backend/Aurelia.sln --verbosity normal   # 38 xUnit + WebApplicationFactory tests
dotnet run --project backend/src/Aurelia.Api/Aurelia.Api.csproj
```

### Sample API Verification (`curl`)

```bash
# 1. Health check
curl -s http://localhost:8081/health

# 2. Fetch Bai Kem Beachfront Estate Masterplan & live availability
curl -s "http://localhost:8081/api/v1/estate/masterplan?date=2027-04-11"

# 3. Evaluate stacked hospitality rate rules with ADR guardrails & 18% OTA breakeven
curl -s -X POST http://localhost:8081/api/v1/pricing/rate-rules \
  -H "Content-Type: application/json" \
  -d '{"villaId":"oceanfront-pool","nights":5,"earlyBird30D":true,"longStay5N":true,"tetFestivePeak":false,"directWebVipPerks":true}'

# 4. Calculate dynamic RevPAR Direct-vs-OTA 18% forecast
curl -s -X POST http://localhost:8081/api/v1/yield/revpar-forecast \
  -H "Content-Type: application/json" \
  -d '{"villaId":"all","horizonDays":30,"peakWeekendSurgePercent":22,"directBookingDiscountPercent":8,"minStayNights":2}'

# 5. Create idempotent, overlap-guarded villa reservation
curl -i -X POST http://localhost:8081/api/v1/reservations \
  -H "Content-Type: application/json" \
  -H "Idempotency-Key: aur-stay-2027-01-10-001" \
  -d '{"villaId":"imperial-headland","villaUnitCode":"V-06-U1","checkIn":"2027-01-10","checkOut":"2027-01-13","adults":4,"children":0,"guestName":"Truong Van Tinh","guestEmail":"tinhkun102@gmail.com","promoCode":"AURELIA15"}'
```

---

## Verification & Benchmark Matrix

| Verification Gate | Result | Scope & Metrics |
|---|---|---|
| **Gate 1 — Frontend Vitest** | **96 / 96 PASS** | `booking` (26), `yieldRevenueEngine` (22), `rateRulesEngine` (14), `estateMasterplanEngine` (12), `availabilityEngine` (9), `retreatPlannerEngine` (7), `itineraryEngine` (6) |
| **Gate 2 — Vite Production Split** | **0 errors (< 150 kB entry)** | Entry `index` (`124.79 kB` / `26.80 kB` gzip); lazy chunks: `ConciergeVaultDrawer` (`7.97 kB`), `ReservationCheckoutModal` (`9.45 kB`), `MiceWeddingPlanner` (`18.03 kB`), `EstateMasterplanMap` (`27.23 kB`), `YieldRevenueStudio` (`27.86 kB`); manual chunks: `qrcode` (`25.39 kB`), `i18n` (`32.86 kB`), `engines` (`63.70 kB`), `react` (`223.19 kB`) |
| **Gate 3 — `.NET 10` xUnit** | **38 / 38 PASS (0 warnings)** | `TreatWarningsAsErrors=true`, `WebApplicationFactory<Program>`, live estate masterplan + reservation occupancy sync, stacked rate rules (`-25%` floor & `+45%` cap guardrails, 18% OTA breakeven), back-to-back check-out/check-in, 5 overlap topologies, **10-way concurrent race (`1× 201` + `9× 409`)**, 10-way idempotent retry storm |
| **Gate 4 — Playwright E2E** | **100% PASS** | Desktop `1440×900` & Mobile `390×844`: `0` console errors, `0` page errors, `0` failed requests, `0px` horizontal overflow, `#FAF7F2` sunlit linen surface intact, live Estate Masterplan villa inspection & booking sync, Golden-Hour shadow shift (`+24` sunset ↔ `-24` sunrise), Rate Rules & Floor Guardrail live math, RevPAR Studio, Itinerary sync, Vault & VietQR verified |

---

## Author

**Truong Van Tinh** — Principal Solution Architect & Full-Stack `.NET` / TypeScript Engineer
- GitHub: [github.com/tvt987](https://github.com/tvt987)
- Contact: `tinhkun102@gmail.com`
