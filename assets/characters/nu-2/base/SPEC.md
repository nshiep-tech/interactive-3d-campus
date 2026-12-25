# Đặc tả nhân vật nu-2 (nữ sinh đồng phục)

Chủ dự án: NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên.

## Theo ảnh mẫu
- Nữ, tuổi đại học (khoảng 20-23), cao 1,62 m, khuôn mặt anime Đông Á, nét mềm.
- Tóc đen ánh xanh navy, dài ngang vai, nhiều lớp, đuôi vểnh ra, mái dài. Mắt đỏ nâu.
- Blazer xám viền đậm, hai cúc vàng, phù hiệu ngực trái, áo sơ mi trắng, nơ xanh.
- Chân váy xếp ly xanh navy có sọc trắng và xanh, tất navy cao gần gối, giày lười đen, ba lô tối màu.
- Biểu cảm: binhThuong, vui, ngacNhien, buon, ngaiNgung, phaCach.

## Cách làm
- Chạy: `python3 build.py <anime.glb của AI 3D Character Studio>` (cần numpy, scipy, pillow, meshoptimizer).
- Đầu, tay, chân, xương: mẫu VRoid CC0. Chuyển động: Rocketbox MIT. Tóc và đồng phục dựng bằng mã.

## Khác ảnh mẫu hoặc quy chuẩn
- Khuôn mặt dựa trên mẫu VRoid nên không trùng nét vẽ 2D; đuôi tóc còn mảnh và nhọn hơn ảnh.
- Chưa có vật lý cho tóc, váy trong campus.
- TurnL, TurnR tự tạo, không phải chuyển động thu từ người thật.
- Atlas 2048 (quy chuẩn chung là 1024).
