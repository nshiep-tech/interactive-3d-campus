# Phiếu thử voice M06 (người thật)

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Bài tự động không nghe được tiếng vọng và không biết giọng người có dễ nghe không, nên cần hai người thử khoảng 15 phút.

## Bước 1. Một máy, hai cửa sổ, đeo tai nghe

1. Chạy theo `deploy/CHAY_THU.md`, mở hai cửa sổ, vào hai tên khác nhau, bật micro ở một cửa sổ. Trên máy tính mặc định phải GIỮ PHÍM V mới có tiếng; vào Cài đặt, chọn Cách nói: Mở liên tục để khỏi giữ.
2. Nói "một, hai, ba". Cửa sổ kia có nghe rõ không? Đi ra xa rồi lại gần, có nhỏ dần rồi to lên không?
3. Quay camera: tiếng có chuyển từ tai này sang tai kia không?

## Bước 2. Hai máy, loa ngoài (cần HTTPS, xem mục 4 của `deploy/CHAY_THU.md`)

Làm lại lần lượt với ba cách phát, bằng cách thêm vào cuối địa chỉ: `?voice=webaudio`, `?voice=loopback`, `?voice=element`. Cả hai máy chọn Mở liên tục trong Cài đặt rồi bật micro (nút phải ghi "Đang mở micro"), nếu không kết quả "không vọng" là sai. Người A nói, A lắng nghe xem có nghe lại chính giọng mình từ máy B không.

| Trình duyệt | webaudio: có vọng? | loopback: có vọng? | element: có vọng? | Nghe rõ? Rè? | Trễ thấy khó chịu? |
| --- | --- | --- | --- | --- | --- |
| Chrome | | | | | |
| Edge | | | | | |
| Cốc Cốc | | | | | |
| Safari iPhone | | | | | |

Đo trễ: hai máy đặt cạnh nhau, dùng điện thoại quay phim lúc A vỗ tay một cái, đếm khoảng cách giữa tiếng vỗ thật và tiếng phát ra ở máy B. Đạt khi dưới 300 ms.

## Kết luận

- Ngày thử, người thử, máy:
- Cách phát chọn:
- Đạt hay chưa đạt, vì sao:

Đang dùng mặc định `webaudio` vì có trái phải và độ trễ thấp nhất. Có vọng thì chuyển sang `loopback`. Đây là đề xuất, CHƯA có người thật xác minh.
