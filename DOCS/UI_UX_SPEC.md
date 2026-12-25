# Giao diện và trải nghiệm

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Nguyên tắc

- Thế giới 3D chiếm toàn màn hình. HUD thường trực không quá 12% diện tích.
- Nền sáng, chữ tối. Một màu nhấn xanh #23527C; đỏ #C0392B chỉ dùng cho micro đang mở và lỗi.
- Mỗi lúc chỉ mở một bảng lớn. Bấm ra ngoài hoặc Esc để đóng.
- Phông Be Vietnam Pro (giấy phép OFL, đã dùng ở Character Studio), cỡ chữ tối thiểu 14 px, ô nhập 16 px để Safari không tự phóng to.
- Đầu trang: "NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên". Ở màn hình vào thì hiện đủ; trong campus thu thành một dòng nhỏ.

## 2. Màn hình vào

Một trang, ba bước nhìn thấy cùng lúc: chọn nhân vật (xem trước 3D xoay được), màu trang phục, tên hiển thị. Một nút "Vào campus". Micro KHÔNG hỏi ở đây. Tài sản tải ngầm trong lúc chọn.

## 3. HUD máy tính

| Vị trí | Thành phần |
| --- | --- |
| Trên trái | Tên dự án, số người trực tuyến (bấm mở danh sách) |
| Trên phải | Bản đồ nhỏ 140 px, nút cài đặt |
| Dưới trái | 3 tin chat gần nhất, tự mờ sau 8 giây; bấm Enter để mở khung chat |
| Dưới giữa | Micro, kiểu nói, cử chỉ |
| Giữa màn hình | Gợi ý hành động gần vật thể: "E: Ngồi xuống" |
| Bên phải, khi cần | Bảng tương tác, rộng 360 px |

## 4. Điện thoại

- Ngang: cần điều khiển ảo bên trái, kéo phải để xoay camera, chạm vật thể để tương tác. Dọc vẫn dùng được, HUD gom thành một hàng dưới.
- Nút tối thiểu 44 px, chừa vùng an toàn của iPhone.
- Khung chat mở thì đẩy lên trên bàn phím.

## 5. Phím

WASD hoặc mũi tên đi; Shift chạy; chuột phải kéo xoay camera; E tương tác; Enter chat; giữ V để nói; M bật tắt micro; B bản đồ; 1 đến 3 cử chỉ. Đang gõ chat thì phím di chuyển bị tắt. Đổi được phím trong cài đặt.

## 6. Voice

| Trạng thái micro | Hiển thị |
| --- | --- |
| Chưa bật | Biểu tượng gạch chéo, chữ "Bật micro" |
| Đang chờ quyền | Vòng quay, chữ "Cho phép trong trình duyệt" |
| Mở | Nền đỏ nhạt, vạch âm lượng nhảy theo giọng |
| Tắt tạm | Biểu tượng gạch chéo màu xám |
| Mất kết nối | Biểu tượng cảnh báo, chữ "Đang nối lại voice" |

Mặc định là giữ phím để nói; chuyển sang mở liên tục trong cài đặt. Trên điện thoại bấm một lần để mở, một lần để tắt. Trên đầu người đang nói có vòng sóng; tên và bong bóng chat cũng ở đó, vẽ bằng HTML qua `Ui.overhead`. Bấm vào một người: âm lượng riêng, tắt tiếng, chào, đi cùng, nhắn riêng, chặn.

## 7. Các bảng

Danh sách người chơi (tên, khoảng cách, micro, tắt tiếng), chat (4 thẻ: campus, ở gần, nhóm, riêng), bản đồ lớn (vị trí mọi người, tên các nơi, bấm để tự đi tới), nhân vật, cài đặt (âm thanh, tầm nghe, chất lượng hình 3 mức, phím).

Bảng tương tác dùng chung cho mọi vật thể: biển (tiêu đề, nội dung), máy tính (nội dung giảng viên đặt, nút thôi dùng), thiết bị thí nghiệm (mỗi núm một thanh trượt có đơn vị; người không giữ thiết bị thấy giá trị nhưng không chỉnh được). Trên điện thoại bảng trượt từ dưới lên, cao tối đa nửa màn hình. Đi ra khỏi tầm 5 m thì bảng tự đóng.

## 8. Trạng thái phải thiết kế

Đang tải (theo phần trăm thật), campus đã đầy, sai mã vào, mất kết nối (thế giới mờ đi, đếm giây), phiên bản cũ, WebGL không có, bị mời ra, không có ai trực tuyến.

## 9. Dễ tiếp cận

Tương phản chữ từ 4,5:1, đi hết giao diện bằng Tab, tôn trọng cài đặt giảm chuyển động, chat thay thế được voice cho người không nghe hoặc không nói.
