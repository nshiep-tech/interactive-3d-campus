# Quy hoạch mặt bằng

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

Dữ liệu: `campus/proposals/campus-map-0.2.0.json`. Bản đang có hiệu lực vẫn là `campus/campus-map.json` 0.1.0 (đã duyệt); 0.2.0 chỉ THÊM, không sửa mục nào đã duyệt. Kiểm tra bằng `node DOCS/design/map-check.mjs`.

![Mặt bằng](design/campus-map.svg)

## 1. Các nơi trong campus

| Yêu cầu | Vị trí | X | Z | Trạng thái |
| --- | --- | --- | --- | --- |
| Cổng trường | z1-gate | quanh 0 | 80 đến 90 | Khu đất đã duyệt |
| Sân trường | z2-plaza | -40 đến 40 | -55 đến 60 | Khu đất đã duyệt |
| Giảng đường | z2-plaza | -30 đến 30 | -85 đến -55 | Đã dựng, 160 chỗ |
| Phòng học | z3-garden | -95 đến -50 | -80 đến -55 | Nền đã duyệt |
| Phòng thí nghiệm | z4-outdoor | 50 đến 95 | -80 đến -55 | Nền đã duyệt |
| Thư viện | z3-garden | -116 đến -86 | 8 đến 36 | Đề xuất thêm |
| Khu sinh hoạt | z4-outdoor | 86 đến 116 | 8 đến 36 | Đề xuất thêm |
| Khu sự kiện | z2-plaza | -20 đến 20 | 8 đến 38 | Đề xuất thêm |
| Hành lang có mái | nối ba tòa nhà phía bắc | -72,5 đến 72,5 | -50 | Đề xuất thêm |

## 2. Căn cứ đặt vị trí

- Giảng đường ở cuối trục chính: tòa nhà đông người nhất nằm trên đường thẳng từ cổng, người mới không lạc.
- Phòng học, giảng đường, phòng thí nghiệm thành một dãy, nối bằng hành lang có mái: ba nơi học đi lại với nhau nhiều nhất, từ phòng học sang thí nghiệm 145 m.
- Thư viện ở rìa tây trong vườn cây, khu sinh hoạt ở rìa đông cạnh sân bóng: nơi yên tĩnh và nơi ồn cách nhau 172 m. Tầm nghe tối đa của giọng thường là 15 m nên không ảnh hưởng nhau.
- Khu sự kiện giữa sân, cách cổng 42 m: nơi mọi người dễ gặp nhau nhất, đủ 30 x 40 m cho 20 đến 100 người.
- Đường rộng 8 m ở trục chính, 4 m ở đường vòng, 3 m ở hành lang.

Quãng đường từ cổng: khu sự kiện 42 m, giảng đường 138 m, thư viện và khu sinh hoạt 142 m, phòng học và thí nghiệm 208 m (đi 148 giây, chạy 65 giây). Nếu thử thấy xa, thêm chức năng chọn nơi trên bản đồ để tự đi tới; chưa đề xuất dịch chuyển tức thời vì làm mất cảm giác gặp gỡ.

## 3. Quy tắc mở rộng

1. Tòa nhà mới phải nằm trọn trong một zone, cách công trình khác từ 6 m, có đường cách không quá 8 m.
2. Đường qua ranh giới zone phải có điểm nối (k1 đến k7) với tọa độ và bề rộng cố định.
3. Cần rộng hơn thì thêm zone mới kề biên campus, không kéo giãn zone cũ. Giới hạn tọa độ int16 cho phép tới +/-327 m.
4. Mỗi thay đổi tăng phiên bản bản đồ, chạy `map-check.mjs`, và chủ dự án duyệt.
