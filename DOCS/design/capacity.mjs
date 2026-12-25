// Tính tải và lưu lượng từ các giả định ghi rõ dưới đây. Chạy: node DOCS/design/capacity.mjs
// Đây là phép TÍNH, không phải phép đo. Phép đo nằm ở encoding-benchmark.mjs và kế hoạch kiểm thử tải.
const f = (v, n = 1) => +v.toFixed(n);
// Trạng thái: byte trung bình đo được khi mọi người cùng đi (encoding-benchmark.mjs) + phần đầu gói.
const patchBytes = { 20: Number(process.argv[2] ?? 256), 50: Number(process.argv[3] ?? 633), 100: Number(process.argv[4] ?? 1262) }, head = 66; // WebSocket 4 + TLS 22 + TCP/IP 40
console.log('TRẠNG THÁI (20 lần/giây, mọi người cùng di chuyển)');
console.table(Object.entries(patchBytes).map(([n, b]) => { const k = (b + head) * 20 * 8 / 1000; return { nguoi: +n, kbps_moi_client: f(k), Mbps_server_ra: f(k * n / 1000, 2) }; }));
// Voice: Opus 24 kbps, khung 20 ms = 60 byte; đầu gói RTP 12 + mở rộng 8 + SRTP 10 + UDP 8 + IP 20 = 58; RED thêm khoảng 65 byte.
const pps = 50, plain = (60 + 58) * pps * 8 / 1000, red = (60 + 58 + 65) * pps * 8 / 1000;
console.log(`\nVOICE: một luồng ${f(plain)} kbps, có RED ${f(red)} kbps`);
const rows = []; for (const [ten, noi, nghe] of [['Trò chuyện thường: 5 người nói, mỗi người nghe 2', 20, 2], ['Đông: mỗi người nghe đủ 8 luồng', 20, 8], ['Không giới hạn: 20 cùng nói, nghe 19', 20, 19], ['50 người, nghe tối đa 8', 50, 8], ['100 người, nghe tối đa 8', 100, 8]]) rows.push({ tinh_huong: ten, kbps_tai_ve_moi_nguoi: f(nghe * red), Mbps_server_ra: f(noi * nghe * red / 1000, 1) });
console.table(rows);
console.log(`Full mesh 20 người: mỗi máy phải GỬI ${19} luồng = ${f(19 * red / 1000, 2)} Mbps và mã hóa 19 lần; SFU chỉ gửi 1 luồng = ${f(red)} kbps.`);
const gio = 20 * 2 * 22, st = (patchBytes[20] + head) * 20, vo = 2 * red * 1000 / 8;
console.log(`\nLƯU LƯỢNG THÁNG: 20 người x 2 giờ x 22 ngày = ${gio} giờ-người. Trạng thái ${f(gio * 3600 * st / 1e9)} GB, voice (nghe trung bình 2 người) ${f(gio * 3600 * vo / 1e9)} GB.`);
console.log(`Gói miễn phí LiveKit Cloud 5.000 phút-người = ${f(5000 / 60)} giờ-người = ${f(5000 / 60 / 20)} giờ mỗi tháng cho 20 người.`);
console.log(`\nNHÂN VẬT: 20 x 37.451 tam giác (linh.glb) = ${20 * 37451}; 20 x 14 mesh = ${20 * 14} draw call. Theo LOD đề xuất: 4 x 15.000 + 8 x 5.000 + 8 x 1.200 = ${4 * 15000 + 8 * 5000 + 8 * 1200} tam giác, ${4 * 2 + 8 * 2 + 8 * 1} draw call.`);
