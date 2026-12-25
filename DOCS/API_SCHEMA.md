# API và mô hình dữ liệu

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Kiểu dữ liệu: `HttpApi`, `PlayerState`, `ObjectState` trong `design/protocol.ts`.

## 1. HTTP

### GET /health

```json
{ "ok": true, "protocol": 1, "players": 12, "voice": "up" }
```

### POST /api/session

```json
{ "displayName": "Nguyễn Văn A", "characterId": "nam-1", "outfit": 131586, "accessCode": "tùy cấu hình", "hostCode": "chỉ giảng viên", "previousToken": "token lần trước nếu có" }
```

Trả `{ userId, role, token, expiresAtMs, protocol }`. Token cũ còn đúng chữ ký và dưới 30 ngày thì giữ `userId`. Lỗi: 400 tên không hợp lệ, 403 sai mã vào, sai mã giảng viên hoặc đang bị mời ra, 429 quá 10 lần mỗi phút từ một IP (trừ IP trong `RATE_LIMIT_TRUSTED_IPS`), 503 campus đã đầy.

### POST /api/voice-token

Đầu mục `Authorization: Bearer <token>`. Trả `{ url, token, expiresAtMs }`. Lỗi: 401 phiên sai, 409 chưa ở trong campus, 503 voice đang tắt.

## 2. Người chơi

| Yêu cầu của anh | Trường | Ghi chú |
| --- | --- | --- |
| User ID | userId | Khách: ngẫu nhiên. Trình duyệt giữ token, lần sau gửi làm `previousToken`; không nhận `userId` trần vì ai cũng khai được |
| Session ID | sessionId của Colyseus | Mỗi lần kết nối một mã, chỉ server giữ. Khóa của `players` là userId |
| Display name | displayName | 2 đến 24 ký tự, chuẩn hóa NFC |
| Character ID | characterId | Trong danh sách cho phép |
| Avatar configuration | outfit | 4 màu (áo, quần hoặc váy, tóc, giày), mỗi màu chọn trong bảng 256 |
| Position | x, y, z | cm |
| Rotation | yaw | 256 mức, mỗi mức 1,4 độ |
| Movement state | move | Đứng, đi, chạy, ngồi |
| Animation state | emote, emoteSeq | |
| Voice state | voice, voiceProfile | |

## 3. Token phiên

JWT ký HS256, khóa chỉ ở server: `sub` (userId), `role`, `name`, `characterId`, `outfit`, `iat`, `exp` (12 giờ), `kind: "guest"`. Phòng tạo nhân vật từ token này nên client không phải gửi lại lựa chọn.

## 4. Thêm tài khoản chính thức sau này

Phòng campus chỉ tin token, không biết người dùng đăng nhập kiểu gì. Khi có tài khoản: thêm `POST /api/login` phát token cùng dạng với `kind: "account"`, thêm bảng `users(id, email, display_name, role, character_id, outfit, created_at)` trong SQLite hoặc PostgreSQL. Phòng, giao thức và client không phải đổi. Khách nâng cấp thành tài khoản giữ nguyên `userId`.

Email trường và SSO: chưa khảo sát.

## 5. Vai trò

- guest: mặc định.
- host: giảng viên, vào bằng `hostCode` riêng. Được tắt tiếng người khác, mời ra (`hostAction`), dùng kiểu giọng giảng bài ở mọi nơi, điều khiển bảng.
