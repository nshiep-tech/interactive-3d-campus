---
name: review-module
description: "Nghiệm thu độc lập một task đang ở REVIEW: gọi QA, đọc bằng chứng, chấp nhận hoặc trả lại để sửa."
argument-hint: "[T-0001]"
---

Nghiệm thu: $ARGUMENTS

Không nêu mã thì nghiệm thu mọi task đang ở REVIEW. Task chưa submit thì `node scripts/campus.mjs submit` trước.

1. Đọc `evidence` của task: có cảnh báo "file đổi ngoài phạm vi" thì làm rõ trước.
2. Gọi e02-qa, một lượt cho mỗi task (hai task nhỏ cùng loại có thể gộp một lượt). Prompt gồm: nguyên phiếu từ `campus.mjs brief`, revision hiện tại, workspace, tên file đánh giá cần ghi. Không kèm lời tự nhận xét của người làm, để QA không bị dẫn hướng.
3. Đọc file đánh giá. Tự kiểm chứng ít nhất một số đo quan trọng bằng lệnh. Lệch nhau thì yêu cầu QA kiểm lại.
4. `node scripts/campus.mjs review T-xxxx --file MASTER/reviews/T-xxxx.rN.json`.
   - Cảnh báo "không có lượt chạy của e02-qa": QA chưa chạy thật, quay lại bước 2.
   - APPROVED: chuyển sang tích hợp.
   - REVISION_REQUIRED: `start` rồi gửi lỗi cho Agent cũ. Hệ thống tự dừng khi quá số lần cho phép.
   - BLOCKED: trình người dùng mục vừa vào hàng chờ, nêu các lựa chọn.
5. Bạn không được tự viết file đánh giá, kể cả khi thấy kết quả rõ ràng đạt.
