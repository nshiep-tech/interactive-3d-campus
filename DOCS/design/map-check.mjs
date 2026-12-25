// Kiểm tra bản đồ đề xuất và vẽ sơ đồ mặt bằng. Chạy: node DOCS/design/map-check.mjs
import fs from 'node:fs';
const rd = (f) => JSON.parse(fs.readFileSync(new URL(`../../campus/${f}`, import.meta.url)));
const a = rd('campus-map.json'), m = rd('proposals/campus-map-0.2.0.json'), err = [];
const same = (k) => { for (const x of a[k]) if (JSON.stringify(x) !== JSON.stringify(m[k].find((y) => y.id === x.id))) err.push(`${k}/${x.id} khác bản đã duyệt`); };
same('zones'); same('connectors'); same('building_pads');
const boxes = [...m.building_pads, ...m.open_areas], z = Object.fromEntries(m.zones.map((x) => [x.id, x]));
const hit = (p, q, g = 0) => p.x[0] < q.x[1] + g && q.x[0] < p.x[1] + g && p.z[0] < q.z[1] + g && q.z[0] < p.z[1] + g;
for (const p of boxes) { const r = z[p.zone]; if (p.x[0] < r.x[0] || p.x[1] > r.x[1] || p.z[0] < r.z[0] || p.z[1] > r.z[1]) err.push(`${p.id} vượt ${p.zone}`); }
boxes.forEach((p, i) => boxes.slice(i + 1).forEach((q) => { if (hit(p, q, 6)) err.push(`${p.id} và ${q.id} cách nhau dưới 6 m`); }));
const segs = m.paths.flatMap((p) => p.points.slice(1).map((b, i) => { const s = p.points[i], h = p.width / 2, v = s[0] === b[0], e0 = i > 0 ? h : 0, e1 = i < p.points.length - 2 ? h : 0, k = v ? 1 : 0, up = b[k] > s[k];
  const along = [Math.min(s[k], b[k]) - (up ? e0 : e1), Math.max(s[k], b[k]) + (up ? e1 : e0)], across = [s[1 - k] - h, s[1 - k] + h]; // nối góc vuông cho kín
  return { id: p.id, s, b, w: p.width, x: v ? across : along, z: v ? along : across }; }));
for (const s of segs) { if (s.s[0] !== s.b[0] && s.s[1] !== s.b[1]) err.push(`${s.id}: đoạn chéo`); for (const p of m.building_pads) if (hit(s, p) && s.id !== 'main-axis') err.push(`${s.id} đè lên nền ${p.id}`); if (hit(s, m.open_areas[1])) err.push(`${s.id} cắt sân bóng`); }
// Liên thông: mọi nền nhà phải tới được từ điểm vào, đi trên đường và khoảng cách từ đường tới nền không quá 8 m.
const touch = (p, q) => hit(p, q, 0.01), reach = new Set(), start = { x: [m.spawn.at[0], m.spawn.at[0]], z: [m.spawn.at[1], m.spawn.at[1]] };
let q = segs.map((s, i) => i).filter((i) => touch(segs[i], start)); q.forEach((i) => reach.add(i)); while (q.length) { const i = q.pop(); segs.forEach((s, j) => { if (!reach.has(j) && touch(segs[i], s)) { reach.add(j); q.push(j); } }); }
segs.forEach((s, i) => { if (!reach.has(i)) err.push(`${s.id} bị cô lập`); });
for (const p of boxes) if (![...reach].some((i) => hit(segs[i], p, 8))) err.push(`Không có đường tới ${p.id}`);
for (const k of m.connectors) if (!segs.some((s) => k.at[0] >= s.x[0] && k.at[0] <= s.x[1] && k.at[1] >= s.z[0] && k.at[1] <= s.z[1])) err.push(`Điểm nối ${k.id} không có đường đi qua`);
// Quãng đường từ cổng (Manhattan theo trục đường, gần đúng) và thời gian đi.
const S = 4, W = 240 * S, H = 180 * S, X = (v) => (v + 120) * S, Z = (v) => (v + 90) * S, col = { 'z1-gate': '#eef3f8', 'z2-plaza': '#f7f3ea', 'z3-garden': '#eaf4ea', 'z4-outdoor': '#f1f0f8' };
const T = (x, y, t, o = '') => `<text x="${x}" y="${y}" text-anchor="middle" ${o}>${t}</text>`, R = (r, o) => `<rect x="${X(r.x[0])}" y="${Z(r.z[0])}" width="${(r.x[1] - r.x[0]) * S}" height="${(r.z[1] - r.z[0]) * S}" ${o}/>`;
const mid = (r) => [X((r.x[0] + r.x[1]) / 2), Z((r.z[0] + r.z[1]) / 2)];
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-20 -60 ${W + 40} ${H + 110}" font-family="Arial, sans-serif" font-size="17" fill="#1f2d3d"><rect x="-20" y="-60" width="${W + 40}" height="${H + 110}" fill="#ffffff"/>` + T(W / 2, -30, 'Mặt bằng Interactive 3D Campus, đề xuất 0.2.0 (240 x 180 m, phía trên là hướng bắc, -Z)', 'font-size="21" font-weight="bold"');
for (const r of m.zones) svg += R(r, `fill="${col[r.id]}" stroke="#9fb0c0" stroke-dasharray="6 5"`);
for (const s of segs) svg += R(s, `fill="${m.paths.find((p) => p.id === s.id).covered ? '#c9b48f' : '#d9d4c8'}"`);
for (const p of m.open_areas) { svg += R(p, 'fill="#fdfaf2" stroke="#b98a2f" stroke-width="2"'); const [x, y] = mid(p); svg += T(x, y + (p.id === 'court' ? 0 : -30), p.name.replace(' và vùng an toàn', '')); }
const old = new Set(a.building_pads.map((p) => p.id));
for (const p of m.building_pads) { svg += R(p, `fill="${old.has(p.id) ? '#cfe0f2' : '#ffffff'}" stroke="#23527c" stroke-width="2.5" ${old.has(p.id) ? '' : 'stroke-dasharray="8 4"'}`); const [x, y] = mid(p); svg += T(x, y, p.name, `font-weight="bold" font-size="${p.x[1] - p.x[0] < 35 ? 15 : 17}"`) + T(x, y + 21, `${p.x[1] - p.x[0]} x ${p.z[1] - p.z[0]} m`, 'font-size="14"'); }
for (const k of m.connectors) svg += `<circle cx="${X(k.at[0])}" cy="${Z(k.at[1])}" r="7" fill="#c0392b"/>` + T(X(k.at[0]) + 20, Z(k.at[1]) - 9, k.id, 'font-size="14"');
svg += `<circle cx="${X(0)}" cy="${Z(80)}" r="${5 * S}" fill="#ffffff" stroke="#c0392b" stroke-width="3"/>` + T(X(0) + 100, Z(80) + 26, 'Cổng, điểm vào');
svg += T(W / 2, H + 32, 'Nền xanh: đã duyệt. Khung đứt: đề xuất thêm. Chấm đỏ: điểm nối giữa các khu. Dải nâu đậm: hành lang có mái.', 'font-size="15"') + '</svg>';
fs.writeFileSync(new URL('./campus-map.svg', import.meta.url), svg);
const d = (x, zz) => Math.abs(zz - 80) + Math.abs(x); for (const [n, x, zz] of [['Giảng đường', 0, -58], ['Khu sự kiện', 0, 38], ['Thư viện', -84, 22], ['Khu sinh hoạt', 84, 22], ['Nhà phòng học', -72.5, -55], ['Nhà thí nghiệm', 72.5, -55]]) console.log(`${n}: ${d(x, zz).toFixed(0)} m từ cổng, đi bộ ${(d(x, zz) / 1.4).toFixed(0)} giây, chạy ${(d(x, zz) / 3.2).toFixed(0)} giây`);
console.log(err.length ? `KHÔNG ĐẠT\n- ${[...new Set(err)].join('\n- ')}` : 'ĐẠT: giữ nguyên phần đã duyệt, không chồng lấn, mọi nơi đều có đường tới'); process.exitCode = err.length ? 1 : 0;
