# Tổng kết và phê duyệt kiến trúc

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026.

## 1. Kiến trúc được chọn

Trang tĩnh Three.js trên GitHub Pages; một máy chủ nhỏ chạy Colyseus (thế giới) và LiveKit (âm thanh); cả campus là một phòng. Server quyết định vị trí và tương tác, client dự đoán cho mượt. Sơ đồ ở `DIAGRAMS.md`.

Bốn phần ghép với nhau thế nào, lấy ví dụ An đi tới nói chuyện với Bình trong giảng đường: runtime vẽ giảng đường từ `world.json`; An bấm W, mã dùng chung cho An đi ngay và server xác nhận; server thấy hai người còn cách 18 m nên báo voice; máy Bình đăng ký luồng của An và chỉnh to dần khi An lại gần.

## 2. Công nghệ và lý do

| Phần | Chọn | Lý do ngắn | Phương án thay thế |
| --- | --- | --- | --- |
| Client | Three.js, TypeScript, Vite | Dùng lại được Character Studio | Babylon.js, chưa khảo sát |
| Trạng thái | Colyseus 0.18 | Chung TypeScript, không cần cơ sở dữ liệu | Colyseus với đối chiếu tự viết; WebSocket thuần |
| Voice | LiveKit tự chạy | Có sẵn đăng ký chọn lọc và phân quyền | mediasoup |
| Âm thanh | Web Audio, PannerNode và GainNode | Có sẵn trong trình duyệt | Chỉ chỉnh to nhỏ |
| Trang tĩnh | GitHub Pages | Miễn phí, anh đang dùng | Phục vụ từ VPS |
| Máy chủ | VPS Việt Nam 2 vCPU, 4 GB | Độ trễ thấp, khoảng 290.000 đến 420.000 đồng mỗi tháng | Oracle miễn phí, chỉ để thử |

Ưu, nhược và giới hạn của các phần không so sánh ở tài liệu riêng:

| Công nghệ | Ưu điểm | Nhược điểm | Giới hạn | Chi phí |
| --- | --- | --- | --- | --- |
| Three.js 0.188 | Nhỏ gọn, nhiều ví dụ, đọc GLB có animation | Không có sẵn vật lý, mạng, giao diện | WebGL trên máy yếu; chưa thử linh.glb với 0.188 (Studio dùng 0.180) | MIT |
| TypeScript | Client và server chung kiểu, bắt lỗi sớm | Thêm bước dựng | Kiểu mất lúc chạy nên server vẫn phải kiểm tra dữ liệu | Apache 2.0 |
| Vite | Dựng nhanh, Studio đã dùng | Đổi bản lớn thường xuyên | Chỉ dựng client | MIT |
| Web Audio | Có sẵn, định vị trái phải theo hướng | Tiếng vọng trên Chromium | Phải bấm một lần mới phát được tiếng | 0 đồng |
| GitHub Pages | Miễn phí, có HTTPS | Không chạy được server | 1 GB, 100 GB mỗi tháng, không dùng cho kinh doanh | 0 đồng |
| Caddy | Tự xin và gia hạn chứng chỉ | Thêm một tiến trình | Cần tên miền trỏ về máy chủ | Apache 2.0, theo hiểu biết của em |

## 3. Số nào đo, số nào tính, số nào chưa biết

| Loại | Nội dung |
| --- | --- |
| Đã đo | Kích thước gói trạng thái (256 byte mỗi nhịp với 20 người cùng đi); nhân vật 37.451 tam giác, 14 mesh; giao thức qua kiểm tra kiểu; mặt bằng không chồng lấn và mọi nơi có đường tới |
| Tính từ giả định | Băng thông voice, lưu lượng tháng, CPU voice |
| Chưa kiểm chứng | Netcode 0.18; tiếng vọng; CPU server với 20 người; FPS; WebSocket qua Cloudflare Tunnel; clip chung cho nhân vật nam; Safari trên iPhone; UDP của từng nhà cung cấp VPS |

## 4. Rủi ro

| Mã | Rủi ro | Mức | Cách xử lý |
| --- | --- | --- | --- |
| R1 | Tiếng vọng khi dùng loa ngoài | Cao | Thử ngay đầu giai đoạn 2, có 3 phương án lùi |
| R2 | 20 nhân vật quá nặng | Cao | LOD trước giai đoạn 3; không có LOD thì vượt ngân sách 1,5 lần |
| R3 | Netcode Colyseus 0.18 còn mới | Trung bình | Tự viết đối chiếu, giao thức không phụ thuộc thư viện |
| R4 | Mạng trường chặn UDP hoặc cổng lạ | Trung bình | Dự phòng TCP; thử tại trường trước buổi học |
| R5 | Micro bị chặn khi thử trong LAN không có HTTPS | Trung bình | Tên miền và chứng chỉ thật |
| R6 | Quyền dùng ảnh khuôn mặt trong linh.glb | Trung bình | Anh xác nhận, hoặc dùng mặt gốc Rocketbox |
| R7 | Một máy chủ, hỏng là dừng cả | Thấp ở mức thử nghiệm | Quay lại bản trước dưới 10 phút |

## 5. Giới hạn của phiên bản đầu

Tối đa 20 người; không lưu chat, không lưu trạng thái vật thể; không ghi âm; không có tài khoản; không vật lý (không đẩy nhau, đi xuyên qua người khác được để không kẹt cửa); không chu kỳ ngày đêm.

## 6. Thay đổi so với những gì anh đã duyệt

1. `CLAUDE.md` đang ghi "không máy chủ riêng". Thế giới nhiều người có voice bắt buộc phải có máy chủ. Em chưa sửa dòng này, chờ anh duyệt.
2. Bản đồ 0.2.0 thêm thư viện, khu sinh hoạt, khu sự kiện, hành lang; không đổi mục đã duyệt (A-004).
3. Thêm bốn Agent: N01, V01, S01, U01.
4. Ngân sách cảnh 500.000 tam giác và 200 draw call được giữ nguyên.

## 7. Cần anh quyết định

- A-003: duyệt kiến trúc và cho làm giai đoạn 2, gồm cài các gói miễn phí three, vite, typescript, colyseus, @colyseus/sdk, @colyseus/schema, livekit-client, livekit-server-sdk, playwright (kèm trình duyệt thử, khoảng vài trăm MB), @types/node và tải LiveKit server.
- A-004: duyệt bản đồ 0.2.0.

Giai đoạn 2 không cần thuê máy chủ. Muốn thử hai máy thật hoặc iPhone thì cần một tên miền, khoảng 50.000 đồng.

## 8. Danh mục tài liệu

WORLD_SPEC, CAMPUS_MAP, MULTIPLAYER_ARCHITECTURE, VOICE_ARCHITECTURE, CHARACTER_SYSTEM, INTERACTION_SPEC, NETWORK_PROTOCOL, API_SCHEMA, SECURITY_SPEC, UI_UX_SPEC, TEST_PLAN, DEPLOYMENT_PLAN, COST_ESTIMATION, DEVELOPMENT_ROADMAP, DIAGRAMS; thư mục `design/` chứa giao thức và các phép kiểm chứng chạy được. `MASTER_ARCHITECTURE.md` 0.1.0 vẫn là kiến trúc nền đã duyệt.

## 9. Nguồn kỹ thuật đã đọc ngày 25/12/2026

- Colyseus: https://docs.colyseus.io/migrating/0.18, https://docs.colyseus.io/netcode, https://docs.colyseus.io/sdk/connection, https://colyseus.io/blog/colyseus-016-is-here/
- LiveKit: https://docs.livekit.io/transport/self-hosting/deployment/, https://docs.livekit.io/transport/self-hosting/ports-firewall/, https://docs.livekit.io/transport/self-hosting/benchmark/, https://docs.livekit.io/transport/self-hosting/local/
- Âm lượng theo khoảng cách: https://developer.mozilla.org/en-US/docs/Web/API/PannerNode/distanceModel
- Tiếng vọng: https://docs.atmoky.com/known-issues, https://discourse.threejs.org/t/webrtc-positional-audio-echo/25026, https://devforum.zoom.us/t/issupportchromewideaec-sniffs-browser-name-version-breaking-echo-cancellation-on-microsoft-edge/145288
- Cloudflare Tunnel: https://developers.cloudflare.com/tunnel/routing/
- Nakama: https://github.com/heroiclabs/nakama
