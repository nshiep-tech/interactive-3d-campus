# Interactive 3D Campus

Chủ dự án: NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên.

Campus đại học 3D tương tác chạy trên trình duyệt (Three.js, TypeScript), miễn phí, không API trả phí. Thế giới nhiều người chơi có server riêng do dự án tự chạy (Colyseus và LiveKit, đều miễn phí), đã duyệt ở A-003.

## Quy ước chung

- Tiếng Việt có dấu. Gạch đầu dòng dùng "-", không dùng gạch dài. Giờ theo GMT+7.
- Đơn vị mét, Y hướng lên, +X là đông, +Z là nam. Tài sản quay mặt về +Z, gốc ở giữa đáy.
- Mỗi file có một chủ, xem `campus/ownership.json`. Mỗi task ghi rõ được phép ghi file nào.
- `MASTER/*.json` chỉ đổi qua `node scripts/campus.mjs`.
- Chỉ dùng tài sản có giấy phép rõ ràng, ghi nguồn trong `module.json`.
- Giao diện nền sáng, chữ tối, có tên chủ dự án và trường ở đầu trang, dùng tốt trên điện thoại và máy tính.
- Không báo kết quả kiểm thử chưa chạy.

## Lệnh hay dùng

- `node scripts/campus.mjs status` tình trạng dự án
- `node scripts/check.mjs` kiểm tra toàn dự án (`--full` để chạy cả test và build)
- `node --test scripts/test/system.test.mjs` kiểm thử bộ công cụ điều phối

## Đọc khi cần

- `DOCS/MASTER_ARCHITECTURE.md` kiến trúc, mặt bằng, lộ trình
- `DOCS/AGENT_PROTOCOL.md` cách MASTER và Agent làm việc với nhau
- `DOCS/TASK_MANAGEMENT.md` trạng thái và luật của Task Board
- `DOCS/INTEGRATION_RULES.md` Git, worktree, tích hợp, phát hành
- `DOCS/QA_SPEC.md` tiêu chuẩn nghiệm thu
