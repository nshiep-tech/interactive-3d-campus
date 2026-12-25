# Báo cáo dự án Interactive 3D Campus

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

## Tiến độ

- 25/12/2026: dựng hệ thống điều phối, bản đồ campus phiên bản đề xuất 0.1.0.
- 25/12/2026: T-0001 ghế giảng đường mặt gập, QA đạt ngay lần đầu, đã tích hợp và đăng ký tài sản `lecture-chair`. 424 tam giác, 34 KB, 0,568 x 0,860 x 0,522 m.

- 25/12/2026: phát hành nội bộ 0.1.0 vào main (A-001, A-002 đã duyệt).
- 25/12/2026: T-0002 giảng đường 160 chỗ, T-0003 bục giảng và bảng trắng; hai task chạy song song, QA đạt lần đầu; đã đặt 163 mục vào campus.
- 25/12/2026: T-0004 hồ sơ kiến trúc nhiều người chơi, giai đoạn 1. QA trả lại hai lần (22 lỗi, rồi 3 lỗi), đạt ở lần ba.

## Hạn chế

- Các lượt Agent tới nay chạy trong phiên trò chuyện, hook dự án không ghi được nên `qa_run_logged` là false.
- Chưa có runtime, nên chưa xem được campus trên trình duyệt.
- Ghế gồm 22 mesh rời; E01 cần gộp theo vật liệu, giữ riêng nhóm `seat_pivot`, trước khi nhân bản hàng trăm ghế.
- D01 chỉ được quay `seat_pivot` từ 0 đến -75 độ quanh trục X.

## Bước tiếp theo

1. Chủ dự án duyệt A-003 (kiến trúc và giai đoạn 2) và A-004 (bản đồ 0.2.0).
2. Giai đoạn 2: 14 task đã có trên Task Board, đang khóa sau A-003.
