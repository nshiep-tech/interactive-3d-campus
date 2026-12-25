# Giao thức mạng

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Định nghĩa đầy đủ bằng TypeScript: `design/protocol.ts` cùng `design/world-schema.ts` và `design/app-contract.ts` (đã qua kiểm tra kiểu với TypeScript 7.1.2). Tài liệu này giải thích cách dùng; khác nhau thì file .ts đúng.

## 1. Kênh

| Kênh | Đường | Dùng cho |
| --- | --- | --- |
| HTTPS | `/health`, `/api/*` | Phiên, token voice |
| WSS (Colyseus) | `/rt` | Trạng thái, input, chat, tương tác |
| WSS (LiveKit) | `/livekit` | Báo hiệu voice |
| WebRTC UDP 7882, dự phòng TCP 7881 | LiveKit | Âm thanh |

## 2. Vào campus

1. `POST /api/session` nhận `userId` và token.
2. Vào phòng `campus` với token và số phiên bản giao thức. Sai phiên bản: đóng với lý do, client nhắc tải lại trang.
3. Nhận trạng thái đủ, rồi các phần thay đổi 20 lần mỗi giây.
4. `POST /api/voice-token` và nối LiveKit, chạy song song, lỗi không ảnh hưởng bước 3.

## 3. Input

Mỗi 50 ms một `InputFrame`: `seq`, `dir`, `moving`, `run`. Đứng yên thì chỉ gửi một input dừng rồi thôi.

- Không có vị trí trong input. Client nói "tôi đi hướng này", server tính ra vị trí. Vì vậy không thể tự khai mình ở chỗ khác.
- `seq` quay vòng ở 65.536 (khoảng 55 phút); so sánh bằng `seqNewer`.
- Server nhận tối đa 22 input mỗi giây, dồn tối đa 10 để bù mạng chập chờn. Phần vượt bị bỏ, đây cũng là cách chặn tăng tốc: gửi dồn thế nào thì tốc độ trung bình trong 10 giây cũng không quá 3,7 m/s (chạy bình thường 3,2). Mức 22 thay vì 20 là để bù đồng hồ hai máy lệch nhau.

## 4. Message

Mọi message trừ input và voiceState có `reqId` và luôn được trả lời bằng `result`. Cột phải là phần đến thêm.

| Client gửi | Khi nào | Server trả |
| --- | --- | --- |
| input | 20 lần/giây khi di chuyển | Vị trí và `lastInput` trong trạng thái |
| interact | Bấm vật thể, chỉnh núm (`key`, `value`) | `rev` trong `result`; trạng thái vật thể mới |
| emote | Cử chỉ; có `to` là chào đích danh | `emote`, `emoteSeq` trong trạng thái; `greeted` cho người được chào |
| chat | Gửi tin | `chat` tới người nhận, kể cả người gửi |
| social, socialReply, leaveSocial | Đi cùng, nhóm | `socialRequest`, `socialUpdate` |
| voiceState | Bật tắt micro, đổi kiểu nói | `voice` trong trạng thái, `voiceAudience` |
| outfit | Đổi trang phục | Trong trạng thái |
| activity | Bắt đầu, tham gia, rời hoạt động | `activities` trong trạng thái |
| block | Chặn hoặc bỏ chặn | Server ngừng chuyển chat, lời mời, và loại khỏi `voiceAudience` hai chiều |
| hostAction | Giảng viên tắt tiếng, mời ra | Người bị tác động nhận `notice`; server gọi LiveKit |

Trạng thái dùng cho thứ "đang là" (vị trí, ghế có người); message dùng cho thứ "vừa xảy ra" (tin nhắn, lời mời).

## 5. Quy tắc

1. Mọi message có hàm kiểm tra ở server. Sai dạng thì bỏ và đếm; quá 20 lần trong 10 giây thì ngắt.
2. Không có `result` sau 3 giây thì giao diện báo lỗi, không tự gửi lại.
3. Thêm trường mới không đổi phiên bản; đổi nghĩa hoặc xóa trường thì tăng `PROTOCOL_VERSION`.
4. Chỉ N01 được sửa giao thức, và phải báo MASTER. Agent khác cần thêm thì gửi yêu cầu.

## 6. Lỗi

BAD_INPUT sai dạng; RATE_LIMIT gửi quá nhanh; TOO_FAR quá xa; OCCUPIED đã có người; STALE trạng thái vừa đổi; FORBIDDEN không có quyền; NOT_FOUND không tồn tại; EXPIRED lời mời hoặc phiên hết hạn; FULL nhóm đã đủ người.
