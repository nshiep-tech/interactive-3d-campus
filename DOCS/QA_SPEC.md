# Tiêu chuẩn kiểm thử và nghiệm thu

## 1. Hai tầng kiểm tra

- Tầng 1, script, không tốn token: `campus.mjs submit` cho từng task, `check.mjs` cho toàn dự án.
- Tầng 2, E02: những gì script không đánh giá được, và kiểm tra lại số đo của người làm.

## 2. Script kiểm tra những gì

| Nhóm | Nội dung |
| --- | --- |
| Cấu trúc | File bắt buộc tồn tại và không rỗng |
| JSON | Mọi file JSON đọc được |
| Agent, Skill | Đủ file, frontmatter đúng, khớp danh sách lãnh thổ |
| Bản đồ | Zone phủ kín, không chồng; điểm nối đúng biên; nền nhà trong zone |
| Task | Đủ trường, không trùng mã, phụ thuộc tồn tại, không vòng, không trùng file, đã duyệt thì có bằng chứng |
| Tài sản 3D | GLB đúng chuẩn, chỉ số và tọa độ hợp lệ, mặt hướng ra ngoài, đáy ở y = 0, đúng tâm, kích thước khớp hồ sơ, trong ngân sách, node tương tác tồn tại |
| Thế giới | Sổ tài sản không trùng, file tồn tại, mọi tham chiếu đúng, trong biên campus, tổng tam giác trong ngân sách |
| Mã nguồn | `npm run test`, `npm run build` khi có package.json và dùng `--full` |

## 3. QA kiểm tra thêm

- Tài sản: khối lơ lửng, mặt trùng khít, trục quay của phần động, kích thước phù hợp người dùng.
- Kiến trúc: đi lại thông suốt, cửa và bậc đúng kích thước, nằm trong nền nhà.
- Cảnh quan: ghép khớp điểm nối, không đè nền nhà.
- Tương tác: chuột, chạm, bàn phím; gọi lặp; hủy giữa chừng.
- Kịch bản: không có trạng thái cụt, tạm dừng và chạy tiếp đúng.
- Runtime: tải lần đầu, khung hình trên giây khi có trình duyệt để đo. Không đo được thì ghi "chưa đo".

## 4. Mức độ lỗi

| Mức | Ví dụ | Kết luận |
| --- | --- | --- |
| Nghiêm trọng | GLB không mở được, sai đơn vị, build lỗi | FAIL |
| Lớn | Tiêu chí không đạt, trục quay sai, xuyên khối rõ | FAIL |
| Nhỏ | Màu hơi lệch, thiếu một chi tiết trang trí | PASS, ghi recommendation |

## 5. Hồ sơ nghiệm thu

Mỗi file trong `MASTER/reviews/` có: completed, output_files, criteria (đạt hay chưa và bằng chứng), test_results (lệnh và mã thoát), open_issues, verdict, recommendation. MASTER kiểm chứng lại ít nhất một số đo trước khi chốt.

`qa_run_logged` trong review_result cho biết hook có ghi nhận một lượt chạy QA sau khi nộp hay không. Giá trị false nghĩa là chưa có dấu vết QA chạy thật, cần xem lại.
