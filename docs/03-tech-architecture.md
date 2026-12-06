# 03. Công Nghệ Bên Trong / Tech Stack & Architecture — Aurelia Phu Quoc v6.0

> **Kiến trúc Monorepo Full-Stack (React 19 + TypeScript 5.7 + Three.js 0.187 WebGL2 + Clean Architecture `.NET 10` Minimal API + PostgreSQL 16 + Redis 7 + Nginx 1.27)**

---

## 1. Bảng Công Nghệ & Phiên Bản Thực Tế (Exact Tech Stack Matrix)

| Tầng (Layer) | Công Nghệ & Phiên Bản (Verified from Repo) | Vai Trò Cốt Lõi (Core Responsibility) |
|---|---|---|
| **UI Framework** | `react` `^19.0.0`, `react-dom` `^19.0.0` | Kiến trúc component hướng sự kiện, `React.lazy` + `Suspense` giữ Hero 3D Canvas persistent không bị unmount |
| **Language & Strictness** | `typescript` `~5.7.2` (`target: ES2022`, `strict: true`, `noUnusedLocals`, `noUnusedParameters`) | Khóa kiểu toàn bộ contract giữa 18 biệt thự, CAD, vi khí hậu, thuế/tỷ giá và biên nhận `SuiteHoldApiResponse` |
| **3D / WebGL2 Engine** | `three` `^0.187.0`, `@types/three` `^0.187.0` | Đồ họa 3D Bãi Kem PBR, 5 Custom GLSL Shaders, PMREM IBL ngày-đêm, Raycaster & InstancedMesh Living World |
| **Build & Styling** | `vite` `^6.2.0`, `@vitejs/plugin-react` `^4.3.4`, `tailwindcss` `^4.0.9`, `@tailwindcss/vite` `^4.0.9` | Manual Rollup code-splitting (`three`, `react`, `qrcode`, `graphics-aaa`, `workbench-deep`, `domain`) & CSS Tokens sáng/tối |
| **Payment & Export** | `qrcode` `^1.5.4` + pure SVG `QrMatrixSvg.tsx` | Sinh mã VietQR EMVCo thanh toán cọc 30%, xuất tệp lịch `.ics`, JSON, Markdown và phiếu in A4 Folio |
| **Backend API & Domain** | `.NET 10.0` (`net10.0`, `TreatWarningsAsErrors=true`, `Nullable=enable`), ASP.NET Core Minimal API | `Aurelia.Api` + `Aurelia.Domain`: khóa giữ chỗ 72h, chống trùng lịch bằng `System.Threading.Lock`, RevPAR & Rate Rules |
| **Data & Gateway** | `postgres:16-alpine` (GiST `daterange '[)'`), `redis:7-alpine` (`256mb`, `allkeys-lru`), `nginx:1.27` | Reverse proxy `/api/*` & `/health`, Strict CSP headers, immutable cache `/assets/` 1 năm, Gzip nén tĩnh |
| **Testing & CI/CD** | `vitest` `^3.0.7` (154+ unit tests), `.NET 10 xUnit` + `WebApplicationFactory` (38 tests), GitHub Actions | Kiểm định đồng nhất chéo ngôn ngữ bằng `tests/golden_vectors.json` + CI triển khai GitHub Pages |

---

## 2. Sơ Đồ Kiến Trúc Tổng Thể (Modular System Architecture)

```text
+-----------------------------------------------------------------------------------+
|  GUEST / RESORT GM BROWSER (React 19 + TS 5.7 + Vite 6 + Tailwind 4)              |
|  - Persistent Hero 3D Stage (PhuQuocCove3DStage -> StudioStageRuntime WebGL2)     |
|    * aureliaResort3dBuilder.ts (18 Villas, Terrain, Ocean GLSL, Cutaway Poche)    |
|    * livingResortActors.ts + resortActivityDirector.ts (4 Phases, 0 PointLights)  |
|  - 6 Lazy-Loaded Workbench Studios (Inventory, CAD, Microclimate, Tariff, RevPAR) |
|  - Zero-Error Dual-Mode API Client (DETERMINISTIC TWIN default / LIVE .NET 10)    |
+------------------------------------+----------------------------------------------+
                                     | HTTPS / Same-Origin Proxy (/api/v1/*, /health)
                                     v
+-----------------------------------------------------------------------------------+
|  NGINX 1.27 GATEWAY (nginx.conf)                                                  |
|  - Strict OWASP CSP, X-Frame-Options: DENY, nosniff, Permissions-Policy, Gzip     |
|  - Immutable 1y Cache on hashed Vite /assets/* + SPA Fallback                     |
+------------------------------------+----------------------------------------------+
                                     | HTTP/1.1 -> api:8080
                                     v
+-----------------------------------------------------------------------------------+
|  CLEAN ARCHITECTURE .NET 10 MINIMAL API (backend/src/Aurelia.Api/Program.cs)      |
|  Endpoints: /health, /api/v1/villas, /api/v1/villas/inventory-18,                 |
|             /api/v1/estate/masterplan, /api/v1/microclimate/{villaCode},          |
|             /api/v1/pricing/quote, /api/v1/pricing/rate-rules,                    |
|             /api/v1/yield/revpar-forecast, /api/v1/reservations, /api/v1/holds    |
+------------------------------------+----------------------------------------------+
                                     | Singleton Domain Services
                                     v
+-----------------------------------------------------------------------------------+
|  AURELIA.DOMAIN (backend/src/Aurelia.Domain/Services/)                            |
|  - VillaReservationConflictGuard & SuiteHold72hLocker (System.Threading.Lock)     |
|  - CoastalSpatialEngine (18 Villas, Solar 10.04N, Microclimate, 4-Currency FX)    |
|  - DynamicPricingEngine · RateRulesOptimizerEngine · RevParYieldAnalyzer          |
+---------------------+-------------------------------------------+-----------------+
                      |                                           |
                      v                                           v
         +--------------------------+                +--------------------------+
         | PostgreSQL 16 (GiST Lock)|                | Redis 7 (256MB LRU Cache)|
         | daterange '[)' exclusion |                | Availability & Yield     |
         +--------------------------+                +--------------------------+
```

---

## 3. Phân Tách Module & Chiến Lược Code-Splitting (`vite.config.ts`)

Để đảm bảo thời gian tải trang ban đầu nhanh và không bao giờ unmount ngữ cảnh WebGL2 khi mở modal/drawer:

- **Manual Rollup Chunks (`vite.config.ts`)**:
  - `react`: `react` + `react-dom`
  - `three`: lõi `three`
  - `qrcode`: thư viện tạo mã thanh toán VietQR
  - `graphics-aaa`: `src/graphics/*`, `aureliaResort3dBuilder.ts`, `PhuQuocCove3DStage.tsx`
  - `workbench-deep`: toàn bộ 10 component studio & drawer chuyên sâu (`VillaInventoryMatrix`, `VillaFloorplanStudio`, `TerraceMicroclimateLab`, `TariffItineraryStudio`, `VillaComparisonDrawer`, `SuiteHoldModal`, `YieldRevenueStudio`, `ConciergeVaultDrawer`, `ReservationCheckoutModal`, `PrintFolioSheet`)
  - `domain`: `src/engines/*`, `src/data/*`, `src/i18n/*`
  - **Lazy Docs Chunk**: `ProjectDocsDrawer.tsx` cùng 4 tệp `docs/*.md?raw` được tải động qua `React.lazy`, giữ **0 byte** tác động lên bundle khởi tạo.
- **Persistent WebGL Lifecycle**: `<HeroSection />` luôn được giữ sống trong cây DOM; mọi drawer/modal (`VillaComparisonDrawer`, `SuiteHoldModal`, `ConciergeVaultDrawer`, `ProjectDocsDrawer`) chỉ render phủ lớp trên và phát sự kiện `tvt:pause-bg-webgl` để tạm ngưng render GPU nền.

---

## 4. Kiến Trúc Đồ Họa 3D AAA, Shader GLSL & Quy Chuẩn `0 PointLights`

### 5 Custom GLSL Shaders (`src/graphics/glslShaderLibrary.ts`)
1. **`WaterFresnelGLSL`**: Kết hợp 4-octave Gerstner wave height + 3-octave FBM micro-ripple, ánh lấp lánh mặt trời/trăng GGX, 12 vùng phản xạ kiến trúc giải tích (`uReflectors[12]`), bọt sóng bờ biển (`uShorelineZ`, `uCoveCurvature`) và sóng rẽ nước Kelvin đồng bộ trực tiếp với vị trí siêu du thuyền `uBoatPos[3]`.
2. **`AtmosphericSky`**: Bầu trời nhật động biến thiên mượt theo góc cao độ mặt trời (`dawn`, `noon`, `golden`, `night`) và tầng sao ban đêm.
3. **`CausticWater`**: Hiệu ứng tụ quang ánh sáng dưới đáy các hồ bơi vô cực nước mặn của 18 biệt thự.
4. **`InteriorParallax`**: Chiều sâu phòng nội thất qua cửa kính biệt thự mà không cần dựng thêm hàng nghìn đa giác ẩn.
5. **`SectionCutaway`**: Shader mặt cắt kiến trúc solid-poche làm lộ toàn bộ bố cục phòng nội thất khi nhấc mái biệt thự đang chọn.

### Procedural PBR Foundry & Diurnal PMREM IBL
- **`src/graphics/proceduralPbrFoundry.ts`**: Tạo trực tiếp `THREE.DataTexture` ngay tại runtime (không cần tải tệp ảnh nặng từ mạng ngoài, 100% tuân thủ CSP): `ArchitecturalConcrete`, `ArchitecturalWood`, `BrushedMetal`, `ItalianTravertine`, `TerrainHeightSplat`. Mọi texture/geometry/material đều đăng ký vào **`DisposableRegistry`** để giải phóng sạch 100% VRAM khi unmount.
- **`SkyDiurnalPMREM` (`src/graphics/proceduralPmrem.ts`)**: Tổng hợp bản đồ môi trường IBL nhật động kết hợp `THREE.ACESFilmicToneMapping` (`exposure: 1.08`, `SRGBColorSpace`).

### Kỷ Luật `0 PointLights` Trên Toàn Cảnh
- Toàn bộ sân khấu chỉ sử dụng nguồn sáng định hướng hiệu suất cao (`sunLight`, `seaBounceLight`, `moonLight`, `hemiLight`) và **tuyệt đối 0 `THREE.PointLight`** (loại bỏ hoàn toàn chi phí fragment shader đa nguồn sáng cho từng đèn lồng hay đèn biệt thự).
- Ánh sáng ấm `2700K` trong khoang siêu du thuyền, biệt thự ban đêm và **36 đèn hoa đăng** được thể hiện bằng vật liệu `emissive` kết hợp 2 mặt phẳng chéo additive glow (`createRadialGlowTexture` + `THREE.AdditiveBlending`) gom gọn vào **3 `InstancedMesh` draw calls**.

---

## 5. Chiến Lược 60 FPS GPU Thực & Chống Lag SwiftShader (`StudioStageRuntime`)

`src/graphics/studioStageRuntime.ts` là lớp điều hành vòng đời WebGL2 chống giật lag đa tầng:

| Cơ Chế Bảo Vệ Hiệu Năng | Chế Độ `high-gpu` (GPU Rời / iGPU) | Chế Độ `balanced-swiftshader` (Software / Headless) |
|---|---|---|
| **Phát hiện phần cứng** | `probeSoftwareWebGLRenderer()` + `WEBGL_debug_renderer_info` | Tự nhận diện `swiftshader`, `llvmpipe`, `softpipe`, `mesa offscreen`, `swrast` |
| **Nhịp khung hình & DPR** | Uncapped 60 FPS `rAF`; DPR trần `1.5` (iGPU `1.25`) | Nghỉ hậu render qua `setTimeout` (`minFrameIntervalMs: 170ms`); `maxDpr: 0.58`; tắt antialias |
| **Bóng đổ & Hậu kỳ** | `PCFShadowMap` `2048px`; Half-Res (`0.5x`) `UnrealBloomPass` chỉ bật trên GPU rời (tắt trên iGPU) | Shadow map `512px`, `shadowMap.autoUpdate = false` (chỉ bake lại khi đổi giờ/mùa/cutaway qua `invalidateShadows()`), tắt Bloom |
| **Backpressure WebGL2** | `fenceSync(SYNC_GPU_COMMANDS_COMPLETE)` + `clientWaitSync` (`fenceCapMs: 180ms`) | `clientWaitSync` với `fenceCapMs: 2400ms` chống nghẽn hàng đợi lệnh GPU |
| **Van hạ tải thích ứng** | Nếu `frameMsEma > 24ms` liên tiếp 6 khung -> tự hạ `hwDprScale` (`1.0 -> 0.85 -> 0.72`) và hủy Bloom | Trì hoãn render trong nhịp cuộn trang (`scrollingUntilMs = now + 260ms`) |
| **Tạm dừng 0% GPU** | Tự dừng khi ẩn tab (`visibilitychange`), cuộn khỏi viewport (`IntersectionObserver 0.05`) hoặc nhận sự kiện `tvt:pause-bg-webgl` | Áp dụng đồng bộ + Zero-allocation `StageScratchPool` & clamped `dt <= 0.05s` |

---

## 6. Đồng Bộ Concurrency 409, Golden Vectors & Bảo Mật OWASP Strict CSP

### Chống Đặt Trùng Lịch & Đồng Nhất Chéo Ngôn Ngữ
- **Toán tử giao khoảng nửa mở**: `startA < endB && startB < endA` cho phép khách sau check-in đúng ngày khách trước check-out (`[Jan 1..3)` + `[Jan 3..5)`), nhưng chặn 100% mọi ca chồng lấn với `HTTP 409 Conflict`.
- **Khóa đồng thời `.NET 10`**: `VillaReservationConflictGuard.cs` và `SuiteHold72hLocker` dùng `System.Threading.Lock` mới của `.NET 10` kết hợp ánh xạ `Idempotency-Key` băm SHA-256 -> đảm bảo retry mạng trả `200 OK` (`Idempotency-Replayed: true`), còn đổi payload cùng key trả `409 Conflict`.
- **Cross-Language Golden Vectors (`tests/golden_vectors.json`)**: Cùng một bộ vector chân lý được chạy kiểm định trong cả `src/engines/__tests__/goldenVectors.test.ts` (Vitest) lẫn `GoldenVectorsParityTests.cs` (`.NET 10` xUnit) cho 18 biệt thự, bảo toàn diện tích CAD `< 0.05 m²`, tỷ giá 4 tiền tệ và vật lý mặt trời `10.04° N`.

### Tiêu Chuẩn Bảo Mật OWASP (Zero-XSS & Strict CSP)
- **Strict Content-Security-Policy** thiết lập đồng nhất tại cả `index.html` và `nginx.conf`:
  ```text
  default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
  font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:;
  connect-src 'self' data: blob:; object-src 'none'; base-uri 'self';
  ```
- **HTTP Defense-in-Depth Headers (`nginx.conf` + `Program.cs`)**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: geolocation=(), microphone=(), camera=()`.
- **Zero Unsafe DOM Injection**: Toàn bộ ứng dụng — bao gồm cả trình đọc Markdown `ProjectDocsDrawer.tsx` — render hoàn toàn bằng cây **React JSX thuần**, tuyệt đối không dùng hàm chèn HTML thô (`dangerouslySetInnerHTML` / `innerHTML` / `eval`), chỉ cho phép liên kết giao thức `https://`, `http://` hoặc `#`, đồng thời che mờ tên khách (`maskGuestName`) trên biên nhận công khai.
