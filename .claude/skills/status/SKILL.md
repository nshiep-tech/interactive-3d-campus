---
name: status
description: "Xem tình trạng dự án campus: task, tài sản, mục chờ duyệt, token đã dùng. Không gọi Agent."
---

Tình trạng dự án:

!`node scripts/campus.mjs status`

Việc có thể giao:

!`node scripts/campus.mjs ready`

Token theo Agent:

!`node scripts/campus.mjs usage`

Trình bày lại cho người dùng trong tối đa 8 dòng: đang làm gì, vướng gì, cần người dùng quyết định gì, bước tiếp theo. Không đọc thêm file, không gọi Agent.

Trang trạng thái gốc của Claude Code (phiên bản, tài khoản, kết nối) mở được bằng lệnh /config rồi chọn thẻ Status.
