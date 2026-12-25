---
name: stop-agents
description: "Dừng việc giao Agent và dừng các Agent đang chạy, giữ nguyên mọi file đã làm."
argument-hint: "[lý do]"
---

Người dùng yêu cầu dừng. Lý do: $ARGUMENTS

1. `node scripts/campus.mjs stop --reason "<lý do>"`. Từ lúc này hook chặn mọi lượt gọi Agent mới của dự án.
2. Dừng từng Agent đang chạy trong phiên này bằng TaskStop. Người dùng cũng có thể mở /tasks và dừng trực tiếp.
3. Với mỗi task IN_PROGRESS: `node scripts/campus.mjs block T-xxxx --reason "Người dùng dừng"`.
4. Không xóa, không hoàn tác file dở dang. Liệt kê chúng bằng `git status --short`.
5. Báo người dùng: đã dừng gì, file nào dở dang, cách chạy tiếp.

Chỉ chạy `node scripts/campus.mjs resume` khi người dùng nói rõ là tiếp tục. Lệnh này không dừng được phiên Claude Code ở cửa sổ khác.
