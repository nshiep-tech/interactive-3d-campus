---
name: release-campus
description: "Chuẩn bị phát hành: kiểm tra toàn bộ, lập ghi chú phát hành, xin duyệt rồi mới merge vào main hoặc publish."
argument-hint: "[phiên bản]"
---

Phát hành phiên bản: $ARGUMENTS

Không nêu phiên bản thì tăng số giữa của phiên bản trong `campus/world.json`.

1. Điều kiện: không còn task IN_PROGRESS, REVIEW, REVISION_REQUIRED hoặc BLOCKED thuộc phạm vi phát hành; `git status --short` sạch.
2. `node scripts/check.mjs --full` và `node --test scripts/test/system.test.mjs` phải đạt.
3. Xem khác biệt: `git log --oneline main..integration` và `git diff --stat main..integration`.
4. Viết `MASTER/releases/<phiên bản>.md`: có gì mới, kết quả kiểm tra, hạn chế, giấy phép tài sản lấy từ sổ tài sản.
5. `node scripts/campus.mjs ask --title "Merge <phiên bản> vào main" --detail "<tóm tắt>"` rồi hỏi người dùng. Dừng tại đây.
6. Người dùng đồng ý trong hội thoại: `campus.mjs resolve`, `git switch main`, `git merge --no-ff integration`, gắn tag, rồi quay lại integration.
7. Push hoặc đưa lên GitHub Pages là một lần xin phép riêng, nêu rõ địa chỉ và việc trang sẽ công khai.
