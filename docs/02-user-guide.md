# 02. Hướng Dẫn Sử Dụng / User Guide — Aurelia Phu Quoc Resort & Villas v6.0

> **Tài liệu thao tác từng bước (Interactive Walkthrough)** cho khách VIP, kiến trúc sư và Quản lý doanh thu (General Manager) khai thác trọn vẹn không gian 3D Bãi Kem, 4 pha hoạt cảnh Living World, 18 biệt thự và quy trình khóa giữ chỗ 72h chuẩn `HTTP 409`.

---

## 1. Thanh Điều Hướng Trên Cùng (Top Masthead Controls)

Thanh header cố định (`Header.tsx`, chiều cao `54px`) luôn hiển thị xuyên suốt 6 studio:

1. **Biểu tượng `AURELIA v6.0` + Nút Trạng Thái API (`DETERMINISTIC TWIN` / `LIVE API`)**:
   - Mặc định ứng dụng chạy ở chế độ **`DETERMINISTIC TWIN`** (mô phỏng chuẩn xác 1:1 với backend `.NET 10`, không phát sinh lỗi mạng trên môi trường tĩnh).
   - Khi chạy cùng Docker Compose hoặc máy chủ `.NET 10` nội bộ, nhấn vào huy hiệu này để kiểm tra endpoint `/health` và chuyển sang **`LIVE API`** (chấm xanh ngọc).
2. **Liên Kết Nhảy Nhanh 5 Phân Khu**: `18 Villas`, `CAD & Staging`, `Terrace & Tide`, `Tariff & Itinerary`, `RevPAR`.
3. **Chuyển Đổi 4 Tiền Tệ (`VND` / `USD` / `EUR` / `SGD`)**: Quy đổi tức thời toàn bộ đơn giá đêm, BOM dàn dựng nội thất, khoản tiết kiệm 18% OTA và tiền cọc 30% (`FX_VND_PER_UNIT`: `USD = 25,400`, `EUR = 27,600`, `SGD = 18,950`).
4. **Ngôn Ngữ Song Ngữ (`EN` / `VI`) & Giao Diện Sáng/Tối (`Light` / `Dark`)**: Lưu tự động vào `localStorage` (`aurelia_theme_v6`).
5. **Nút `DOCS` (`Tài Liệu`)**: Mở trình đọc hồ sơ dự án tương tác 4 tab (tự động tạm dừng WebGL nền để tiết kiệm 100% GPU khi đọc).
6. **Nút `COMPARE (3/3)` & `VAULT`**: Mở ngăn kéo so sánh 3 biệt thự song song hoặc Kho VIP quản lý danh sách giữ chỗ 72h, phiếu xác nhận và lịch trình đã lưu.

---

## 2. Điều Khiển Sân Khấu 3D Bãi Kem (3D Cove Stage & Keyboard Shortcuts)

### Thao Tác Chuột & Cảm Ứng Trên Không Gian 3D
- **Chọn biệt thự trực tiếp (3D Raycast Picking)**: Rê chuột lên bất kỳ căn biệt thự nào trong số **18 căn (`V-01`..`V-18`)** để xem thẻ thông số nổi không chồng lấn; nhấn chuột trái để chọn căn đó và cập nhật đồng bộ toàn bộ 6 Studio.
- **Xoay góc nhìn mượt (Orbit Drag)**: Nhấn giữ chuột trái và kéo trên vịnh 3D để xoay ngang (`yaw` trong `[-1.45, +1.45] rad`) và nghiêng dọc (`pitch` trong `[-0.55, +0.65] rad`) với bộ giảm chấn hàm mũ `dampVector3`.
- **Phóng to / Thu nhỏ & Đặt lại**: Giữ `Ctrl` / `Cmd` / `Alt` + lăn chuột, hoặc dùng cụm nút `+`, `-`, `RST` trên thanh trạng thái góc dưới trái (`high-gpu FPS` / `SWIFTSHADER IBL`).

### Hệ Thống Phím Tắt Studio (`StudioShortcutLegend`)
| Phím Tắt | Chức Năng (EN) | Chức Năng (VI) |
|---|---|---|
| `1` – `6` | Jump directly to Studios 1–6 | Cuộn nhanh tới từng phân khu trong 6 Studio |
| `Space` | Play / Pause 3D Cove & Living World | Chạy / Tạm dừng hoạt ảnh Vịnh 3D |
| `R` | Reset 3D Camera & release phase lock | Đặt lại góc máy mặc định & hủy khóa camera pha |
| `L` | Toggle Bilingual `EN` / `VI` | Đổi nhanh ngôn ngữ Anh / Việt |
| `?` | Open / Close Shortcut Legend | Mở / Đóng bảng phím tắt |
| `Esc` | Close active Docs Reader or Modal | Đóng hộp thoại hoặc trình đọc Tài Liệu đang mở |

---

## 3. Đạo Diễn 4 Pha Hoạt Cảnh Living World (`resort-living-scene-bar`)

Ở góc dưới bên phải sân khấu 3D là thanh điều phối **Wave 18 Living Resort Choreography** (`src/engines/resortActivityDirector.ts`). Bạn có thể nhấn chọn trực tiếp từng pha hoặc bật **`AUTO: ON`** để tự động luân chuyển trọn vòng 45 giây:

1. **Pha 1 — `Yacht Arrival` / `Du Thuyền Cập Bến`** *(10:30 Coral Noon · Chu kỳ 11s)*:
   - Siêu du thuyền 88ft `Aurelia Sovereign` lướt theo đường cong Bezier bậc 2 từ cửa vịnh tiến vào cầu tàu gỗ Bãi Kem với góc lái tiếp tuyến thủy động lực học chính xác, tạo 4 vòng sóng mở rộng và vệt bọt chữ V phía đuôi tàu.
   - Đôi khách VIP đang dạo bộ ở đoạn giữa cầu tàu gỗ hướng về Beach Club; thủy phi cơ `Aurelia Air` bay tuần du trên tầng mây cao.
2. **Pha 2 — `VIP Welcome` / `Đón Khách Bến Tàu`** *(10:30 · Chu kỳ 11s · Camera cận cảnh cầu tàu `[21.2, 6.4, 33.4]`)*:
   - Du thuyền neo đậu ổn định bên mạn tây đầu cầu chữ T; cầu dẫn khách (`gangwayExtension = 1.0`) vươn ra chạm mép sàn gỗ.
   - Quản gia trưởng cúi chào lịch lãm và vẫy tay đón; đôi khách VIP bước xuống cầu tàu tiến về phía quản gia với dáng đi khớp gối/tay nhịp nhàng.
3. **Pha 3 — `Infinity Pool` / `Thư Giãn Hồ Bơi`** *(15:45 Nắng Chiều · Chu kỳ 11s · Camera chòi hồ bơi `[25.6, 5.8, 23.4]`)*:
   - Góc máy chuyển sang sàn Cabana hồ bơi vô cực sát Beach Club: khách trong chòi 1 nâng ly cocktail, khách chòi 2 thư giãn, khách ven hồ đung đưa chân tạo vòng gợn sóng liên hồi và quản gia phục vụ khay champagne.
   - Đồng thời thủy phi cơ `Aurelia Air` hạ độ cao (`y ~ 8.4m`) thực hiện cú bay lướt cảnh quan ngang vịnh.
4. **Pha 4 — `Lantern Gala` / `Đêm Hoa Đăng`** *(19:21 Hoàng Hôn Chạng Vạng · Chu kỳ 12s · Camera toàn cảnh lễ hội `[24.2, 9.6, 33.4]`)*:
   - Bầu trời PMREM chuyển sang xanh chạng vạng, toàn bộ đèn nội thất biệt thự, cầu tàu và khoang du thuyền bật sáng 2700K (`cabinGlowIntensity = 2.35`).
   - **20 đèn trời vàng rực** bay dần lên bầu trời đêm cùng **16 hoa đăng hoa sen** trôi nhẹ quanh cầu tàu và hồ bơi vô cực.

> **Mẹo thao tác**: Khi muốn trở về góc nhìn tự do theo biệt thự đang chọn, chỉ cần chọn bất kỳ nút Camera Mode nào ở thanh đáy (`Aerial Cove`, `Terrace POV`, `3D Cutaway`...) hoặc bấm phím `R`.

---

## 4. Thanh Điều Khiển Thời Gian, Camera & Lớp Phân Tích (`hero-command-dock`)

Thanh lệnh ngang ngay dưới sân khấu 3D cung cấp 4 nhóm công cụ trực quan:

- **Đồng Hồ Nhật Động (`05:30` – `22:00`) & 4 Mốc Ánh Sáng**: Kéo thanh trượt thời gian hoặc nhấn nhanh `Dawn` (`06:00`), `Coral Noon` (`10:30` mặc định), `Golden` (`17:15`), `Night` (`20:30`). Hệ thống tự tính lại góc mặt trời, bóng đổ `PCFShadowMap`, phản xạ biển Fresnel và đèn lồng đêm.
- **6 Chế Độ Góc Máy (`Camera Modes`)**:
  - `Aerial Cove` (Toàn cảnh vịnh Bãi Kem)
  - `Yacht` (Góc nhìn từ mũi du thuyền hướng vào vách đá)
  - `Terrace POV` (Góc nhìn ngang tầm mắt đứng ngay trên hiên hồ bơi riêng của biệt thự đang chọn)
  - `3D Cutaway` (Tự động nhấc mái biệt thự đang chọn để xem mặt cắt nội thất 3D solid-poche và các thước đo CAD)
  - `Lantern Night` (Cận cảnh CLB Biển & cầu tàu đêm, tự động chuyển giờ tối nếu đang ban ngày)
  - `Headland` (Góc cao từ Mũi Đá Hoàng Gia nhìn xuống toàn bộ 18 biệt thự)
- **Vật Lý Biển & Tia Tầm Nhìn**:
  - `Calm` / `Breeze`: Tăng biên độ sóng Gerstner, độ chao nghiêng du thuyền (`1.55x`) và độ đung đưa rặng dừa.
  - `Sightlines`: Bắn tia laser kiểm định Ray-AABB 3D từ hiên biệt thự đang chọn tới 4 địa danh (`An Thoi Isles`, `Sunset Point`, `Coral Jetty`, `Catamaran Cove`) kèm nhãn trạng thái `CLEAR` / `PARTIAL` / `OBSTRUCTED` và cự ly tính bằng mét.
- **4 Lớp Phân Tích 3D (`3D Analytical Overlay`)**: `Pure ArchViz` (Kiến trúc gốc), `Availability` (Trạng thái trống / Giữ 72h / VIP), `Sunset Exposure` (Điểm đón hoàng hôn) và `ADR / Yield` (Bản đồ nhiệt đơn giá).

---

## 5. Quy Trình Khám Phá 18 Biệt Thự, CAD Nội Thất & Vi Khí Hậu

1. **Khám phá & lọc 18 biệt thự (`#inventory-18`)**:
   - Dùng bộ lọc View (`oceanfront` / `cliffside` / `lagoon`), số phòng ngủ (`1–4 BR`), tùy chọn chỉ hiện biệt thự đón hoàng hôn trực diện, thanh trượt chỉ số riêng tư tối thiểu và chế độ chỉ hiện phòng trống.
   - Biệt thự khớp bộ lọc sẽ nổi bật ngay trên sân khấu 3D; nhấn **`3D Cutaway`** trên bất kỳ thẻ biệt thự nào để bay thẳng lên mặt cắt 3D căn đó.
   - Nhấn **`+ Compare 3D`** (tối đa 3 căn, mặc định `V-01`, `V-04`, `V-17`) và bật ghim trên 3D trong ngăn kéo `COMPARE` để xem nhãn `#1`, `#2`, `#3` nổi đồng thời trên mô hình.
2. **Bản vẽ CAD, Thước Đo & Dàn Dựng Nội Thất (`#cad-staging`)**:
   - Nhấn vào từng phòng trên mặt bằng 2D để xem diện tích chuẩn xác (bảo toàn diện tích `< 0.05 m²`).
   - Đặt điểm đo trên mặt bằng CAD để tạo thước đo khoảng cách (lưu tối đa 5 thước) — khi mở **`3D Cutaway`**, các thước đo này được chiếu trực tiếp thành đường nét đứt vàng lên mô hình 3D.
   - Chọn 1 trong 3 gói nội thất: `Tropical Indochine Teak` (0đ mặc định), `Sunlit Coastal Travertine` (`+2.4M` cố định + `950k/PN`), hoặc `Private Wellness Sanctuary` (`+4.2M` cố định + `1.2M/PN`) để cập nhật ngay vật liệu mặt cắt 3D và tổng chi phí BOM.
3. **Trạm Vi Khí Hậu & Thủy Triều (`#terrace-microclimate`)**:
   - Theo dõi bức xạ mặt trời (`W/m²`), chỉ số UV, độ cao thủy triều, sóng, tốc độ gió, độ ồn nội thất (`dB`) và kiểm tra chi tiết từng tia tầm nhìn trước khi nhấn `Enter Terrace POV`.
4. **Báo Giá Đa Mùa, Hành Trình & Tối Ưu Doanh Thu (`#tariff-itinerary` & `#yield-studio`)**:
   - Chọn ngày nhận/trả phòng, số người lớn/trẻ em, dịch vụ cộng thêm (như `sunset-yacht`, `floating-breakfast`) và mã ưu đãi (`AURELIA15`, `HONEYMOON`, `EARLYBIRD10`).
   - Thử nghiệm 4 quy tắc giá chồng tầng tại RevPAR Yield Studio (`Early-Bird 30D -15%`, `Long-Stay 5N -12%`, `Tet Festive +45%`, `Direct VIP Perks`) để quan sát thanh bảo vệ sàn `-25%` / trần `+45%` và điểm hòa vốn công suất so với 18% OTA.
   - Xuất hồ sơ đặt phòng qua 3 định dạng: **In A4 Folio**, **Tải JSON Dossier**, **Tải Markdown Itinerary** hoặc xuất tệp lịch **`.ics`** từ Kho VIP.

---

## 6. Quy Trình Khóa Giữ Chỗ 72h & Kiểm Thử `HTTP 201 / 200 / 409` (`SuiteHoldModal`)

Đây là luồng nghiệp vụ chống đặt trùng lịch lõi của hệ thống PMS (`src/components/SuiteHoldModal.tsx` & `src/engines/apiClient.ts`):

1. **Mở hộp thoại giữ chỗ**: Từ bảng Inspector bên phải sân khấu 3D (hoặc từ bất kỳ thẻ biệt thự nào trong danh sách 18 căn), nhấn nút vàng **`72h Hold (409)`** / **`Giữ 72h (409)`**.
2. **Bước 1 — Khóa giữ chỗ lần đầu (`HTTP 201 Created`)**:
   - Kiểm tra khoảng ngày lưu trú (`checkIn -> checkOut`), tiền cọc 30% (`>= 5M VND`), thông tin khách và chuỗi `Idempotency-Key` tự sinh (`aur-hold-...`).
   - Nhấn **`Acquire 72h Suite Hold (HTTP 201)`**.
   - **Kết quả kỳ vọng**: Hệ thống trả biên nhận **`HTTP 201 · CREATED`**, cấp mã giữ chỗ xác định dạng `AUR-H72-XXXXXX`, bắt đầu đếm ngược thời gian thực `72:00:00` trên bảng Inspector, chuyển trạng thái biệt thự sang `HOLD 72H` (màu hổ phách) và tự sinh mã **VietQR EMVCo** kèm nội dung chuyển khoản chuẩn.
3. **Bước 2 — Kiểm thử gọi lại chống trùng lặp (`HTTP 200 OK · REPLAYED`)**:
   - Giữ nguyên cùng một `Idempotency-Key` và nhấn **`Test Replay (200 OK)`**.
   - **Kết quả kỳ vọng**: Hệ thống trả về **`HTTP 200 · REPLAYED`** với chính xác mã `AUR-H72-XXXXXX` ban đầu, không tạo bản ghi nhân bản và không thu cọc hai lần.
4. **Bước 3 — Mô phỏng khách thứ hai tranh chấp trùng ngày (`HTTP 409 Conflict`)**:
   - Nhấn **`Contending Guest (409)`** (tự động sinh một `Idempotency-Key` mới đại diện cho khách hàng khác đặt cùng biệt thự và trùng khoảng ngày nửa mở `startA < endB && startB < endA`).
   - **Kết quả kỳ vọng**: Hệ thống chặn đứng và trả **`HTTP 409 · CONFLICT`** kèm mã khóa đang hiệu lực, bảo vệ tuyệt đối quyền giữ chỗ của khách đầu tiên.
5. **Bước 4 — Kiểm thử biệt thự độc quyền VIP (`V-07` hoặc `V-18`)**:
   - Chọn `V-07` (*Twilight Ledge Observatory Suite*) hoặc `V-18` (*Sovereign Summit 4BR Headland Estate*), mở hộp thoại `72h Hold (409)` và gửi yêu cầu: hệ thống lập tức phản hồi **`HTTP 409 · CONFLICT`** do tài sản đang thuộc diện `VIP_RESERVED`.
