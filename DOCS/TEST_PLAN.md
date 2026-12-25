# Kế hoạch kiểm thử

Trạng thái: ĐÃ DUYỆT (A-003), ngày 25/12/2026. M01, M02, M08, M09, M11 đã chạy ở giai đoạn 2 (kết quả thô trong `tests/results/`); các bài còn lại CHƯA chạy. Các ngưỡng là MỤC TIÊU, không phải kết quả.

## 1. Mười ba bài bắt buộc

| Mã | Bài | Cách làm | Đạt khi | Giai đoạn |
| --- | --- | --- | --- | --- |
| M01 | Một người đăng nhập | Playwright | Vào campus dưới 15 giây ở mạng 20 Mbps, không lỗi console | 2 |
| M02 | Hai người thấy nhau | 2 trình duyệt | Mỗi bên thấy bên kia dưới 1 giây sau khi vào | 2 |
| M03 | 5 người di chuyển | 5 client tự động đi 5 phút | Sai lệch vị trí khi dừng dưới 5 cm, không giật quá 1,5 m | 3 |
| M04 | 20 người đăng nhập | 20 client trong 30 giây, IP máy tạo tải nằm trong `RATE_LIMIT_TRUSTED_IPS` | Đủ 20, người thứ 21 nhận báo đầy | 3 |
| M05 | 20 người di chuyển | 20 client, 30 phút | Bước server p95 dưới 10 ms, mỗi client dưới 80 kbps, bộ nhớ không tăng quá 10% | 3 |
| M06 | Hai người voice | Bước 1: hai trình duyệt trên một máy, tai nghe. Bước 2: 2 máy thật qua HTTPS, có và không tai nghe | Độ trễ dưới 300 ms, không vọng | 2 |
| M07 | Nhiều người voice một chỗ | 12 người trong 10 m, 5 người nói | Nghe đúng tối đa 8 luồng, không rè, CPU client dưới 50% | 3 |
| M08 | Đi xa thì nhỏ dần | Đo âm lượng ở 2, 5, 10, 15 m | Khớp công thức trong 10%, 15 m im, hủy đăng ký sau 22 m | 2 |
| M09 | Tắt micro | Bấm M khi đang nói; thả phím nói | Bên kia im dưới 300 ms, không còn âm thanh gửi đi; bấm M thì đèn micro tắt | 2 |
| M10 | Mất mạng và nối lại | Ngắt mạng 10 giây và 40 giây | 10 giây: về đúng chỗ và ghế. 40 giây: vào lại từ cổng | 3 |
| M11 | Một người rời | Bấm rời; đóng thẻ | Bấm rời: biến mất ngay ở máy khác và khỏi phòng voice. Đóng thẻ: biến mất sau 30 giây. Ghế được trả (phần ghế kiểm từ giai đoạn 3) | 2 |
| M12 | Hai người một vật thể | 2 client bấm cùng ghế trong 10 ms, 200 lần | Luôn đúng một người ngồi được | 3 |
| M13 | CPU, RAM, FPS, băng thông | Ghi trong M05 và M07 | Laptop đồ họa tích hợp từ 30 FPS, điện thoại từ 25 FPS | 3 |

## 2. Kiểm thử thêm

- Hàm thuần (chạy bằng Node, mỗi lần sửa mã): `step()`, `voiceGain`, `seqNewer`, kiểm tra message, va chạm.
- Giống nhau giữa hai phía: cùng 10.000 input ngẫu nhiên, client và server ra vị trí giống nhau từng cm.
- Mạng xấu: trễ 150 ms, dao động 50 ms, mất 3% gói (`tc netem`).
- Voice chết riêng: tắt LiveKit khi 5 người đang đi, thế giới phải chạy tiếp.
- Bảo mật: từng dòng trong bảng mục 2 của `SECURITY_SPEC.md`.
- Trình duyệt: Chrome, Edge, Cốc Cốc, Firefox, Safari trên iPhone. Riêng iPhone phải thử máy thật.

## 3. Công cụ

@colyseus/loadtest cho client tự động (MIT), lệnh `lk load-test` của LiveKit cho tải voice, Playwright với micro giả cho tự động hóa, chrome://webrtc-internals để xem gói. Máy tạo tải phải khác máy chạy server.

M06 bước 2 cần HTTPS cho máy thứ hai: tên miền trỏ về IP trong mạng (DEPLOYMENT_PLAN A2). S01 chuẩn bị hướng dẫn trong T-0017; chủ dự án quyết định có mua tên miền không. Không mua thì M06 chỉ xong bước 1 và ghi rõ như vậy.

## 4. Người thật

Trước khi qua giai đoạn 4 cần một buổi 20 người thật trong 30 phút. Client tự động không phát hiện được tiếng vọng, chóng mặt hay lúng túng khi dùng.

## 5. Ghi kết quả

Mỗi lần chạy ghi ngày giờ GMT+7, commit, máy, mạng, số đo và file thô vào `tests/results/`. Không có file thô thì không được ghi là đạt.
