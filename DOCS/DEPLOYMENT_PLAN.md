# Kế hoạch triển khai

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Giai đoạn 1 không triển khai gì. Đây là thiết kế cho giai đoạn 2 trở đi.

## 1. Thành phần

| Thành phần | Chạy ở | Ghi chú |
| --- | --- | --- |
| Trang web và tài sản 3D | GitHub Pages | Tĩnh. Giới hạn: trang 1 GB, 100 GB mỗi tháng (mềm) |
| State server | Máy chủ của mình | Node, cổng nội bộ 2567 |
| LiveKit | Cùng máy chủ | Cổng nội bộ 7880, mở 7881/TCP và 7882/UDP |
| Caddy | Cùng máy chủ | Cổng 443, tự xin chứng chỉ, chuyển `/rt`, `/api`, `/livekit` |

GitHub Pages không chạy được WebSocket server hay SFU. Trang ở HTTPS nên server cũng phải có HTTPS, trình duyệt không cho gọi ws:// thường.

## 2. Phương án A: thử nội bộ, chi phí thấp nhất

A1. Một máy, hai trình duyệt (giai đoạn 2): mọi thứ ở localhost. Micro dùng được trên localhost không cần chứng chỉ. LiveKit có chế độ `--dev` và bản cho Windows. Dùng tai nghe vì hai trình duyệt chung một loa. Đủ cho hầu hết giai đoạn 2, nhưng thử tiếng vọng thật và iPhone cần máy thứ hai, tức A2 hoặc A3.

A2. Mạng LAN, nhiều máy: máy khác vào bằng địa chỉ 192.168.x.x thì trình duyệt CHẶN micro vì không phải HTTPS. Cần tên miền thật trỏ về IP trong mạng, chứng chỉ xin bằng cách xác nhận DNS. Chi phí chỉ là tên miền.

A3. Qua Internet không thuê máy: state server ở máy cá nhân qua Cloudflare Tunnel, voice dùng gói miễn phí LiveKit Cloud. Tunnel không chuyển UDP công khai nên không tự chạy SFU sau tunnel được. Tài liệu em đọc chưa nói rõ WebSocket của trình duyệt qua tunnel, cần thử.

Laptop 8 GB RAM của anh chạy được cả hai server cho 2 đến 5 người hay không: chưa đo, nhưng dự kiến được vì LiveKit chỉ chuyển tiếp âm thanh. Không nên vừa chạy server vừa làm client khi đo tải.

## 3. Phương án B: qua Internet, 20 người

Một VPS tại Việt Nam: 2 vCPU, 4 GB RAM, Ubuntu 24.04, một IPv4 riêng, cổng mạng từ 100 Mbps, mở được UDP. Đặt trong nước vì người dùng ở trong nước: độ trễ thấp, không phụ thuộc cáp quốc tế.

- Đủ băng thông: nặng nhất là voice 11,7 Mbps cộng trạng thái 1,0 Mbps (tính).
- CPU cho voice: LiveKit công bố một phòng 10 người nói, 3.000 người nghe dùng 80% máy 16 nhân, gửi khoảng 959.000 gói mỗi giây. Ta cần tối đa 8.000 gói mỗi giây. Suy theo tỷ lệ là khoảng 0,1 nhân; đây là ước lượng, M07 sẽ đo.

Hỏi nhà cung cấp trước khi thuê: có chặn UDP không, băng thông quốc tế bao nhiêu, có cho dùng thử không.

## 4. Quy trình phát hành

1. `npm test`, `npm run build`, quét khóa trong dist.
2. Chủ dự án duyệt.
3. Đưa server lên trước, giữ bản cũ để quay lại; client lên sau. Lệch phiên bản giao thức thì client nhắc tải lại.
4. Kiểm tra `/health`, hai người vào thử có voice.
5. Quay lại: chạy bản server trước, revert trang tĩnh. Mục tiêu dưới 10 phút.

## 5. Giám sát

`/health` gọi mỗi phút; ghi CPU, RAM, số người, thời gian bước p95, số lần nối lại. Trang giám sát chỉ mở qua SSH.
