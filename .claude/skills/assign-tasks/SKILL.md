---
name: assign-tasks
description: "Giao các task đã sẵn sàng cho Agent, song song khi được, thu kết quả và đưa sang kiểm tra. Dùng sau khi đã có task trên Task Board."
argument-hint: "[T-0001 ...]"
---

Giao việc cho: $ARGUMENTS

Không nêu mã task thì lấy các task SẴN SÀNG theo thứ tự ưu tiên dưới đây.

!`node scripts/campus.mjs ready`

## Các bước

1. Xem `git status --short`. Có thay đổi của người dùng chồng lên output_files của task thì hỏi trước, không ghi đè.
2. Chọn không quá số chỗ trống song song. Với mỗi task: `node scripts/campus.mjs start T-xxxx`. Bị từ chối thì đọc lý do và chọn task khác, không tìm cách lách.
3. Lấy phiếu: `node scripts/campus.mjs brief T-xxxx`.
4. Gọi các Agent trong cùng một lượt để chạy song song. Prompt gồm nguyên phiếu và tối đa vài dòng ngữ cảnh thật cần. Phiếu phải có mã T-xxxx, hook sẽ chặn nếu thiếu.
5. Dùng isolation "worktree" khi task đụng `src/`, cấu hình đóng gói hoặc cần build riêng. Tài sản ở thư mục riêng thì không cần. Dặn Agent trong worktree commit trước khi trả kết quả.
6. Khi một Agent trả về:
   - DONE: `node scripts/campus.mjs submit T-xxxx`, thêm `--root <đường dẫn worktree>` nếu có. Không đạt thì gửi lỗi cho đúng Agent đó bằng SendMessage, tối đa một lần, rồi submit lại.
   - BLOCKED: `node scripts/campus.mjs block T-xxxx --reason "<nguyên nhân>"` và xử lý theo mục "Khi có lỗi".
7. Task đã ở REVIEW thì chuyển sang skill review-module.
8. Còn task sẵn sàng thì lặp lại. Dừng khi hết task, khi có mục chờ duyệt chặn đường, hoặc khi một vòng không task nào tiến thêm.
