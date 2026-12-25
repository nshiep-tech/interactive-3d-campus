# Interactive 3D Campus

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Hệ thống nhiều Agent để xây campus đại học 3D. Anh chỉ nói chuyện với MASTER, MASTER tự chia việc, gọi chuyên gia, cho kiểm tra độc lập và tích hợp.

## Xem campus

- Chạy trên một máy: `deploy/CHAY_THU.md`
- Đưa lên mạng miễn phí: `deploy/MIEN_PHI.md`

## Cần có

- Claude Code (đã kiểm thử với 2.1.358), đăng nhập bằng gói đang dùng
- Git (trên Windows cài Git for Windows, có kèm Git Bash). Đặt tên một lần: `git config --global user.name "..."` và `git config --global user.email "..."`
- Node.js 20 trở lên; từ giai đoạn 2 cần 22.18 trở lên để chạy thẳng file .ts

## Bắt đầu

1. Giải nén, mở terminal trong thư mục này.
2. Chạy `node scripts/check.mjs`, phải thấy "đạt 7/7 nhóm".
3. Chạy `claude`, chọn tin cậy thư mục. Phiên mở ra chính là MASTER.
4. Giao việc bằng lời, ví dụ: "Làm bàn học đôi cho phòng học".

## Lệnh có sẵn

| Lệnh | Dùng khi |
| --- | --- |
| /build-module | Muốn có trọn gói một tài sản hoặc tính năng |
| /plan-campus | Việc lớn, cần xem kế hoạch trước |
| /assign-tasks | Chạy các task đang sẵn sàng |
| /review-module | Nghiệm thu lại một task |
| /integrate-world | Đưa module đã duyệt vào campus |
| /release-campus | Chuẩn bị đưa lên main hoặc publish |
| /status | Xem tình trạng, mục chờ duyệt, token |
| /stop-agents | Dừng giao việc và dừng Agent |

Không cần nhớ lệnh: nói bằng tiếng Việt bình thường thì MASTER tự chọn quy trình.

Chi tiết và kết quả chạy thử: `MASTER/MULTI_AGENT_IMPLEMENTATION_REPORT.md`.
