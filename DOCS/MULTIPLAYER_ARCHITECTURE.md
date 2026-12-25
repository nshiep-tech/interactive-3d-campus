# Kiến trúc nhiều người chơi

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Hợp đồng: `design/protocol.ts`.

## 1. Lựa chọn: Colyseus 0.18, server giữ quyền quyết định

| Tiêu chí | Colyseus | Nakama | WebSocket tự viết |
| --- | --- | --- | --- |
| Giấy phép | MIT | Apache 2.0 | Tùy mình |
| Ngôn ngữ | TypeScript, chung mã với client | Go, có thể mở rộng bằng TypeScript | TypeScript |
| Cần cơ sở dữ liệu | Không | Có (CockroachDB hoặc PostgreSQL) | Không |
| Đồng bộ phần thay đổi | Có sẵn (schema) | Tự viết trong match | Tự viết |
| Kết nối lại | Có sẵn | Tự viết phần giữ chỗ | Tự viết |
| Tài khoản, bạn bè, chat | Tự viết | Có sẵn | Tự viết |
| Hợp với 20 người, ngân sách thấp | Tốt nhất | Thừa chức năng, tốn RAM hơn | Rẻ nhưng tốn công |

- Ưu điểm quyết định: client và server cùng chạy một hàm di chuyển viết bằng TypeScript. Đây là điều kiện để dự đoán và đối chiếu khớp nhau.
- Nhược điểm: bản 0.18 còn mới (gói colyseus 0.18.12 ngày 07/11/2026). Phần netcode (`defineInput`, `setFixedTimestep`, `Predict`) mới có từ 0.18, em chưa chạy thử.
- Phương án thay thế: nếu `Predict` không ổn trong prototype, dùng message `input` thường và tự viết đối chiếu (thuật toán ở mục 4), vẫn trên Colyseus. Nếu Colyseus không ổn, protocol.ts không phụ thuộc thư viện nên đổi sang WebSocket thuần được.
- Khóa phiên bản chính xác trong package.json, không dùng dấu ^.

## 2. Thành phần

Mọi nơi dùng một loại mã người là `userId` (xem đầu `protocol.ts`); sessionId của Colyseus chỉ ở trong server.

Một tiến trình Node: HTTP (`/health`, `/api/session`, `/api/voice-token`) và phòng `campus`. LiveKit là tiến trình riêng. State server chết thì những người đang nói vẫn nghe nhau thêm được, và LiveKit chết thì thế giới vẫn chạy. Các module ghép với nhau qua `design/app-contract.ts`.

## 3. Vòng lặp

| Việc | Nhịp | Ghi chú |
| --- | --- | --- |
| Bước mô phỏng chung | 50 ms | Client và server cùng bước, cùng hàm `step()` |
| Gửi trạng thái | 50 ms | Chỉ phần thay đổi |
| Vẽ hình | theo màn hình | Nội suy giữa hai bước |
| Tính người nghe voice | 200 ms | Xem `VOICE_ARCHITECTURE.md` |

20 Hz là đủ cho tốc độ 3,2 m/s (mỗi bước 16 cm). Tăng lên 30 Hz làm lưu lượng tăng 1,5 lần mà mắt khó thấy khác vì đã nội suy.

## 4. Đồng bộ nhân vật

1. Dự đoán: bấm phím thì nhân vật của mình đi ngay, không chờ server. Client lưu các input chưa được xác nhận.
2. Server chạy đúng hàm đó với input nhận được, ghi vị trí và `lastInput`.
3. Đối chiếu: client lấy vị trí server, chạy lại các input mới hơn `lastInput`. Lệch dưới 1,5 m thì kéo dần trong 100 ms, lớn hơn thì đặt lại.
4. Người khác: vẽ trễ 120 ms so với giờ server, nội suy giữa hai trạng thái. 120 ms là hai nhịp gửi cộng 20 ms cho mạng dao động. Mất gói thì giữ nguyên hướng đi tối đa 250 ms rồi dừng.
5. Animation không truyền từng khung: chỉ truyền `move`, `emote`, `emoteSeq`. Mỗi máy tự phát clip. Tốc độ clip = tốc độ thật chia 1,214 (đi) hoặc 2,269 (chạy) để chân không trượt.

Không bao giờ truyền mesh, xương hay ma trận.

## 5. Vào, ra, rớt mạng

| Tình huống | Xử lý |
| --- | --- |
| Vào | Lấy phiên, vào phòng, nhận trạng thái đủ (đo được 1.659 byte cho 20 người), hiện nhân vật mờ dần trong 0,5 giây |
| Ra chủ động | Xóa ngay, trả ghế, rời nhóm |
| Rớt mạng | `connected = false`, nhân vật đứng yên và mờ 50%, giữ chỗ 30 giây, giữ ghế |
| Nối lại trong 30 giây | Về đúng vị trí, ghế, nhóm; bỏ mọi input cũ |
| Quá 30 giây | Như ra chủ động; vào lại từ cổng |
| Mở hai thẻ cùng trình duyệt | Hai thẻ gửi cùng `previousToken` nên ra cùng `userId`; thẻ mới thay thẻ cũ |
| Bị host mời ra | Đóng kết nối, `userId` đó không vào lại trong 10 phút |
| Server khởi động lại | Client tự thử lại tối đa 60 giây, vào lại từ cổng |

## 6. Lưu lượng

Đo bằng `design/encoding-benchmark.mjs` (schema 5.0.53, 25/12/2026): khoảng 13 byte cho mỗi người đang đi trong mỗi nhịp.

| Người cùng đi | Dữ liệu mỗi client | Cộng đầu gói (tính) | Server gửi ra (tính) |
| --- | --- | --- | --- |
| 20 | 41 kbps | 52 kbps | 1,0 Mbps |
| 50 | 101 kbps | 112 kbps | 5,6 Mbps |
| 100 | 202 kbps | 213 kbps | 21,3 Mbps |

## 7. Lọc theo vùng quan tâm

- 20 người: KHÔNG lọc trạng thái. 52 kbps mỗi máy là nhỏ, lọc chỉ thêm lỗi. Bản đồ và danh sách người chơi cũng cần biết vị trí mọi người.
- Từ 40 người: người trong 40 m nhận 20 lần/giây, xa hơn 4 lần/giây. Dự kiến dùng StateView của Colyseus; tài liệu bản 0.16 của họ cảnh báo StateView chưa tối ưu cho dữ liệu lớn, nên phải đo trước khi chọn.
- Voice thì lọc ngay từ đầu, vì mỗi luồng 73 kbps lớn hơn trạng thái của cả 20 người.

## 8. Đường lên 50 đến 100 người

1. Bật lọc theo vùng, đo CPU một tiến trình.
2. Tách voice sang máy riêng (100 người cần khoảng 59 Mbps ra).
3. Nếu một tiến trình không đủ: chia phòng theo khu đất, chuyển người qua ranh giới ngầm. Phức tạp hơn nhiều, chỉ làm khi số đo bắt buộc.

Chưa có số đo nào chứng minh một tiến trình chịu được 100 người.
