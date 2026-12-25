# Prototype giai đoạn 2: đã làm gì, khác bản thiết kế ở đâu

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên. Ngày 25/12/2026.

## 1. Đã chạy được

Hai người, hai trình duyệt, một máy: vào campus, thấy nhau, đi từ sân qua cửa vào giảng đường 160 ghế, chat cả campus và ở gần, nói chuyện to nhỏ và trái phải theo khoảng cách. Cách chạy: `deploy/CHAY_THU.md`.

## 2. Khác bản thiết kế và vì sao

| Thiết kế | Thực tế | Lý do |
| --- | --- | --- |
| Gói `colyseus` | `@colyseus/core` và `@colyseus/ws-transport` | Gói gộp kéo theo thư viện có lỗ hổng; tách ra thì `npm audit` không còn lỗi |
| Thử `Predict` của Colyseus trước | Tự viết dự đoán và đối chiếu (`src/net/predict.ts`) | Xem mục 3 |
| Nhân vật từ Character Studio | Hai nhân vật Rocketbox gốc (MIT) | Không dùng khuôn mặt lấy màu từ ảnh mẫu khi campus sẽ công khai |
| Mỗi nhân vật một vật liệu | Ba vật liệu (thân, đầu, tóc), chưa gộp atlas | 20 người có thể tới 60 lệnh vẽ thay vì 32; phải đo ở giai đoạn 3 |
| Đổi bốn màu trang phục | Một màu nhận biết: vòng dưới chân và màu tên | Đổi màu áo cần tách vùng trên ảnh vật liệu, để giai đoạn sau |
| Phông Be Vietnam Pro | Dùng nếu máy có, không thì phông hệ thống | Chưa đưa file phông vào kho |
| Cử chỉ gật đầu, cử động miệng | Chưa có. Đang nói thì nhân vật cử động tay | Để giai đoạn sau |

## 3. Kết luận về `Predict`

Không dùng. Đây là kết luận từ việc ĐỌC mã nguồn và kiểu dữ liệu của bản 0.18, chưa chạy thử: `Predict` cần `defineInput` ở phòng, khi đó thư viện thay định dạng gói input và gắn thêm mốc thời gian vào gói server, tức là đổi giao thức đã duyệt và buộc chặt vào bản 0.18 còn mới. Bản tự viết dài khoảng 50 dòng, dùng chung hàm `step()` với server và đã đo: trễ khứ hồi 150 ms, 3% gói đến muộn thì nhân vật mình phản hồi ngay, 0 lần phải chỉnh, dừng lệch 0,3 cm (`src/net/net.test.ts`). Người khác có lúc nhảy 0,4 đến 0,9 m khi gói đến muộn hơn bộ đệm 120 ms, dưới ngưỡng 1,5 m.

## 4. Voice

Ba cách phát đều có tiếng hai chiều. Âm lượng đo khớp công thức trong 10%, người ngoài danh sách không nhận được luồng, LiveKit chết thì campus vẫn chạy và tự nối lại (`src/voice/spike/results/check.json`). TIẾNG VỌNG CHƯA KIỂM ĐƯỢC: cần người thật theo `tests/PHIEU_THU_VOICE_M06.md`.

## 5. Chưa xác minh

- Tiếng vọng, độ dễ nghe của giọng người thật, độ trễ voice giữa hai máy.
- FPS trên máy có GPU và trên điện thoại. Môi trường thử không có GPU, chỉ vẽ được vài khung hình mỗi giây.
- Windows, macOS, Edge, Cốc Cốc, Firefox, Safari, điện thoại thật.
- Hai máy qua mạng thật, HTTPS, và từ 3 người trở lên cùng nói. Phòng 20 người mới kiểm phần vào phòng, chưa kiểm tải.

## 6. Giới hạn đã biết

- Chưa có tài khoản nên người bị mời ra có thể mở phiên mới với mã khác. Muốn chặn hẳn: đổi mã vào campus, hoặc làm tài khoản ở giai đoạn sau.
- Người bị tắt tiếng dùng bản client bị sửa có thể phát lại tối đa khoảng 3 giây trước khi server bỏ quyền lần nữa.
- Server campus khởi động lại mà LiveKit vẫn chạy: voice gián đoạn tới khi mọi người vào lại (đọc mã, chưa chạy thử). LiveKit tắt lâu thì mất khoảng một phút mới tự nối lại.
- Gói tin hỏng làm nhật ký in dài; server không sập.

## 7. Ngoài phạm vi giai đoạn 2

Ngồi ghế, đóng mở cửa, dùng bảng, bản đồ nhỏ, đi cùng, nhóm: giai đoạn 3 và 4. Mặt đất hiện là mặt tạm vẽ theo bản đồ 0.2.0.
