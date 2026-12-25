# Kiến trúc tổng thể

Phiên bản 0.1.0. Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (xem `MASTER/APPROVAL_QUEUE.json`).

## 1. Hệ thống gồm bốn lớp

| Lớp | Nằm ở | Trả lời câu hỏi |
| --- | --- | --- |
| Điều phối | `.claude/`, `MASTER/`, `scripts/` | Ai làm gì, đến đâu, đã được kiểm tra chưa |
| Quy hoạch | `campus/` | Cái gì nằm ở đâu, giới hạn bao nhiêu |
| Tài sản | `assets/` | Từng vật thể 3D trông thế nào |
| Runtime | `src/` | Trình duyệt hiển thị và phản hồi ra sao |

Các lớp nối nhau bằng file dữ liệu. Ví dụ với một chiếc ghế: C01 tạo `assets/furniture/lecture-chair/`, khi được duyệt thì có tên trong sổ tài sản; B01 khai báo điểm đặt ghế trong giảng đường; `campus/world.json` ghi mỗi ghế đặt ở tọa độ nào; E01 đọc file đó để hiển thị; D01 đọc `interactive_nodes` để biết bấm vào thì mặt ghế gập. Không Agent nào cần biết mã của Agent khác.

## 2. Mặt bằng

Nguồn duy nhất: `campus/campus-map.json`. Campus 240 x 180 m, gốc tọa độ ở tâm sân trường.

| Zone | Phạm vi X | Phạm vi Z | Chủ | Công trình |
| --- | --- | --- | --- | --- |
| z1-gate | -120 đến 120 | 60 đến 90 | B02 | Cổng |
| z2-plaza | -40 đến 40 | -90 đến 60 | B03 | Giảng đường |
| z3-garden | -120 đến -40 | -90 đến 60 | B04 | Nhà phòng học |
| z4-outdoor | 40 đến 120 | -90 đến 60 | B05 | Nhà thí nghiệm |

Chia theo khu đất chứ không theo loại (cây, đường), vì hai Agent cùng làm trên một khu đất sẽ đặt vật thể đè lên nhau. Năm điểm nối k1 đến k5 cố định tọa độ và bề rộng đường tại ranh giới, nên bốn zone làm song song vẫn ghép khớp.

## 3. Hợp đồng dữ liệu

- `module.json`: id, name, version, owner, category, unit, size_m, glb, interactive_nodes, license, source. Có thể thêm anchors (B01), states (C02).
- `campus/zones/<zone>.json`: instances của zone.
- `campus/world.json`: instances toàn campus gồm id, module, position, rotation_y_deg, zone. MASTER ghép khi tích hợp.
- `campus/scenarios/<id>.json`: kịch bản dạng máy trạng thái.
- Lệnh tương tác là dữ liệu: `{ type, actor, target }`. D02 phát lệnh, D01 quản lý trạng thái, E01 thực hiện.

## 4. Ngân sách tài nguyên

Đặt cho laptop đồ họa tích hợp và điện thoại: toàn cảnh 500.000 tam giác, 200 draw call, tải về 30 MB. Mức cho từng loại module nằm ở mục budgets của bản đồ và được `scripts/check.mjs` kiểm tra tự động.

## 5. Công nghệ

- Runtime: Three.js, TypeScript, Vite; trang tĩnh. Chưa cài gói nào, task đầu tiên của E01 sẽ xin phép.
- Tạo hình: `tools/glb-writer.mjs` tạo GLB thật từ hình khối, không cần Blender. Đủ cho nội thất, thiết bị, nhà dạng khối, cây dạng khối. Không đủ cho nhân vật chân thực, vải, da; phần đó cần Blender (miễn phí) hoặc tài sản có sẵn với giấy phép mở.

## 6. Lộ trình

1. Nội thất phòng học: ghế giảng đường (đã làm trong chạy thử), bàn, bục giảng, bảng.
2. Runtime tối thiểu: nạp world.json, camera orbit, hiển thị trên điện thoại.
3. Giảng đường: vỏ nhà và anchors, đặt ghế theo hàng.
4. Tương tác: chọn vật thể, gập ghế, mở cửa.
5. Bốn zone cảnh quan, chạy song song từng cặp.
6. Nhà phòng học, nhà thí nghiệm và thiết bị.
7. Nhân vật: lưới, ngoại hình, xương, animation. Nên xem xét dùng lại kết quả từ AI 3D Character Studio.
8. Kịch bản: vào lớp, thí nghiệm, tham quan, thoát hiểm.

## 7. Thay đổi kiến trúc

M00 soạn đề xuất nêu lý do, module bị ảnh hưởng, cách chuyển đổi. MASTER đưa vào hàng chờ duyệt. Chỉ khi chủ dự án đồng ý mới sửa mục 2, 3, 4 của tài liệu này và `campus-map.json`.
