# Git, worktree và tích hợp

## 1. Nhánh

- `main`: bản ổn định. Chỉ thay đổi khi chủ dự án đồng ý.
- `integration`: nhánh làm việc của MASTER, thư mục chính luôn đứng ở đây.
- Nhánh task: do worktree tạo ra, mỗi nhánh một task, xóa được sau khi merge.

File trong `MASTER/` chỉ commit ở `integration`. Nhánh task không đụng vào `MASTER/`, nhờ vậy bảng nhiệm vụ không bị xung đột khi merge.

## 2. Khi nào dùng worktree

| Tình huống | Cách làm |
| --- | --- |
| Tài sản, mỗi module một thư mục | Làm thẳng trong thư mục chính, luật tách file đã đủ an toàn |
| Task đụng `src/`, cấu hình đóng gói | Gọi Agent với isolation "worktree" |
| Hai task cùng cần chạy build | Worktree |

Worktree của Claude Code nằm ở `.claude/worktrees/`, bắt đầu từ HEAD hiện tại (`worktree.baseRef` là `head`). Vì vậy phải commit đầu ra của task trước rồi mới mở worktree cho task sau. Worktree không có `node_modules`, cần cài lại trong đó, và việc cài phải được phép.

## 3. Trước khi thay đổi

1. `git status --short`. Có thay đổi không phải của task thì coi là của người dùng: không stash, không reset, không ghi đè. Chồng lên file sắp làm thì hỏi.
2. Kiểm tra đang ở `integration`.

## 4. Tích hợp một task

1. Task phải APPROVED.
2. Có worktree: `git merge --no-ff <nhánh>` vào integration. Xung đột thì `git merge --abort` và giao lại cho chủ file.
3. `node scripts/campus.mjs integrate T-xxxx`.
4. Đặt vào `campus/world.json` nếu đã có vị trí.
5. `node scripts/check.mjs --full`.
6. Commit "T-xxxx: tên", chỉ gồm file của task, `MASTER/` và `campus/world.json`.

## 5. Hoàn tác

Dùng `git revert` cho commit của task rồi tạo task sửa. Không dùng reset --hard.

## 6. Phát hành

Theo skill release-campus: kiểm tra toàn bộ, ghi chú phát hành, hỏi người dùng, merge vào main, gắn tag. Đưa lên GitHub là một lần xin phép riêng.
