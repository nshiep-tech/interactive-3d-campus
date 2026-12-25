---
name: integrate-world
description: "Đưa các module đã APPROVED vào nhánh integration, đăng ký tài sản, đặt vào campus và kiểm tra toàn cục."
argument-hint: "[T-0001 ...]"
---

Tích hợp: $ARGUMENTS

Không nêu mã thì tích hợp mọi task APPROVED, theo thứ tự phụ thuộc.

1. Kiểm tra: `git branch --show-current` phải là integration, `git status --short` không có thay đổi lạ của người dùng trong vùng sắp đụng tới.
2. Task làm trong worktree: `git merge --no-ff <nhánh worktree> -m "T-xxxx: <tên>"`. Có xung đột thì `git merge --abort`, đánh dấu và giao lại cho chủ file; không tự chọn bừa một phía.
3. `node scripts/campus.mjs integrate T-xxxx`. Lệnh so mã băm với bản QA đã duyệt và ghi sổ tài sản.
4. Đặt vào campus khi module có vị trí: thêm vào `campus/world.json` mảng instances (id, module, position, rotation_y_deg, zone). Vị trí lấy từ anchors của tòa nhà hoặc file zone. Chưa có nơi đặt thì chỉ đăng ký, ghi rõ điều đó.
5. `node scripts/check.mjs --full`. Lỗi thì gỡ phần vừa đặt và quay lại chủ module.
6. `git add` đúng các file của task cùng MASTER và campus, rồi commit "T-xxxx: <tên>". Không dùng `git add -A` khi còn file lạ.
7. Cập nhật `MASTER/PROJECT_REPORT.md` (mục Tiến độ và Hạn chế).

Không merge vào main ở bước này.
