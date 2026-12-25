# Giao thức làm việc giữa các Agent

## 1. Vai trò

- MASTER: phiên Claude Code chính (đặt bởi `"agent": "master"` trong `.claude/settings.json`). Người duy nhất nói chuyện với người dùng, giao việc và đổi Task Board.
- Chuyên gia: Agent con, mỗi lượt nhận một phiếu, làm trong lãnh thổ của mình, trả kết quả rồi kết thúc. Không tồn tại nền khi không có việc.
- QA (E02): Agent con khác với người làm, tự chạy lại phép kiểm tra. Task do chính E02 làm thì M00 nghiệm thu.

Agent con không gọi Agent con khác (độ sâu được giới hạn ở 1). Muốn có thêm chuyên gia thì báo MASTER.

## 2. Một vòng làm việc

| Bước | Ai | Lệnh hoặc sản phẩm |
| --- | --- | --- |
| Lập kế hoạch | MASTER | `campus.mjs add --file MASTER/plans/...` |
| Giao | MASTER | `campus.mjs start`, `campus.mjs brief` |
| Làm | Chuyên gia | File trong output_files |
| Kiểm tra tự động | Script | `campus.mjs submit` ghi `MASTER/evidence/` |
| Nghiệm thu | E02 | `MASTER/reviews/<task>.r<lần>.json` |
| Chốt | MASTER | `campus.mjs review` |
| Tích hợp | MASTER | `campus.mjs integrate`, commit |

Script đứng trước QA có chủ ý: lỗi máy phát hiện được thì không tốn lượt Agent.

## 3. Phiếu giao việc

`campus.mjs brief T-xxxx` in phiếu gồm mô tả, file cần đọc, file được ghi, tiêu chí, lệnh kiểm thử và lỗi QA của lần trước nếu có. MASTER đưa nguyên phiếu vào prompt. Agent không thấy lịch sử hội thoại của MASTER, nên điều gì không có trong phiếu thì Agent không biết.

## 4. Trả kết quả

Chuyên gia: STATUS (DONE hoặc BLOCKED), FILES, CHECKS, ISSUES, tối đa 15 dòng. QA: STATUS (PASS hoặc FAIL), REVIEW, ISSUES. Hook ghi dòng STATUS vào nhật ký.

## 5. Chọn cách thực hiện

- MASTER tự làm: câu hỏi, đọc trạng thái, sửa tài liệu ngắn, chạy script.
- Một Agent: sản phẩm nằm gọn trong một lãnh thổ.
- Song song: task độc lập, khác file. Mức mặc định là 2, hợp với máy 8 GB RAM và hạn mức hạn chế.
- Tuần tự: task sau đọc file do task trước tạo.

## 6. Quyền

Hook `guard.mjs` thực thi các quy tắc sau:

| Hành động | MASTER | Agent con |
| --- | --- | --- |
| Ghi file trong phiếu | được | được |
| Ghi file ngoài phiếu | được, trừ file bảo vệ | chặn |
| Sửa DOCS, bản đồ, cấu hình đã có | hỏi người dùng | chặn |
| Sửa tay JSON trạng thái | chặn | chặn |
| Xóa file, lệnh git mất dữ liệu | hỏi người dùng | chặn |
| Cài gói, publish, push | hỏi người dùng | chặn |
| Commit, merge vào main | hỏi người dùng | chặn |
| Đổi Task Board | được | chặn |

Hook ngăn nhầm lẫn, không phải hộp cát bảo mật: một script Node vẫn có thể ghi file mà hook không thấy. `campus.mjs submit` so `git status` để cảnh báo file đổi ngoài phạm vi.

## 7. Khi gặp lỗi

Agent tìm nguyên nhân, thử tối đa 2 cách, rồi trả BLOCKED. MASTER gỡ và giao lại một lần. Sau đó hệ thống tự đưa vào hàng chờ duyệt. Dừng toàn bộ bằng skill stop-agents.
