# Chạy thử campus trên một máy

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

## 1. Chuẩn bị (một lần)

1. Cài Node.js 22.18 trở lên từ https://nodejs.org (bản LTS). Kiểm tra: `node -v`.
2. Giải nén dự án, mở cửa sổ lệnh tại thư mục đó.
3. Chạy `npm ci` để tải thư viện.

## 2. Chạy

| Muốn | Lệnh |
| --- | --- |
| Có voice (lần đầu tự tải LiveKit 1.14.1 từ GitHub, có đối chiếu mã SHA-256) | `npm start -- --tai-livekit` |
| Các lần sau | `npm start` |

Mở http://localhost:2567 trong HAI cửa sổ, đặt hai tên khác nhau. Từ cổng đi thẳng khoảng 140 m là tới giảng đường (giữ Shift để chạy, khoảng 45 giây). Muốn vào ngay trước cửa giảng đường thì đặt biến `CAMPUS_SPAWN=6,-56` trước khi chạy:

- Windows (Command Prompt): `set CAMPUS_SPAWN=6,-56` rồi `npm start`
- Linux, macOS: `CAMPUS_SPAWN=6,-56 npm start`

Muốn làm giảng viên: đặt thêm biến `HOST_CODE` với mã tự chọn, rồi nhập mã đó ở màn hình vào. Dừng: Ctrl+C.

Nên đeo tai nghe khi thử voice, vì hai cửa sổ trên cùng một máy sẽ hú nếu dùng loa ngoài.

## 3. Đã thử ở đâu

| Môi trường | Kết quả |
| --- | --- |
| Linux, Node 22.24, Chromium, đồ họa phần mềm | Đã chạy, 22/22 bài trong `tests/run.mjs` đạt |
| Windows 10 | CHƯA THỬ. Tường lửa có thể hỏi quyền cho livekit-server.exe |
| macOS | CHƯA THỬ. LiveKit cài bằng `brew install livekit`, rồi đặt `LIVEKIT_BIN` |
| Điện thoại thật, Safari | CHƯA THỬ |

## 4. Hai máy trong một mạng (M06 bước 2)

Trình duyệt chỉ cho dùng micro ở `localhost` hoặc trang HTTPS, nên máy thứ hai bắt buộc phải vào bằng HTTPS với chứng chỉ từ tổ chức tin cậy. Cần:

1. Một tên miền, tạo hai tên con (ví dụ campus và livekit) trỏ về địa chỉ IP trong mạng của máy chủ, như 192.168.1.20.
2. Chứng chỉ Let's Encrypt lấy bằng cách xác minh qua DNS, vì máy trong mạng không mở ra Internet.
3. Caddy đứng trước: tên campus chuyển tới 127.0.0.1:2567, tên livekit chuyển tới 127.0.0.1:7880.
4. Chạy LiveKit bằng file cấu hình riêng (không dùng `--dev`), `node_ip` là địa chỉ trong mạng, mở cổng UDP 50000 đến 50100 và TCP 7881.
5. Đặt `SESSION_SECRET`, `ALLOWED_ORIGINS`, `TRUST_PROXY=1` và các biến LiveKit theo `.env.example`, chạy `npm run build` rồi `node --env-file=.env server/index.ts`.

Phần này mới là hướng dẫn, chưa chạy thử vì chưa có tên miền. Có mua tên miền hay không là quyết định của chủ dự án.
