# Quản lý nhiệm vụ

Bảng nhiệm vụ: `MASTER/TASK_BOARD.json`. Công cụ duy nhất để đổi: `node scripts/campus.mjs` (chạy không tham số để xem trợ giúp).

## 1. Trường dữ liệu

| Trường | Ý nghĩa |
| --- | --- |
| task_id | T-0001, tự cấp |
| title, description | Tên và mô tả đủ để làm mà không hỏi lại |
| assigned_agent | Tên trong `campus/ownership.json` |
| priority | HIGH, MEDIUM, LOW |
| dependencies | Các task phải xong trước |
| input_files | File Agent được chỉ định đọc |
| output_files | File được ghi, có thể dùng `**` |
| acceptance_criteria | Tiêu chí đo được |
| test_commands | Lệnh chạy tự động khi nộp (node, npm test, npm run) |
| status, review_result | Trạng thái và kết luận QA |
| created_at, updated_at | Giờ Việt Nam |
| revision, blocked_count, workspace, evidence | Do công cụ quản lý |

## 2. Trạng thái

| Từ | Lệnh | Sang |
| --- | --- | --- |
| (mới) | add | NOT_STARTED |
| NOT_STARTED, REVISION_REQUIRED, BLOCKED | start | IN_PROGRESS |
| IN_PROGRESS | submit đạt | REVIEW |
| IN_PROGRESS | submit không đạt | vẫn IN_PROGRESS |
| REVIEW | review PASS | APPROVED |
| REVIEW | review FAIL | REVISION_REQUIRED, hoặc BLOCKED khi quá số lần sửa |
| APPROVED | integrate | INTEGRATED |
| NOT_STARTED, IN_PROGRESS, REVISION_REQUIRED | block | BLOCKED |

## 3. Luật được thực thi bằng mã

1. Không có output_files hoặc acceptance_criteria thì không thêm được task.
2. output_files phải nằm trong lãnh thổ của Agent.
3. Phụ thuộc chưa APPROVED hoặc thiếu file đầu vào thì không start được.
4. Hai task đang mở không được cùng ghi một file.
5. Phụ thuộc vòng bị từ chối.
6. APPROVED cần bằng chứng tự động và file đánh giá của QA, mỗi tiêu chí có evidence, mỗi lệnh có mã thoát.
7. File đổi sau khi nộp thì phải nộp lại (so mã băm SHA-256).
8. Mọi chuyển trạng thái được ghi vào `MASTER/EXECUTION_LOG.json`.

## 4. Giới hạn

Nằm ở mục limits của bảng: 2 task song song, 2 lần sửa, 1 lần gỡ chặn. Vượt giới hạn thì task vào BLOCKED và một mục xuất hiện trong `MASTER/APPROVAL_QUEUE.json`. Người dùng chọn: cho làm tiếp (resolve approved), đổi yêu cầu (amend) hoặc bỏ (drop).

Muốn đổi số task song song, sửa cả `limits.max_parallel` và `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS` trong `.claude/settings.json`.

## 5. Các file trạng thái khác

- `AGENT_STATUS.json`: Agent nào đang chạy, số lượt, token lượt gần nhất. Hook ghi.
- `ASSET_REGISTRY.json`: tài sản đã tích hợp, mã băm, số tam giác, giấy phép. Lệnh integrate ghi.
- `APPROVAL_QUEUE.json`: việc chờ người dùng quyết định.
- `EXECUTION_LOG.json`: 250 đến 500 sự kiện gần nhất, phần cũ sang `EXECUTION_LOG.archive.jsonl`.
