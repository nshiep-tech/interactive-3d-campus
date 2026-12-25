# Đặc tả nhân vật nu-3 (nữ sinh viên đeo kính, tóc tết)

Chủ dự án: NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên.

## Theo ảnh mẫu
- Nữ trưởng thành, khoảng 20-23 tuổi, cao 1,60 m, khuôn mặt anime Đông Á, hiền, chăm học.
- Tóc xám nâu, mái thưa thẳng, lọn mềm hai bên mặt, hai bím tết dài vắt trước vai, nơ đỏ cam.
- Mắt vàng nâu to, kính gọng đen mảnh gần tròn.
- Sơ mi trắng, cà vạt đỏ sọc chéo, cardigan xanh ngọc có bo len, váy caro xếp ly, tất tối cao gần gối, giày lười nâu.
- Biểu cảm: vui, ngacNhien, binhThuong, ngaiNgung, buon (thêm phaCach dùng chung với nu-2).

## Cấu tạo
- Bím là ba lọn hình ống đan nhau, mỗi bên 5 khớp `Braid_L0..4`, `Braid_R0..4`; `src/runtime/sway.ts` tính quán tính.
- Kính là lưới riêng `LOD0_glasses`. Sách đóng, sách mở, bút là `PROP_*`, `module.json` mục `props` ghi động tác nào dùng vật nào.
- Động tác tự dựng bằng IK trên nền Rocketbox: LookAround, ReadStand, Read, Write, HoldBook, HoldBookSide, AdjustGlasses.
- Đứng yên 12 giây trong campus thì tự làm lần lượt các việc ở mục `idle_extras`.
- LOD0 14.811, LOD1 4.654, LOD2 1.198 tam giác; GLB 1,9 MB.

## Dựng lại và kiểm tra
- `python3 build.py <anime.glb của AI 3D Character Studio>` (cần numpy, scipy, pillow, meshoptimizer).
- Trang xem 360 độ: `nhan-vat/?id=nu-3`. Chụp bộ ảnh: `node tools/nhan-vat/run.mjs <thư mục ra> nu-3`.

## Khác ảnh mẫu hoặc quy chuẩn
- Khuôn mặt chỉnh từ mẫu VRoid nên không trùng nét vẽ 2D. Ngọn mái còn hơi góc cạnh khi soi rất gần.
- Mắt kính không có mặt kính phản chiếu vì vật liệu của campus không vẽ nửa trong suốt.
- Biểu cảm ngại ngùng có má đỏ nhưng chưa có động tác tay che miệng như ảnh.
- Váy không có mô phỏng vải; dùng hai biến hình `sit` và `bend` theo độ gập chân và độ nghiêng hông.
- Atlas 2048 (quy chuẩn 1024), LOD0 có 3 lưới (quy chuẩn 2) vì kính tách riêng.
