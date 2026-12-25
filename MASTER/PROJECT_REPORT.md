# Báo cáo dự án Interactive 3D Campus

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

## Tiến độ

- 25/12/2026: dựng hệ thống điều phối, bản đồ campus phiên bản đề xuất 0.1.0.
- 25/12/2026: T-0001 ghế giảng đường mặt gập, QA đạt ngay lần đầu, đã tích hợp và đăng ký tài sản `lecture-chair`. 424 tam giác, 34 KB, 0,568 x 0,860 x 0,522 m.

## Hạn chế

- Ghế chưa đặt vào `campus/world.json` vì chưa có giảng đường.
- Chưa có runtime, nên chưa xem được campus trên trình duyệt.
- Ghế gồm 22 mesh rời; E01 cần gộp theo vật liệu, giữ riêng nhóm `seat_pivot`, trước khi nhân bản hàng trăm ghế.
- D01 chỉ được quay `seat_pivot` từ 0 đến -75 độ quanh trục X.

## Bước tiếp theo

1. Chủ dự án duyệt mặt bằng (A-001).
2. E01 dựng runtime tối thiểu (sẽ xin phép cài three, vite, typescript).
3. B01 dựng giảng đường và khai báo điểm đặt ghế.
