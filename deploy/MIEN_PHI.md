# Đưa campus lên mạng miễn phí

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Ba phần: GitHub Pages chứa trang web, Render chạy máy chủ campus, LiveKit Cloud lo voice. Giới hạn miễn phí tra ngày 25/12/2026, có thể thay đổi. Phần Render và LiveKit Cloud CHƯA chạy thật, mới thử bằng cấu hình tương tự trên một máy.

## Bước 1. Trang web (GitHub Pages)

1. Trong kho GitHub: Settings, Pages, mục Source chọn "GitHub Actions".
2. Tab Actions, chọn "Dua trang len GitHub Pages", bấm Run workflow nếu chưa tự chạy.
3. Trang ở https://nshiep-tech.github.io/interactive-3d-campus/ . Khi chưa có máy chủ thì trang ở chế độ tham quan một mình.

## Bước 2. Voice (LiveKit Cloud)

1. Tạo tài khoản ở https://cloud.livekit.io , gói Build (0 đồng), tạo một project.
2. Trong Settings, API Keys, tạo khóa. Giữ lại ba giá trị: địa chỉ wss://..., API Key, API Secret. Không gửi cho ai, không dán vào chat, không đưa lên GitHub.

Gói này có 5.000 phút mỗi tháng, tính theo từng người đang nối voice: 5 người khoảng 16 giờ, 20 người khoảng 4 giờ. Hết phút thì voice dừng, đi lại và chat vẫn chạy.

## Bước 3. Máy chủ (Render)

1. Tạo tài khoản ở https://render.com bằng GitHub.
2. New, Blueprint, chọn kho interactive-3d-campus. Render đọc `render.yaml` và hỏi các giá trị:

| Ô | Điền |
| --- | --- |
| ACCESS_CODE | Mã vào campus, tự đặt. Nên có, để người lạ không dùng hết phút voice |
| HOST_CODE | Mã giảng viên, tự đặt, khác mã trên |
| LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET | Ba giá trị ở bước 2 |

3. Chờ dựng xong, mở địa chỉ Render cấp, thêm `/health` ở cuối. Thấy `"ok":true` và `"voice":"up"` là được.

## Bước 4. Nối trang với máy chủ

Trên GitHub, sửa file `public/config.json` thành `{ "server": "https://dia-chi-render-cap.onrender.com" }` rồi Commit. Vài phút sau trang tự cập nhật thành bản nhiều người.

Máy chủ miễn phí ngủ sau 15 phút vắng khách. Người đầu tiên vào sẽ thấy "Đang đánh thức máy chủ", chờ khoảng một phút. Trước giờ dạy nên mở trang sớm vài phút.
