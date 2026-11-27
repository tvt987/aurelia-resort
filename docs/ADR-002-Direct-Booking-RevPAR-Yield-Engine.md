# ADR-002: Direct-Booking Dynamic RevPAR Yield Engine & Cross-Stack Parity

- **Status**: Accepted & Implemented (v3.0)
- **Author**: Truong Van Tinh — Principal Solution Architect
- **Date**: 2026-11-28
- **Components**: `src/engines/yieldRevenueEngine.ts`, `src/components/YieldRevenueStudio.tsx`, `backend/src/Aurelia.Domain/Services/RevParYieldAnalyzer.cs`

---

## 1. Context & Commercial Imperative

Five-star coastal resorts in Phu Quoc routinely surrender **18% to 22% of gross room revenue** to Online Travel Agencies (Agoda, Booking.com, Expedia). On a 28-villa flagship estate averaging ~27M VND/night ADR, an 18% OTA commission bleeds **over 3.0 billion VND (~$120,000+ USD) per month** in avoidable distribution margin.

However, General Managers and Directors of Revenue Management cannot blindly offer heavy direct discounts or extreme weekend surcharges without understanding **Net RevPAR** (Revenue Per Available Room net of channel acquisition costs) and **price elasticity**:
- Raising **Peak Weekend Surge** (`+0%` to `+45%`) lifts ADR on Friday/Saturday and festive nights, but excessive surges compress occupancy.
- Offering a **Direct Booking Discount** (`0%` to `15%`) reduces headline gross ADR slightly, yet eliminates the 18% OTA commission (replacing it with a 1.2% VietQR/card settlement cost) while lifting direct channel conversion share.
- Enforcing a **Minimum Length of Stay (Min-Stay 1–5 nights)** prevents fragmented single-night weekend orphan gaps and reduces housekeeping turnover costs, at the trade-off of slightly lower midweek occupancy.

---

## 2. Decision

We designed a deterministic, cross-stack **30-Day Dynamic RevPAR & Direct-vs-OTA Yield Engine** implemented with identical mathematical formulas across **TypeScript (`src/engines/yieldRevenueEngine.ts`)** for zero-latency client simulation and **`.NET 10` (`RevParYieldAnalyzer.cs` -> `POST /api/v1/yield/revpar-forecast`)** for authoritative server-side PMS reporting.

### 2.1 Economic Model Equations

For each day $t \in \{1 \dots H\}$ across the selected villa scope (single villa tier or full 28-villa weighted portfolio):

1. **Seasonal & Surge-Adjusted Gross ADR**:
   $$\text{GrossADR}_t = \text{Round}_{10\text{k}}\!\left(\bar{R}_{\text{season},t} \cdot \left(1 + \frac{s}{100} \cdot w_t\right) \cdot \left(1 + 0.016 \cdot (L_{\min} - 1)\right)\right)$$
   where $s \in [0, 45]$ is Peak Weekend Surge %, $w_t = 1.0$ on Fri/Sat & Peak Festive nights ($0.2$ on Thu/Sun spillover, $0$ midweek), and $L_{\min} \in [1, 5]$ is Min-Stay Length.

2. **Elastic Occupancy Curve**:
   $$\text{Occ}_{\text{OTA},t} = \text{Clamp}_{[28, 97]}\!\left(\text{Occ}_{\text{base},t} - 0.26 \cdot s \cdot w_t - \alpha_t (L_{\min} - 1)\right)$$
   $$\text{Occ}_{\text{Direct},t} = \text{Clamp}_{[30, 98]}\!\left(\text{Occ}_{\text{OTA},t} + 0.35 \cdot d\right)$$
   where $d \in [0, 15]$ is Direct Booking Discount %, and $\alpha_t = 1.1$ on peak/weekends or $2.4$ midweek.

3. **Channel-Adjusted Net RevPAR & Profit Recovery**:
   $$\text{OTA\_NetRevPAR}_t = \text{GrossADR}_t \cdot (1 - 0.18) \cdot \frac{\text{Occ}_{\text{OTA},t}}{100}$$
   $$\text{Direct\_NetRevPAR}_t = \text{GrossADR}_t \cdot \left(1 - \frac{d}{100}\right) \cdot (1 - 0.012) \cdot \frac{\text{Occ}_{\text{Direct},t}}{100}$$
   $$\text{MonthlyProfitRecovery} = \sum_{t=1}^{30} \left(\text{Direct\_NetRevPAR}_t - \text{OTA\_NetRevPAR}_t\right) \cdot N_{\text{units}}$$

Even at the maximum 15% direct guest privilege discount, Direct retains $(1 - 0.15) \times (1 - 0.012) = 83.98\%$ of Gross ADR versus OTA's $82.00\%$, plus higher direct conversion occupancy — guaranteeing positive Net RevPAR lift across the entire GM operating envelope.

### 2.2 Frontend Code-Splitting & Visual Architecture

- `YieldRevenueStudio.tsx` is lazy-loaded via `React.lazy(() => import('./components/YieldRevenueStudio'))` and isolated from the critical hero bundle (`17.10 kB` raw / `4.06 kB` gzip).
- Visualization uses pure, CSP-compliant declarative SVG (zero third-party heavy charting bundles, zero `dangerouslySetInnerHTML`) styled in Aurelia's warm limestone `#faf7f2` + deep sea teal (`#2c5e4f`) + terracotta (`#b4532a`) design language.

---

## 3. Consequences

- **Positive**: Resort owners and hospitality SaaS clients immediately see concrete monthly & annualized VND/USD ROI from shifting OTA demand to Aurelia Direct.
- **Positive**: Zero runtime latency while dragging GM sliders, backed by an authoritative `.NET 10` REST API endpoint verified by xUnit tests.
- **Trade-off**: Both `yieldRevenueEngine.ts` and `RevParYieldAnalyzer.cs` must evolve together whenever hospitality elasticity parameters are recalibrated from historical PMS actuals. Both are pinned by parallel Vitest and xUnit regression suites.
