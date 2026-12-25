# Hệ thống nhân vật

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Dùng lại từ AI 3D Character Studio

Nguồn: https://github.com/nshiep-tech/ai-3d-character-studio, bản 0.3.2, commit 1eb76ad. Chỉ đọc, không sửa repository đó. Khi dùng thì clone vào thư mục tạm, SAO CHÉP file sang campus và ghi nguồn. Đường dẫn: `src/environment/Navigation.js`, `src/character/AnimationManager.js`, `src/character/CharacterController.js`, `src/character/FaceManager.js`, `public/models/linh.glb`, `public/THIRD_PARTY_NOTICES.txt`.

| Thành phần | Dùng lại | Việc cần thêm |
| --- | --- | --- |
| `Navigation.js` (79 dòng, không phụ thuộc Three.js) | Có, làm lõi di chuyển chung client và server | Chuyển TypeScript, độ cao sàn, chia ô lưới |
| `AnimationManager.js` | Có | Chuyển TypeScript |
| `CharacterController.js` | Một phần: tốc độ clip, xoay, trượt | Tách trạng thái khỏi hiển thị; bản gốc gắn với một phòng, một ghế |
| `FaceManager.js` | Có, cho nhân vật ở gần | Nối cử động miệng với độ lớn giọng nói |
| `CommandParser.js`, `ActionQueue.js` | Chưa | Có thể dùng sau cho lệnh tiếng Việt |
| `linh.glb` | Có, sau khi rút gọn | Xem mục 2 |

Clip có sẵn: Idle, IdleLong, Walk, Run, SitDown, Sit, SitDesk, Chin, StandUp, Wave, Look, Talk. Đủ cho đi, chạy, ngồi, đứng, vẫy tay. THIẾU gật đầu: làm bằng cách xoay xương đầu, không cần mocap.

## 2. Vấn đề phải giải quyết: nhân vật quá nặng cho 20 người

Đo từ file: 37.451 tam giác, 14 mesh, 13 vật liệu, 6,1 MB. Hai mươi người là 749.020 tam giác và 280 draw call, trong khi ngân sách toàn cảnh đã duyệt là 500.000 và 200.

| Mức | Dùng khi | Tam giác tối đa | Mesh | Animation |
| --- | --- | --- | --- | --- |
| LOD0 | Mình và 3 người gần nhất trong 8 m | 15.000 | 2 | Mỗi khung hình, có mặt |
| LOD1 | Tới 25 m, tối đa 8 người | 5.000 | 2 | 30 lần/giây |
| LOD2 | Xa hơn | 1.200 | 1 | 10 lần/giây |

Trường hợp xấu nhất: 109.600 tam giác, 32 draw call. File tối đa 2,5 MB mỗi nhân vật cho cả ba mức, một atlas texture 1024.

Rút gọn cần Blender (miễn phí) hoặc công cụ gltf-transform; chưa thử công cụ nào.

## 3. Bộ nhân vật cho phiên bản đầu

- 4 nhân vật nền: 2 nam, 2 nữ, đều là người trưởng thành, từ Microsoft Rocketbox (MIT, cùng nguồn với Character Studio nên dùng chung bộ xương và 12 clip). Việc các mẫu nam dùng khớp clip của mẫu nữ: chưa xác minh.
- Mỗi nhân vật đổi được bốn màu: áo, quần hoặc váy, tóc, giày; gói trong một số 32 bit (`outfit`). Không truyền ảnh, không cho tải ảnh lên.
- Khuôn mặt của `linh.glb` lấy màu từ ảnh mẫu của anh. Tài liệu của Studio đã nhắc cần bảo đảm quyền dùng ảnh trước khi công khai. Campus là nơi công khai nên phải chốt điều này, hoặc dùng khuôn mặt gốc Rocketbox.

## 4. Máy trạng thái

| Trạng thái | Clip | Chuyển sang |
| --- | --- | --- |
| Đứng | Idle, IdleLong sau 7 giây | Đi, chạy, ngồi, cử chỉ |
| Đi, chạy | Walk, Run | Đứng |
| Ngồi | SitDown rồi Sit; khi dậy phát StandUp | Đứng |
| Cử chỉ | Wave, Look, gật đầu | Trở lại trạng thái trước; di chuyển thì hủy |

Server chỉ biết `move` và `emote`. `emoteSeq` tăng một mỗi lần, nhờ vậy vẫy hai lần liên tiếp vẫn thấy hai lần.

Đang nói: miệng cử động theo độ lớn âm thanh đo tại máy người nghe, không truyền thêm dữ liệu.

## 5. Chỗ ngồi

Server gán `seatId` và đặt nhân vật vào tọa độ ghế trong `world.json`. Ghế giảng đường có mặt ghế cao 0,455 m; clip ngồi của Studio làm cho ghế khác nên có thể lệch vài cm. Mỗi loại ghế khai báo `sit_offset` để chỉnh. Chưa đo độ lệch.
