---
name: build-module
description: "Làm trọn gói một module từ yêu cầu tới tích hợp: lập task, giao chuyên gia, QA, sửa, tích hợp, báo cáo. Dùng khi người dùng muốn có một tài sản hoặc tính năng cụ thể."
argument-hint: "[mô tả module]"
---

Làm module: $ARGUMENTS

Không có mô tả thì lấy task ưu tiên cao nhất đang SẴN SÀNG.

1. Đọc yêu cầu, tự suy ra kích thước, vị trí, phần động từ `campus/campus-map.json` và chuyên môn của Agent phụ trách. Nêu các giả định trong một hai câu.
2. Module một chủ thì ghi thẳng một task vào `MASTER/plans/` theo mẫu ở skill plan-campus rồi `campus.mjs add`. Nhiều chủ thì dùng skill plan-campus.
3. Tiêu chí nghiệm thu nên có: kích thước (khoảng số), số tam giác tối đa, tên node của phần động, lệnh build chạy lại được, `node scripts/check.mjs` đạt.
4. Giao việc theo skill assign-tasks.
5. Nghiệm thu theo skill review-module.
6. Tích hợp theo skill integrate-world.
7. Báo người dùng: sản phẩm, file, số đo chính, kết luận QA, hạn chế, bước tiếp theo nên làm.

Dừng lại và báo ngay khi task vào BLOCKED vì vượt giới hạn, hoặc thiếu công cụ bắt buộc. Không thay sản phẩm thật bằng file giữ chỗ.
