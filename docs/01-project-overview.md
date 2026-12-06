# 01. Tổng Quan Dự Án / Project Overview — Aurelia Phu Quoc Resort & Villas v6.0

> **Bãi Kem South Peninsula, An Thới, Phú Quốc** | **AAA 3D Coastal Spatial Twin + Clean Architecture `.NET 10` Hospitality PMS**

---

## 1. Bài Toán Thực Tế & Bối Cảnh Nghiệp Vụ (Real-World Domain Problem)

### Tiếng Việt
Các khu nghỉ dưỡng biệt thự siêu sang (Ultra-Luxury Villa Resorts) tại Bãi Kem — Nam Phú Quốc có đơn giá phòng trung bình (ADR) từ **14,5 triệu đến 88 triệu VNĐ/đêm** đang đối mặt với 4 điểm nghẽn kinh doanh và kỹ thuật lớn:

1. **Thất thoát 18% biên lợi nhuận vào kênh OTA**: Khi khách VIP đặt phòng qua Booking.com hoặc Agoda, khu nghỉ dưỡng mất trực tiếp `18%` hoa hồng (tương đương **3,9 triệu đến 15,8 triệu VNĐ mỗi đêm mỗi biệt thự**), đồng thời đánh mất quyền sở hữu dữ liệu khách hàng trực tiếp.
2. **Thư viện ảnh 2D tĩnh không truyền tải được giá trị không gian thực**: Khách đặt dinh thự 240 m² – 820 m² cần biết chính xác cao độ vách đá (`+4m` đến `+36m` ASL), góc ngắm hoàng hôn (`248° WSW` – `279° WNW`), hướng gió, thủy triều, độ ồn sóng biển (`dB`) và liệu mái biệt thự tầng dưới có chắn tầm nhìn ra Quần đảo An Thới hay không.
3. **Rủi ro đặt trùng lịch (Double-Booking Race Condition) trên tài sản đơn chiếc**: 18 căn biệt thự (`V-01` đến `V-18`) đều là tài sản vật lý độc bản. Khi nhiều khách hoặc bộ phận Concierge cùng giữ chỗ một biệt thự trong dịp cao điểm Lễ/Tết, hệ thống thiếu khóa khoảng thời gian (Interval Lock) và `Idempotency-Key` sẽ gây trùng lịch nghiêm trọng.
4. **Độ lệch tính toán giữa Frontend và Backend**: Các hệ thống đặt phòng thông thường dễ bị lệch số tiền thuế/phí (5% Phí dịch vụ + 10% VAT gộp), tỷ giá đa tiền tệ (`VND`, `USD`, `EUR`, `SGD`) hoặc quy tắc giá chồng tầng giữa giao diện khách và máy chủ PMS.

### English
Ultra-luxury villa resorts on Phu Quoc's Bai Kem South Peninsula—commanding Average Daily Rates (ADR) from **14.5M to 88.0M VND/night**—face four concrete commercial and engineering challenges:

1. **18% OTA Commission Bleed**: Bookings routed through Agoda or Booking.com surrender `18%` of top-line ADR (up to **15.84M VND per villa-night** on 4BR Imperial Headland Estates) while forfeiting direct VIP guest relationship ownership.
2. **Static 2D Photo Galleries Fail Spatial Decision-Making**: High-net-worth guests evaluating 185 m² – 820 m² private estates require verifiable elevation (`+4m` to `+36m` ASL), direct sunset azimuth (`248° WSW` – `279° WNW`), live coastal microclimate/tide acoustics, and unobstructed ocean sightline clearance before committing a 30% escrow deposit.
3. **Concurrent Double-Booking Races on Unique Physical Inventory**: Each of the 18 villas (`V-01..V-18`) is a non-fungible physical asset. Concurrent reservation storms without strict half-open date-interval conflict guards and `Idempotency-Key` deduplication risk catastrophic double-bookings.
4. **Cross-Stack Pricing & Spatial Drift**: Decoupled client estimators and server PMS engines frequently drift on compounded Vietnam hospitality taxation (5% service charge + 10% VAT), multi-currency FX conversions, and CAD floorplan specifications.

---

## 2. Mục Tiêu Hệ Thống & Giá Trị ROI (System Goals & Business/Engineering ROI)

| Trụ Cột (Pillar) | Mục Tiêu Kỹ Thuật (Engineering Target) | Giá Trị Kinh Doanh Thực Tế (Quantifiable ROI) |
|---|---|---|
| **Direct Booking Conversion** | Thay thế trang đặt phòng tĩnh bằng **Spatial Digital Twin 3D 60 FPS** tích hợp 6 Studio tác nghiệp liên thông | Thu hồi **18% hoa hồng OTA** (`OTA_COMMISSION_RATE = 0.18`), hoàn vốn quyền lợi VIP trực tiếp (xe Maybach đón sân bay PQC + bữa sáng thủ công) vẫn giữ biên lợi nhuận ròng cao hơn OTA |
| **Zero Double-Booking** | Khóa giữ chỗ 72 giờ (`SUITE_HOLD_TTL_MS = 72h`) dùng giao khoảng nửa mở `[checkIn, checkOut)` + `Idempotency-Key` SHA-256 (`HTTP 201` / `200 Replay` / `409 Conflict`) | Triệt tiêu `100%` rủi ro trùng lịch dưới tải đồng thời (đã kiểm chứng race 10 luồng đồng thời: đúng `1x 201` + `9x 409`) |
| **Cross-Stack Parity** | Đồng bộ tuyệt đối giữa TypeScript engines và `.NET 10` `Aurelia.Domain` thông qua bộ vector chuẩn `tests/golden_vectors.json` | Bảo toàn diện tích mặt bằng CAD sai số `< 0.05 m²`, tỷ giá 4 ngoại tệ (`VND/USD/EUR/SGD`) và vật lý mặt trời tại `10.04° N` khớp 1:1 |
| **Zero-Lag Dual-Tier 3D** | Tự động phân tầng `high-gpu` (60 FPS + Half-Res Bloom) và `balanced-swiftshader` (nhịp khung 170ms, shadow map 512px) + **0 PointLights** | Chạy mượt trên cả GPU rời, iGPU laptop và trình duyệt không GPU/headless mà không rò rỉ VRAM |
| **Dual-Mode Zero-Error API** | Chế độ `DETERMINISTIC TWIN` mặc định không phát request lỗi trên static host + nâng cấp liền mạch lên `LIVE .NET 10 API` (`/health`, `/api/v1/*`) | `0` console error, `0` failed network request trên GitHub Pages, sẵn sàng triển khai full-stack Docker Compose |

---

## 3. Danh Mục 18 Biệt Thự & 6 Studio Tích Hợp (18-Villa Registry & 6 Core Studios)

Hệ thống quản trị toàn bộ **18 căn biệt thự vật lý (`V-01` đến `V-18`)** thuộc 6 dòng kiến trúc ven vịnh Bãi Kem (`src/data/villas18.ts` và `CoastalSpatialEngine.cs`):

| Mã Biệt Thự | Dòng Kiến Trúc (Typology) | SL | Phòng Ngủ | Diện Tích (Trong / Ngoài) | Hồ Bơi Vô Cực | Cao Độ ASL | Đơn Giá Gốc / Đêm (VND) |
|---|---|---|---|---|---|---|---|
| `V-01` .. `V-03` | Oceanfront Infinity Pool Villa | 3 | 1 BR | 240 m² (`118` / `122`) | 12m x 4.0m | `+4m` .. `+5m` | 21.8M – 22.4M |
| `V-04` .. `V-07` | Cliffside Sunset Horizon Suite (`V-07`: VIP Reserve) | 4 | 1 BR | 265 m² (`126` / `139`) | 11m x 4.5m | `+22m` .. `+28m` | 24.5M – 26.8M |
| `V-08` .. `V-11` | Lagoon Botanical Pool Villa | 4 | 1 BR | 185 m² (`96` / `89`) | 9m x 3.8m | `+8m` .. `+12m` | 14.5M – 15.2M |
| `V-12` .. `V-14` | Two-Bedroom Beachfront Residence | 3 | 2 BR | 380 m² (`192` / `188`) | 16m x 4.5m | `+10m` .. `+16m` | 36.0M – 38.2M |
| `V-15` .. `V-16` | Three-Bedroom Peninsula Sanctuary | 2 | 3 BR | 540 m² (`280` / `260`) | 18m x 5.0m | `+21m` .. `+24m` | 52.0M |
| `V-17` .. `V-18` | Imperial Headland 4BR Estate (`V-18`: VIP Reserve) | 2 | 4 BR | 820 m² (`440` / `380`) | 22m x 5.5m | `+34m` .. `+36m` | 84.0M – 88.0M |

### 6 Studio Tác Nghiệp Trong Một Ứng Dụng Duy Nhất
1. **Persistent Hero 3D Bai Kem Cove & Living World (`PhuQuocCove3DStage.tsx` + `HeroSection.tsx`)**: Sân khấu WebGL2 toàn màn hình không bao giờ bị unmount khi chuyển drawer/modal; hỗ trợ click/hover raycast chọn trực tiếp 18 biệt thự, mặt cắt 3D solid-poche, 6 góc máy, 4 mốc ánh sáng ngày đêm và bảng điều phối hoạt cảnh Living World 4 pha.
2. **Studio 01 — 18-Villa Spatial Inventory Matrix (`VillaInventoryMatrix.tsx`)**: Lọc theo loại tầm nhìn (`oceanfront`/`cliffside`/`lagoon`), số phòng ngủ (`1–4 BR`), đón hoàng hôn trực diện, chỉ số riêng tư (`70–100`) và trạng thái trống; đồng bộ trực tiếp vùng sáng lên sân khấu 3D.
3. **Studio 02 — 2D/3D Villa CAD Floorplan & Staging BOM (`VillaFloorplanStudio.tsx`)**: Bản vẽ CAD chuẩn tỷ lệ từng phòng, thước đo khoảng cách ghim trực tiếp lên mặt cắt 3D, mô phỏng bóng đổ mặt trời 4 mùa và 3 gói dàn dựng nội thất (`tropical-teak`, `coastal-travertine`, `wellness-sanctuary`) tính BOM tự động theo số phòng ngủ.
4. **Studio 03 — Private Terrace POV & Microclimate/Tide Lab (`TerraceMicroclimateLab.tsx`)**: Tính toán vật lý mặt trời Phú Quốc (`10.04° N`), biên độ thủy triều, sóng, gió biển, độ ồn nội thất (`dB`) và tia laser kiểm định tầm nhìn 3D Ray-AABB đến 4 địa danh ven vịnh.
5. **Studio 04 & RevPAR Yield Studio (`TariffItineraryStudio.tsx` + `YieldRevenueStudio.tsx`)**: Tính giá động theo mùa (Green `0.90x`, High `1.00x`, Peak Festive `1.28x`), phụ thu cuối tuần `+12%`, mã ưu đãi (`AURELIA15`, `HONEYMOON`, `EARLYBIRD10`), tối ưu 4 quy tắc giá chồng tầng (sàn `-25%`, trần `+45%`), lịch trình cá nhân hóa, xuất **A4 Print Folio / JSON / Markdown / ICS** và mã chuyển khoản **VietQR EMVCo**.
6. **Studio 05 & 06 — 3-Villa Comparator Drawer & 72h Suite Hold Lock (`VillaComparisonDrawer.tsx` + `SuiteHoldModal.tsx` + `ConciergeVaultDrawer.tsx`)**: So sánh tối đa 3 biệt thự song song (kèm ghim `#1/#2/#3` trên 3D) và khóa giữ chỗ 72 giờ chuẩn `HTTP 201 / 200 Replay / 409 Conflict` lưu bền vững trong Kho VIP (IndexedDB + LocalStorage).

---

## 4. Thế Giới Sống 3D Wave 18 (Living World 3D Actors & Choreography)

Khác với các mô hình kiến trúc 3D "chết" không có sự sống, `src/engines/livingResortActors.ts` và bộ đạo diễn xác định `src/engines/resortActivityDirector.ts` đưa toàn bộ vịnh Bãi Kem vào chuyển động chân thực với **0 PointLights** và **0 cấp phát bộ nhớ trong vòng lặp render**:

- **Siêu du thuyền 88ft `Aurelia Sovereign`**: Thân tàu lofted 16 mặt cắt cong (`buildLoftedHull`), boong gỗ tếch Myanmar, phòng khách kính phát sáng 2700K, cầu dẫn khách (gangway) thu gọn/vươn ra tự động chạm mép cầu tàu chữ T, kèm 4 vòng sóng rẽ nước đồng tâm và dải bọt chữ V phía đuôi tàu.
- **Thủy phi cơ ven biển `Aurelia Air`**: Hai phao nổi catamaran, cánh nâng sải rộng 6.8 đơn vị, đèn hàng hải đỏ/xanh ở đầu cánh và cánh quạt mũi quay liên tục ở `34 rad/s`.
- **Sàn Cabana Hồ Bơi Vô Cực Trên Biển**: Kết cấu cọc biển neo xuống đáy san hô, hai chòi gỗ tếch phủ rèm linen kem, hồ bơi nước mặn phát sáng kèm 2 vòng gợn sóng đồng tâm.
- **7 Nhân Vật 3D Khớp Nối Có Biểu Cảm (`buildSculptedResortPerson`)**: Chia sẻ chung bộ geometry tối ưu GPU (`SharedHumanGeos`), gồm:
  1. **Quản gia trưởng (Head Concierge)** mặc áo vest Đông Dương màu ngà + dải băng vàng champagne đứng đón trên đầu cầu tàu chữ T.
  2. **Đôi khách VIP (VIP Male & VIP Female)** mặc linen trắng cát và đầm san hô đội mũ cói rảo bước dọc cầu tàu gỗ theo đường dẫn `samplePierWalkwayPoint`.
  3. **3 Khách nghỉ dưỡng tại Cabana & Hồ bơi vô cực** (2 khách thư giãn uống cocktail/đọc sách trong chòi, 1 khách ngồi ven thành hồ bơi đung đưa chân tạo sóng).
  4. **Quản gia hồ bơi (Resort Butler)** bưng khay đồng thau cùng 2 ly champagne.
- **Hệ Thống 36 Đèn Hoa Đăng Đêm Gala (`buildLanternGalaSystem`)**: Gồm **20 đèn trời bay lên** trên cầu tàu/biệt thự và **16 hoa đăng thả nước** trôi dịu trên vịnh, gom toàn bộ vào đúng **3 `InstancedMesh` draw calls** với vầng sáng cộng tính (`AdditiveBlending`) không tốn PointLight.
