# Đặc tả thế giới

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Thế giới là gì

Một campus 240 x 180 m, một phòng máy chủ, một hệ tọa độ. Người dùng vào ở cổng, đi liền mạch tới mọi nơi, kể cả vào trong nhà, không tải lại trang và không đăng nhập lại.

| Đại lượng | Giá trị | Vì sao |
| --- | --- | --- |
| Đơn vị, trục | mét, Y lên, +X đông, +Z nam | Đã duyệt ở 0.1.0 |
| Vị trí truyền mạng | số nguyên cm, int16 | Phạm vi +/-327 m, đủ cho +/-120 m và còn chỗ mở rộng |
| Đi bộ, chạy | 1,4 và 3,2 m/s | Từ cổng tới giảng đường 138 m: 99 giây đi, 43 giây chạy |
| Bán kính nhân vật | 0,25 m | Cửa giảng đường mở còn 1,71 m, hai người qua được |
| Bậc bước lên được | 0,2 m | Bậc giảng đường 0,15 m |

## 2. Khu vực nội bộ

Khu vực chỉ dùng để tối ưu, người dùng không nhận ra ranh giới.

- Khu đất (4 zone): chia việc làm cảnh quan và nhóm tải tài sản.
- Vùng âm học: ngoài trời là 0, mỗi PHÒNG là một vùng, khai báo bằng hộp `acousticVolumes` trong `module.json` của tòa nhà (theo khoảng không trong phòng, không theo nền đất). Người có đầu nằm trong hộp thì thuộc vùng đó. Số thứ tự vùng do client và server cùng tính bằng cách xếp mã vùng theo bảng chữ cái, nên luôn khớp. Giọng nói qua tường giảm còn 15%.
- Vùng tải: tòa nhà cách người chơi dưới 60 m tải đủ nội thất, 60 đến 120 m chỉ vỏ nhà, xa hơn dùng khối đơn giản. Hủy tải ở mức cộng 15 m để không tải đi tải lại.

## 3. Nội dung thế giới lấy từ đâu

`campus/world.json` liệt kê vật thể và vị trí. Hiện có giảng đường với 160 ghế, bục, bảng (163 mục). Client đọc để vẽ, server đọc để biết ghế nào tồn tại và ở đâu. Hai bên dùng cùng một file nên không lệch nhau.

## 4. Va chạm và đi lại

- Dùng lại `Navigation.js` của Character Studio: vòng tròn va với hộp, trượt dọc vật cản, tìm đường A*. File này không phụ thuộc Three.js nên chạy được ở cả client và server.
- Cần thêm: độ cao mặt sàn theo hình chữ nhật (bậc giảng đường), chia ô lưới 8 m để chỉ xét hộp ở gần, và hộp đóng mở theo cửa.
- Mỗi tòa nhà khai báo `colliders`, `floors`, `acousticVolumes` trong `module.json`, đúng kiểu ở `design/world-schema.ts` (tọa độ của module, cửa đóng mới cản). Giảng đường hiện CHƯA có ba mục này; task T-0006 bổ sung.

## 5. Khởi đầu, giờ giấc

- Điểm vào: (0; 80), rải ngẫu nhiên trong bán kính 5 m, mặt nhìn về giảng đường.
- Giai đoạn đầu ánh sáng ban ngày cố định. Chu kỳ ngày đêm không thuộc phiên bản đầu.

## 6. Giới hạn

- Một phòng cho mọi người. Vượt 20 người thì báo "campus đã đầy" thay vì tạo campus thứ hai, để giữ đúng ý "một thế giới". Mở rộng xem `MULTIPLAYER_ARCHITECTURE.md` mục 8.
- Trạng thái vật thể mất khi server khởi động lại (cửa về trạng thái mở, ghế trống). Lưu bền chưa cần ở phiên bản đầu.
