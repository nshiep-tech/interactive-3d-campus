# Ước tính chi phí

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Giá kiểm tra ngày 25/12/2026 trên trang công khai, chưa hỏi báo giá. Giá VPS lấy từ kết quả tìm kiếm, trang có thể đã đổi: lần đọc chéo cho thấy một nhà cung cấp khác đã đổi giá so với kết quả tìm kiếm nên đã bị loại khỏi bảng. Mở lại trang trước khi thuê. Khuyến mãi, VAT và kỳ thanh toán có thể làm giá thật khác đi.

## 1. Phần mềm: 0 đồng

Three.js, Vite, Colyseus (MIT); LiveKit client và server SDK, TypeScript (Apache 2.0) theo thông tin gói npm; Caddy, Ubuntu miễn phí. Giấy phép LiveKit server: Apache 2.0 theo hiểu biết của em, cần mở file LICENSE xác nhận khi cài.

## 2. Phương án A: nội bộ

| Mục | Chi phí |
| --- | --- |
| A1, một máy | 0 đồng |
| A2, mạng LAN: tên miền .io.vn | 50.000 đồng năm đầu, 41.600 đồng các năm sau (TND) |
| A3, qua Internet không thuê máy | Tên miền, cộng 0 đồng trong hạn mức |

Hạn mức của A3: gói miễn phí LiveKit Cloud có 5.000 phút-người mỗi tháng, 100 kết nối cùng lúc, 50 GB. Với 20 người chỉ được khoảng 4,2 giờ mỗi tháng. Gói tiếp theo từ 50 USD mỗi tháng, đắt hơn thuê VPS nhiều lần.

## 3. Phương án B: Internet, 20 người

| Lựa chọn | Cấu hình | Giá mỗi tháng | Nhận xét |
| --- | --- | --- | --- |
| VPS Việt Nam, InterData | 2 vCPU, 4 GB | 290.000 đến 420.000 đồng | Có ghi cổng 100 Mbps đến 1 Gbps; hợp nhất |
| VPS Việt Nam, Vietserver | 2 vCPU, 4 GB | 299.000 đồng | Chưa rõ tốc độ cổng |
| Hetzner Singapore CPX22 | 2 vCPU, 4 GB | khoảng 27 EUR, 1 TB | Đắt hơn, xa hơn |
| Oracle Always Free | 2 OCPU ARM, 12 GB, 10 TB | 0 đồng | Bị cắt nửa từ 15/06/2026, hay hết chỗ, có thể thay đổi không báo. Chỉ nên để thử |

Đề xuất: VPS Việt Nam. Tổng khoảng 290.000 đến 420.000 đồng mỗi tháng cộng tên miền năm đầu 50.000 đồng (.io.vn) hoặc 80.000 đồng (.id.vn). Chỉ thuê khi tới giai đoạn 3. Giai đoạn 2 chạy trên một máy thì 0 đồng; muốn thử hai máy thật hoặc iPhone thì cần tên miền 50.000 đồng.

Lưu lượng dự kiến nếu 20 người dùng 2 giờ mỗi ngày, 22 ngày: trạng thái 20 GB và voice 58 GB mỗi tháng (tính ở `design/capacity.mjs`).

## 4. Trang tĩnh

GitHub Pages miễn phí, 100 GB mỗi tháng. Lần đầu vào tải tối đa 30 MB nên được khoảng 3.300 lượt vào mới mỗi tháng. GitHub không cho dùng làm trang kinh doanh.

## 5. Khi mở rộng

| Người | Voice ra (tính) | Trạng thái ra (tính) | Dự kiến |
| --- | --- | --- | --- |
| 50 | 29,3 Mbps | 5,6 Mbps | Vẫn một VPS cổng 100 Mbps, cần đo CPU |
| 100 | 58,6 Mbps | 21,3 Mbps | Tách voice sang VPS thứ hai |

## 6. Chi phí công sức và hạn mức Claude

Đo được: mỗi lượt Agent tốn 100.000 đến 141.000 token trong môi trường trò chuyện này. Giai đoạn 2 có 14 task, mỗi task tối thiểu hai lượt.

## 7. Nguồn

- InterData: https://interdata.vn/thue-vps/
- Vietserver: https://home.vietserver.vn/cloud-server-vn/
- Tên miền: https://www.tnd.vn/bang-gia-ten-mien-vn/
- Hetzner (bên thứ ba): https://nocthost.com/blog/vps-prices-compared-four-clouds
- Oracle: https://www.infoq.com/news/2026/07/oracle-cloud-free-tier-limits/ và https://site2us.com/en/servers/oracle-cloud-free-tier
- LiveKit Cloud: https://livekit.com/pricing
- GitHub Pages: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
