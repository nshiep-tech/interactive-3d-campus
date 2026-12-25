# Đặc tả tương tác

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Interaction Engine

Một engine cho mọi vật thể và mọi người. Vật thể chỉ khai báo dữ liệu, không có mã riêng.

Luồng: rê hoặc chạm, tìm vật thể, hiện gợi ý, bấm, gửi yêu cầu, server quyết định, mọi máy cập nhật.

- Raycast chỉ trên lớp tương tác, tối đa một lần mỗi khung hình. Ghế vẽ bằng InstancedMesh nên kết quả là chỉ số instance, tra ra mã vật thể.
- Mã vật thể = mã trong `world.json`, ví dụ `lecture-hall/ghe_h1_01`. Cửa thêm tên node: `lecture-hall#canh_cua_trai_1`.
- Phân biệt chạm và kéo camera: dưới 6 px và 300 ms là chạm.
- Bàn phím: phím E thực hiện hành động của vật thể gần nhất phía trước.

## 2. Các loại vật thể

| Loại | Hành động | Trạng thái | Quyền | Phiên bản |
| --- | --- | --- | --- | --- |
| seat | sit, stand | trống, có người | Một người | Giai đoạn 3 |
| door | open, close | đóng, mở | Mọi người trong tầm | Giai đoạn 4; trước đó cửa luôn mở (`initial: 'open'` trong `ACTION_MAP`), hình vẽ và va chạm đều theo trạng thái mở |
| sign | read | không đổi | Mọi người, xử lý tại máy mình | Giai đoạn 4 |
| board | use, release | trang đang chiếu | Chủ phòng | Giai đoạn 4 |
| computer | use, release | trống, đang dùng | Một người | Giai đoạn 4 |
| lab | use, set (kèm `key`, `value`), release | giá trị núm và nút trong `values` | Một người điều khiển, người khác xem | Giai đoạn 4 |

Người dựng tài sản ghi `toggle_seat`, `toggle_door`, `use_board`... trong `module.json`; bảng `ACTION_MAP` trong `design/world-schema.ts` đổi sang loại vật thể và hành động ở trên. Nội dung biển, máy tính nằm ở trường `content` của mục tương ứng trong `world.json`, là văn bản thuần. Biển, máy tính, thiết bị thí nghiệm mở bảng tương tác bên phải màn hình.

## 3. Server kiểm tra theo thứ tự

1. Đúng dạng, không quá 4 lần mỗi giây.
2. Vật thể tồn tại, hành động hợp lệ với loại đó. Sai: NOT_FOUND.
3. Khoảng cách không quá 2,5 m và cùng vùng (không ngồi ghế qua tường). Sai: TOO_FAR.
4. Quyền. Sai: FORBIDDEN.
5. `expectRev` khớp phiên bản hiện tại của vật thể (chưa ai chạm thì là 0). Lệch: STALE. Với `set`: có `key` hợp lệ, `value` trong khoảng khai báo, và người gửi đang giữ thiết bị.
6. Chưa có người khác giữ. Sai: OCCUPIED. Người đang giữ thì được stand, set, release.
7. Ghi trạng thái, tăng `rev`, trả kết quả.

## 4. Hai người cùng bấm một vật thể

Node xử lý từng message một, nên message tới trước được ghi trọn vẹn trước khi xét message sau. Người thứ hai nhận STALE hoặc OCCUPIED, giao diện báo "Ghế vừa có người ngồi". Không cần khóa thêm chừng nào hàm xử lý không có `await` ở giữa; đây là quy tắc bắt buộc khi viết mã.

Client KHÔNG dự đoán việc chiếm ghế: chỉ xoay người về phía ghế trong lúc chờ (thường dưới 200 ms), tránh cảnh ngồi xuống rồi bật dậy.

Trả vật thể khi: đứng lên, ra khỏi tầm 5 m, rời campus, hoặc rớt mạng quá 30 giây.

## 5. Tương tác giữa người với người

| Hành động | Điều kiện | Cách chạy |
| --- | --- | --- |
| Vẫy tay, gật đầu | Lúc nào cũng được, 6 lần mỗi 10 giây | `emote`, mọi người thấy |
| Chào một người | Trong 6 m | Gửi `emote` có `to`; xoay mặt về phía người đó rồi vẫy, người kia nhận `greeted` |
| Đi cùng | Trong 6 m, người kia đồng ý trong 20 giây | Máy người đi theo tự tìm đường, giữ cách 1,5 m; bấm phím di chuyển là thôi theo |
| Lập nhóm | Trong 6 m, đồng ý, tối đa 10 người | Có chat nhóm, thấy nhau trên bản đồ |
| Chặn | Lúc nào cũng được | Message `block`: không nghe, không thấy chat, không nhận lời mời của người đó; người đó cũng không nghe mình |

Đi cùng chạy ở máy người đi theo và vẫn gửi input bình thường, nên server không cần luật riêng.

## 6. Chat

| Loại | Ai nhận | Hiển thị |
| --- | --- | --- |
| Toàn campus | Mọi người | Khung chat |
| Ở gần | Trong 15 m, cùng vùng âm học | Khung chat và bong bóng 6 giây |
| Riêng | Một người | Khung chat, nhãn riêng |
| Nhóm | Thành viên | Khung chat, nhãn nhóm |

Người gửi nhận lại tin của mình có `to` để biết thuộc cuộc riêng nào. Tối đa 300 ký tự, 5 tin mỗi 10 giây. Bong bóng hiện 80 ký tự đầu. Server không lưu lịch sử ở phiên bản đầu: người vào sau không thấy tin cũ.

## 7. Kịch bản hoạt động

Kịch bản của D02 là dữ liệu trong `campus/scenarios/`, chỉ phát các lệnh có ở mục 2 và 5. Bộ thông dịch là mã thuần, SERVER nhập file của D02 và chạy nó: mỗi hoạt động là một mục `activities` (bước hiện tại, thành viên), nên mọi người thấy cùng một bước. Client gửi `activity` để bắt đầu, tham gia, rời. Chỉ host bắt đầu được hoạt động; người ở trong 15 m thì tham gia được. Ví dụ "Vào lớp": tới cửa, mở cửa, chọn ghế trống, ngồi, giảng viên ở bục chuyển sang kiểu giọng giảng bài.
