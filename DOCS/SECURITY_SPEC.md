# Đặc tả bảo mật

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Nguyên tắc

Client là của người dùng, có thể bị sửa. Server không tin gì ngoài ý định: hướng đi, nút bấm, chữ gõ.

## 2. Mối nguy và cách chặn

| Mối nguy | Cách chặn | Kiểm thử |
| --- | --- | --- |
| Giả vị trí, đi xuyên tường | Input không có vị trí; server tự tính có va chạm | Gửi input giả bằng script |
| Tăng tốc bằng cách gửi dồn | Tối đa 22 input/giây, dồn 10 | Gửi 200 input/giây, trung bình 10 giây không quá 3,7 m/s |
| Tương tác từ xa | Kiểm tra 2,5 m và cùng vùng ở server | Bấm ghế cách 10 m |
| Spam chat, cử chỉ | Giới hạn theo người | Gửi 50 tin liên tục |
| Chèn mã vào tên, chat | `cleanText` ở server; client chỉ dùng textContent, không innerHTML | Tên có thẻ script |
| Ký tự ẩn, đảo chiều chữ | `cleanText` loại bỏ | Tên có U+202E |
| Giả làm người khác | userId lấy từ token đã ký, không lấy từ message | Sửa token |
| Nghe lén người ở xa | Khóa đăng ký trước khi phát luồng đầu; người nói giới hạn người nghe; token voice 10 phút | Client tự đăng ký mọi luồng |
| Lộ khóa | Khóa LiveKit và JWT chỉ trong biến môi trường server | Quét dist tìm khóa trước mỗi lần phát hành |
| Trang lạ gọi API | CORS và kiểm tra Origin theo danh sách | Gọi từ tên miền khác |
| Người lạ vào phá | Mã vào campus (`accessCode`); host mời ra, `userId` bị chặn 10 phút và bị đưa khỏi phòng voice | Vào không có mã; khách gửi `hostAction` |
| Làm đầy campus | 10 phiên/phút/IP, tối đa 20 người | Mở 50 kết nối |

Giới hạn của việc mời ra: xóa dữ liệu trình duyệt là có `userId` mới. Không chặn theo IP vì cả lớp chung IP. Bị phá lại thì host đổi `accessCode`.

Cả lớp có thể dùng chung một IP của trường. Vì vậy giới hạn theo IP chỉ áp cho việc TẠO phiên, và nới cho IP trong biến môi trường `RATE_LIMIT_TRUSTED_IPS` (IP của trường, máy tạo tải khi kiểm thử).

## 3. Micro và ghi âm

- Micro chỉ mở sau khi người dùng bấm nút và trình duyệt cho phép.
- Tắt micro là dừng hẳn micro. Thả phím nói là mute luồng: không gửi âm thanh. Cả hai không phải chỉ hạ âm lượng.
- Không có chức năng ghi âm, không cài Egress. Không thể ngăn người khác tự quay màn hình; giao diện nói rõ điều này khi bật micro lần đầu.
- Trình duyệt chỉ cho dùng micro trên HTTPS hoặc localhost.

## 4. Dữ liệu cá nhân

Lưu: tên hiển thị trong bộ nhớ khi đang chơi; nhật ký kỹ thuật (giờ, mã phiên, lỗi) 7 ngày, không có nội dung chat. Không lưu âm thanh, không lưu chat. Trước khi mở cho sinh viên cần rà soát theo quy định về bảo vệ dữ liệu cá nhân của Việt Nam; em chưa làm bước pháp lý này.

## 5. Vận hành

Khóa phiên bản thư viện, `npm audit` trước phát hành, SSH bằng khóa, tường lửa chỉ mở 443, 80, 7881/TCP, 7882/UDP và cổng SSH (giới hạn theo IP của anh nếu có IP cố định). Mở SSH trước khi bật tường lửa để không tự khóa mình. Trang giám sát của Colyseus không mở ra Internet.
