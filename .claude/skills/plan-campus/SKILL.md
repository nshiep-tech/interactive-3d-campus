---
name: plan-campus
description: "Lập kế hoạch cho một yêu cầu về campus: phân tích, chia task, xác định phụ thuộc, chọn Agent, ghi vào Task Board. Dùng khi yêu cầu cần từ hai task trở lên hoặc chưa rõ phạm vi."
argument-hint: "[yêu cầu]"
---

Lập kế hoạch cho: $ARGUMENTS

Nếu không có nội dung, lấy bước tiếp theo trong mục "Lộ trình" của `DOCS/MASTER_ARCHITECTURE.md` mà Task Board chưa làm.

Tình trạng hiện tại:

!`node scripts/campus.mjs status --brief`

## Các bước

1. Viết một câu mục tiêu và danh sách sản phẩm đầu ra. Đối chiếu `MASTER/ASSET_REGISTRY.json` để không làm lại thứ đã có.
2. Đọc phần liên quan của `campus/campus-map.json`. Yêu cầu cần đổi bản đồ hoặc kiến trúc thì task đầu tiên thuộc m00-architect và phải có người dùng duyệt trước khi làm tiếp.
3. Chia task. Mỗi task một chủ, một sản phẩm kiểm tra được, vừa sức một lượt chạy (khoảng 1 đến 5 file). Gộp các việc nhỏ cùng chủ.
4. Xác định phụ thuộc: chỉ nối khi task sau thật sự cần file của task trước. Các task độc lập để song song.
5. Kiểm tra tách file: không có hai task cùng ghi một file.
6. Ghi `MASTER/plans/<ngày>-<tên-ngắn>.json`:

```json
{ "goal": "Mục tiêu", "tasks": [
  { "key": "ghe", "title": "Ghế giảng đường", "description": "Mô tả đủ để Agent làm mà không cần hỏi lại, gồm kích thước và phần động",
    "assigned_agent": "c01-furniture", "priority": "HIGH", "dependencies": [],
    "input_files": ["tools/glb-writer.mjs"],
    "output_files": ["assets/furniture/lecture-chair/build.mjs", "assets/furniture/lecture-chair/lecture-chair.glb", "assets/furniture/lecture-chair/module.json"],
    "acceptance_criteria": ["Tiêu chí đo được bằng số hoặc bằng lệnh"],
    "test_commands": ["node assets/furniture/lecture-chair/build.mjs"] } ] }
```

   dependencies dùng `key` của task trong cùng file hoặc mã T-xxxx đã có. test_commands chỉ nhận lệnh bắt đầu bằng node, npm test, npm run.
7. Chạy `node scripts/campus.mjs add --file <file>`. Bị từ chối thì sửa kế hoạch theo lỗi nêu ra.
8. Trình người dùng bảng ngắn: mã task, việc, Agent, phụ thuộc, phần chạy song song, số lượt Agent dự kiến (mỗi task tối thiểu 2 lượt: làm và QA).

Từ 6 task trở lên, hoặc có việc cần xin phép, thì dừng chờ người dùng đồng ý. Ít hơn và nằm trong yêu cầu đã nêu thì chuyển sang skill assign-tasks.
