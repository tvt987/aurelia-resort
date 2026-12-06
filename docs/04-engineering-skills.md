# 04. Kỹ Năng Kỹ Thuật Đã Dùng / Engineering Skills Matrix — Aurelia Phu Quoc v6.0

> **Hồ sơ năng lực Solution Architect & Principal Full-Stack / Graphics Engineer** được chứng minh trực tiếp bằng mã nguồn, thuật toán và cổng kiểm định tự động trong dự án `aurelia-resort`.

---

## 1. Kiến Trúc Hệ Thống & Xử Lý Đồng Thời (Distributed Systems & Concurrency Architecture)

| Kỹ Năng Cốt Lõi (Engineering Skill) | Áp Dụng Thực Tế Trong Dự Án (Codebase Proof) | Tác Động Kỹ Thuật (Verified Impact) |
|---|---|---|
| **Clean Architecture `.NET 10` Minimal API** | Tách biệt hoàn toàn `backend/src/Aurelia.Domain/` (pure domain services & immutable models) khỏi `backend/src/Aurelia.Api/Program.cs` (HTTP routing, ProblemDetails RFC 7807, CORS, security middleware) | Biên dịch với `TreatWarningsAsErrors=true` & `Nullable=enable`, dễ test độc lập qua `WebApplicationFactory<Program>` |
| **Thread-Safe Interval Conflict Guard** | `VillaReservationConflictGuard.cs` & `SuiteHold72hLocker` dùng `System.Threading.Lock` kết hợp bất đẳng thức nửa mở `startA < endB && startB < endA` (tương thích `daterange '[)'` GiST Exclusion trên PostgreSQL 16) | Đạt 100% an toàn trong bài test đua 10 luồng đồng thời: đúng `1x 201 Created` và `9x 409 Conflict` |
| **Idempotency-Key & SHA-256 Fingerprinting** | Gắn khóa `Idempotency-Key` vào biên nhận giữ chỗ 72h và đặt phòng trên cả `.NET 10` API lẫn `src/engines/apiClient.ts` | Chống thu cọc kép khi retry mạng (`200 OK` + `Idempotency-Replayed: true`) và phát hiện gian lận đổi payload (`409 Conflict`) |
| **Dual-Mode Zero-Error API Resilience** | `resolveInitialApiMode()` & `probeSameOriginLiveApi()` mặc định chạy `DETERMINISTIC TWIN` không phát request lỗi trên GitHub Pages, nâng cấp liền mạch sang `LIVE API` khi có Nginx/Docker | Loại bỏ 100% lỗi `404`/`CORS` trên static hosting nhưng vẫn giữ nguyên hợp đồng OpenAPI 3.1 (`docs/openapi.yaml`) |
| **Cross-Language Golden Vector Governance** | Duy trì bộ kiểm định chân lý chung `tests/golden_vectors.json` chạy song song ở Vitest (`goldenVectors.test.ts`) và `.NET 10` xUnit (`GoldenVectorsParityTests.cs`) | Triệt tiêu sai lệch làm tròn tiền tệ, diện tích CAD và thông số vật lý giữa TypeScript và C# |
| **Architecture Decision Records (ADR)** | Chuẩn hóa quyết định kiến trúc thành `docs/ADR-001` (Interval Lock & Idempotency) và `docs/ADR-002` (Direct RevPAR Yield Engine) | Rõ ràng hóa trade-off, giúp đội ngũ kỹ sư tiếp quản nhanh mà không suy đoán |

---

## 2. Đồ Họa 3D Thời Gian Thực, Toán Học & Vật Lý (3D Graphics, Shaders & Computational Geometry)

| Kỹ Năng Cốt Lõi (Engineering Skill) | Áp Dụng Thực Tế Trong Dự Án (Codebase Proof) | Tác Động Kỹ Thuật (Verified Impact) |
|---|---|---|
| **Custom GLSL Shader Authoring** | Viết 5 shader WebGL2 chuyên biệt trong `src/graphics/glslShaderLibrary.ts`: `WaterFresnelGLSL` (4-octave Gerstner + FBM + GGX glitter + 12 analytic reflectors + Kelvin wakes), `AtmosphericSky`, `CausticWater`, `InteriorParallax`, `SectionCutaway` | Đạt chất lượng nước biển ngọc lam Bãi Kem và mặt cắt kiến trúc AAA không cần asset ngoài |
| **Procedural Geometry & Mesh Lofting** | `buildLoftedHull()` và `buildLoftedMeshGeometry()` sinh thân siêu du thuyền 88ft 16 mặt cắt cong kín nước với pháp tuyến hướng ngoài xác định; `mergeGeometriesSimple()` gom mesh giảm draw calls | Hình khối hàng hải & kiến trúc mịn, dung lượng bundle nhẹ, không phụ thuộc file `.glb` nặng hàng chục MB |
| **Articulated 3D Character Kinematics** | `livingResortActors.ts` & `resortActivityDirector.ts` điều phối 7 nhân vật 3D có khớp hông/vai/đầu/chân dùng bộ `SharedHumanGeos`, quỹ đạo đường cong Bezier bậc 2 có tiếp tuyến giải tích cho du thuyền và nội suy waypoint cầu tàu (`samplePierWalkwayPoint`) | Tạo Living World 4 pha sinh động với bước chạy xác định và độ lệch góc mượt qua `dampAngle()` |
| **3D Ray-AABB Slab Intersection** | `evaluateRayAabbSightline()` trong `microclimateEngine.ts` bắn 3 tia song song (tâm + biên trái/phải `±2.5m`) kiểm tra va chạm với `COVE_SIGHTLINE_OBSTACLES` (mũi đá bazan + mái 18 biệt thự) | Xác định chính xác tầm nhìn `CLEAR` / `PARTIAL` / `OBSTRUCTED` và khoảng cách thực tính bằng mét chiếu lên HUD 2D |
| **Spherical Solar Astronomy & Microclimate** | `computePhuQuocSolarState()` mô phỏng cao độ/phương vị mặt trời tại vĩ độ `10.04° N` (mặt trời đỉnh lúc `12.07h`, độ nghiêng 4 mùa `±23.44°`), tính bức xạ mặt đứng (`W/m²`), thủy triều, sóng và độ ồn (`dB`) | Đồng bộ nhất quán góc bóng đổ mặt bằng 2D CAD, ánh sáng 3D PMREM và thông số vi khí hậu hiên biệt thự |
| **Procedural PBR & Diurnal PMREM IBL** | `proceduralPbrFoundry.ts` sinh đồng bộ map albedo/normal/roughness/metalness dạng `DataTexture`; `SkyDiurnalPMREM` cập nhật môi trường phản xạ ACES Filmic theo đồng hồ `05:30–22:00` | Bề mặt đá vôi, gỗ tếch, kim loại phay xước và kính phản chiếu chân thực ở cả 4 mốc ánh sáng |

---

## 3. Kỹ Thuật Hiệu Năng Trình Duyệt & GPU (Browser Performance & GPU Systems Engineering)

- **Dual-Tier GPU / SwiftShader Adaptive Runtime (`StudioStageRuntime.ts`)**: Tự phát hiện GPU rời, iGPU (Intel/AMD/Mali/Adreno) và phần mềm SwiftShader để điều chỉnh DPR, kích thước Shadow Map (`2048px` vs `512px`), tắt/bật Half-Res `UnrealBloomPass` và áp dụng khoảng nghỉ hậu render `170ms` giúp Chromium compositor không bao giờ nghẽn.
- **WebGL2 GPU Command Queue Backpressure**: Sử dụng `gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)` và `gl.clientWaitSync()` không chặn luồng chính để tránh dồn ứ khung hình vào GPU khi máy tải cao.
- **Zero-Allocation Render Loop & Zero-Leak VRAM**: Toàn bộ `Vector3`, `Vector2`, `Matrix4`, `Quaternion`, `Raycaster` được cấp phát đúng một lần trong `StageScratchPool` bên ngoài `requestAnimationFrame`; toàn bộ GPU resources đi qua `DisposableRegistry.disposeAll()` khi teardown.
- **Zero-GPU Modal & Viewport Gating**: Tích hợp `IntersectionObserver`, `visibilitychange`, scroll-burst deferral (`260ms`) và kênh sự kiện `tvt:pause-bg-webgl` đưa mức tiêu thụ GPU về `0%` mỗi khi người dùng mở ngăn kéo so sánh, hộp thoại giữ chỗ 72h hoặc trình đọc Tài Liệu.
- **Aggressive Bundle & Code-Splitting Discipline (`vite.config.ts`)**: Chia rõ 6 nhóm Rollup manual chunks kết hợp `React.lazy` trên toàn bộ 6 studio chuyên sâu và `ProjectDocsDrawer`, giữ khung tải ban đầu gọn nhẹ và không bao giờ khởi tạo lại WebGL context.

---

## 4. Nghiệp Vụ Khách Sạn, UI/UX Song Ngữ & Bảo Mật (Hospitality Domain, UI/UX & Security)

- **Revenue Management & Pricing Engineering**:
  - Định giá đa mùa (`Green 0.90x`, `High 1.00x`, `Peak 1.28x`), phụ thu cuối tuần `+12%`, mã khuyến mãi có điều kiện số đêm tối thiểu & ngày đặt trước (`AURELIA15`, `HONEYMOON`, `EARLYBIRD10`).
  - Thuế/phí gộp chuẩn khách sạn Việt Nam (`5%` Service Charge + `10%` VAT trên tổng sau phí dịch vụ) và tính cọc 30%.
  - Bộ tối ưu 4 quy tắc giá chồng tầng (`rateRulesEngine.ts`) bảo vệ nghiêm ngặt sàn ADR `-25%` (`0.75x`) và trần `+45%` (`1.45x`), so sánh biên lợi nhuận ròng và điểm hòa vốn công suất trực tiếp với 18% hoa hồng OTA.
- **Architectural CAD Integrity & BOM Engine**: Thực thi bất biến bảo toàn diện tích phòng `|sum(rooms.areaSqm) - villa.areaSqm| < 0.05 m²` trên toàn bộ 18 biệt thự, chiếu thước đo 2D trực tiếp lên không gian 3D Cutaway và tính BOM dàn dựng nội thất theo 3 phong cách.
- **Zero-XSS Security Engineering**: Thiết lập OWASP Strict CSP (cấm inline script, cấm object/embed, khóa `base-uri 'self'`), bộ header phòng thủ trên cả Nginx 1.27 và `.NET 10`, tự xây dựng bộ phân tích Markdown sang **React JSX thuần** không dùng `dangerouslySetInnerHTML`, lọc an toàn giao thức URL và che mờ dữ liệu PII khách hàng.
- **Editorial Bilingual Design System**: Phối màu đá vôi & linen Phú Quốc (`#FAF7F2` Light / `#0E1110` Dark), HUD tương phản cao (`>= 10:1` trên `#0A131E`), font `Cormorant Garamond` + `Be Vietnam Pro` + `JetBrains Mono` (`tabular-nums`), hỗ trợ chuyển đổi tức thì `EN`/`VI` và 4 ngoại tệ không giật bố cục.

---

## 5. Kiểm Thử Tự Động, Visual QA & DevOps CI/CD (Testing Rigor & Delivery)

| Cổng Kiểm Định (Quality Gate) | Công Cụ & Phạm Vi Thực Thi | Tiêu Chuẩn Nghiệm Thu (Acceptance Bar) |
|---|---|---|
| **Frontend Unit & Golden Vectors** | `vitest run` (`11+` test suites, `154+` assertions trên booking, yield, rate rules, 3D cove, living director, golden vectors, docs integrity) | `100%` PASS, thời gian chạy `< 4s` |
| **Backend Integration & Concurrency** | `dotnet test backend/Aurelia.sln` (`38` xUnit + `WebApplicationFactory` tests) | `0` compiler warnings (`TreatWarningsAsErrors=true`), vượt qua race 10 luồng đồng thời & retry storm |
| **TypeScript & Production Bundle** | `tsc -b && vite build` | `0` lỗi kiểu, `0` unused locals/params, sạch cảnh báo Rollup |
| **Playwright Dual-Viewport Visual QA** | Headless Chromium SwiftShader trên Desktop `1440x900` & Mobile `390x844` + thẩm định ảnh chụp thực tế | `0` console error, `0` pageerror, `0px` tràn ngang cả desktop lẫn mobile, kiểm chứng đóng/mở Docs & chuyển đủ 4 tab |
| **Containerization & CI/CD** | `Dockerfile`, `docker-compose.yml` (4 dịch vụ có healthcheck), `.github/workflows/ci-and-deploy.yml` | Tự động chạy test -> build -> tạo SPA `404.html` -> triển khai GitHub Pages |
