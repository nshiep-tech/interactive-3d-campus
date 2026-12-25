// Vỏ giảng đường 160 chỗ (một phòng) và điểm đặt nội thất. Chạy: node build.mjs
// Xuất lecture-hall.glb và module.json (anchors sinh từ cùng bộ kích thước với hình khối).
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { GlbModel } from '../../../tools/glb-writer.mjs';

const m = new GlbModel('lecture-hall');
const wall = m.material('tuong_son', { color: [0.93, 0.89, 0.8], roughness: 0.9 });
const floor = m.material('san_lat', { color: [0.66, 0.62, 0.56], roughness: 0.8 });
const roof = m.material('mai_ngoi', { color: [0.66, 0.31, 0.23], roughness: 0.75 });
const wood = m.material('go_cua', { color: [0.55, 0.36, 0.2], roughness: 0.6 });
const frame = m.material('khung_kim_loai', { color: [0.35, 0.38, 0.42], metallic: 0.6, roughness: 0.45 });
const glass = m.material('kinh', { color: [0.65, 0.82, 0.9], alpha: 0.3, roughness: 0.1 });

const HX = 9, HZ = 8, T = 0.2;              // nửa kích thước mép ngoài và chiều dày tường
const IX = HX - T, IZ = HZ - T;             // mặt trong tường
const H = 4.5;                              // đỉnh tường, đáy mái
const FLOOR = 0.02, RISE = 0.15, ROWS = 8;
const ROW1_Z = 2.0, ROW_D = 1.0;
const rowY = (r) => +(FLOOR + RISE * (r - 1)).toFixed(3);
const rowZ = (r) => ROW1_Z - ROW_D * (r - 1);

// Khối hộp khai theo hai khoảng mép.
const block = (name, [x0, x1], [y0, y1], [z0, z1], material, parent) =>
  m.box(name, { size: [x1 - x0, y1 - y0, z1 - z0], at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], material, parent });

// ---- Sàn phẳng và các bậc: một khối liền theo mặt cắt Z-Y, không có mặt chồng nhau.
m.group('san_bac');
{
  const p = [], n = [], idx = [];
  const quad = (pts, nn) => {
    const [a, b, c] = pts, u = b.map((v, i) => v - a[i]), v = c.map((q, i) => q - a[i]);
    const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const list = cr[0] * nn[0] + cr[1] * nn[1] + cr[2] * nn[2] >= 0 ? pts : [...pts].reverse();
    const s = p.length / 3;
    for (const q of list) { p.push(...q); n.push(...nn); }
    idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
  };
  // Đoạn i: [z sau, z trước, cao độ mặt]. Đoạn cuối gồm hàng 8 và lối đi sau.
  const seg = [[rowZ(2) + ROW_D / 2, IZ, FLOOR]];
  for (let r = 2; r <= ROWS; r++) seg.push([r === ROWS ? -IZ : rowZ(r) - ROW_D / 2, rowZ(r) + ROW_D / 2, rowY(r)]);
  seg.forEach(([z0, z1, y], i) => {
    quad([[-IX, y, z0], [IX, y, z0], [IX, y, z1], [-IX, y, z1]], [0, 1, 0]);
    for (const s of [-1, 1]) quad([[s * IX, 0, z0], [s * IX, 0, z1], [s * IX, y, z1], [s * IX, y, z0]], [s, 0, 0]);
    if (i) { const low = seg[i - 1][2]; quad([[-IX, low, z1], [IX, low, z1], [IX, y, z1], [-IX, y, z1]], [0, 0, 1]); }
  });
  quad([[-IX, 0, IZ], [IX, 0, IZ], [IX, FLOOR, IZ], [-IX, FLOOR, IZ]], [0, 0, 1]);
  quad([[-IX, 0, -IZ], [IX, 0, -IZ], [IX, rowY(ROWS), -IZ], [-IX, rowY(ROWS), -IZ]], [0, 0, -1]);
  quad([[-IX, 0, -IZ], [IX, 0, -IZ], [IX, 0, IZ], [-IX, 0, IZ]], [0, -1, 0]);
  m.mesh('san_bac_khoi', { positions: p, normals: n, indices: idx, material: floor, parent: 'san_bac' });
}

// ---- Tường.
m.group('tuong');
const FZ = [IZ, HZ];                        // tường trước (+Z)
block('tuong_sau', [-HX, HX], [0, H], [-HZ, -IZ], wall, 'tuong');

// Hai cửa hai cánh trên tường trước.
const DOOR_X = 6.0, HOLE_W = 2.0, HOLE_H = 2.3, JAMB = 0.05;
const DOORS = [['trai', -DOOR_X], ['phai', DOOR_X]];
const edges = [-HX, -DOOR_X - HOLE_W / 2, -DOOR_X + HOLE_W / 2, DOOR_X - HOLE_W / 2, DOOR_X + HOLE_W / 2, HX];
for (const [i, name] of ['trai', 'giua', 'phai'].entries()) block(`tuong_truoc_${name}`, [edges[2 * i], edges[2 * i + 1]], [0, H], FZ, wall, 'tuong');
for (const [side, cx] of DOORS) block(`lanh_to_${side}`, [cx - HOLE_W / 2, cx + HOLE_W / 2], [HOLE_H, H], FZ, wall, 'tuong');

// Tường bên và cửa sổ.
const WIN_Z = [-4.8, -1.8, 1.2, 4.6], WIN_W = 1.8, SILL = 2.0, HEAD = 3.6, F = 0.05;
for (const [side, s] of [['trai', -1], ['phai', 1]]) {
  const xs = s < 0 ? [-HX, -IX] : [IX, HX];
  block(`tuong_${side}_duoi`, xs, [0, SILL], [-IZ, IZ], wall, 'tuong');
  block(`tuong_${side}_tren`, xs, [HEAD, H], [-IZ, IZ], wall, 'tuong');
  const cuts = [-IZ, ...WIN_Z.flatMap((c) => [c - WIN_W / 2, c + WIN_W / 2]), IZ];
  for (let i = 0; i < cuts.length; i += 2) block(`tru_${side}_${i / 2 + 1}`, xs, [SILL, HEAD], [cuts[i], cuts[i + 1]], wall, 'tuong');
  const mid = s * (IX + T / 2), fx = [mid - 0.04, mid + 0.04];
  WIN_Z.forEach((c, k) => {
    const id = `${side}_${k + 1}`, z0 = c - WIN_W / 2, z1 = c + WIN_W / 2;
    block(`khung_duoi_${id}`, fx, [SILL, SILL + F], [z0, z1], frame, 'tuong');
    block(`khung_tren_${id}`, fx, [HEAD - F, HEAD], [z0, z1], frame, 'tuong');
    for (const [part, a] of [['sau', z0], ['giua', c - F / 2], ['truoc', z1 - F]]) block(`khung_${part}_${id}`, fx, [SILL + F, HEAD - F], [a, a + F], frame, 'tuong');
    for (const [part, a, b] of [['a', z0 + F, c - F / 2], ['b', c + F / 2, z1 - F]]) block(`kinh_${part}_${id}`, [mid - 0.006, mid + 0.006], [SILL + F, HEAD - F], [a, b], glass, 'tuong');
  });
}

// Khuôn cửa, ngưỡng và bốn cánh. Gốc mỗi cánh nằm trên trục bản lề ở mặt ngoài tường.
const CLEAR = HOLE_W - 2 * JAMB, LEAF_T = 0.045, GAP = 0.003;
const LEAF_W = CLEAR / 2 - GAP - GAP / 2, LEAF_Y0 = FLOOR + 0.005, LEAF_Y1 = HOLE_H - JAMB - GAP;
const doorNodes = [];
for (const [side, cx] of DOORS) {
  block(`nguong_${side}`, [cx - CLEAR / 2, cx + CLEAR / 2], [0, FLOOR], FZ, floor, 'san_bac');
  for (const [part, a] of [['ngoai_x_am', cx - HOLE_W / 2], ['ngoai_x_duong', cx + CLEAR / 2]]) block(`khuon_${part}_${side}`, [a, a + JAMB], [0, HOLE_H], FZ, frame, 'tuong');
  block(`khuon_tren_${side}`, [cx - CLEAR / 2, cx + CLEAR / 2], [HOLE_H - JAMB, HOLE_H], FZ, frame, 'tuong');
  // Cánh 1 phía -X, cánh 2 phía +X. dir: chiều cánh vươn ra từ bản lề.
  for (const [leaf, dir] of [[1, 1], [2, -1]]) {
    const node = `canh_cua_${side}_${leaf}`, h = LEAF_Y1 - LEAF_Y0;
    m.group(node, { at: [cx - dir * CLEAR / 2, LEAF_Y0, HZ] });
    m.box(`${node}_tam`, { size: [LEAF_W, h, LEAF_T], at: [dir * (GAP + LEAF_W / 2), h / 2, -LEAF_T / 2], material: wood, parent: node });
    const hx = dir * (GAP + LEAF_W - 0.1);
    for (const [face, z] of [['ngoai', 0.025], ['trong', -LEAF_T - 0.025]]) {
      m.box(`${node}_tay_nam_${face}`, { size: [0.03, 0.35, 0.05], at: [hx, 1.05, z], material: frame, parent: node });
    }
    doorNodes.push({ node, action: 'toggle_door', axis: 'y', angle_deg: -90 * dir });
  }
}

// ---- Trần và mái (ẩn cả nhóm khi nhìn từ trên).
const OVER = 0.3, SLAB = 0.25, RIM = 0.25;
const RX = HX + OVER, RZ = HZ + OVER;
m.group('mai');
block('tran', [-IX, IX], [H - 0.02, H], [-IZ, IZ], wall, 'mai');
block('mai_san', [-RX, RX], [H, H + SLAB], [-RZ, RZ], wall, 'mai');
const top = [H + SLAB, H + SLAB + RIM];
block('diem_truoc', [-RX, RX], top, [RZ - 0.25, RZ], roof, 'mai');
block('diem_sau', [-RX, RX], top, [-RZ, -RZ + 0.25], roof, 'mai');
block('diem_trai', [-RX, -RX + 0.25], top, [-RZ + 0.25, RZ - 0.25], roof, 'mai');
block('diem_phai', [RX - 0.25, RX], top, [-RZ + 0.25, RZ - 0.25], roof, 'mai');
block('mai_phu', [-RX + 0.25, RX - 0.25], [H + SLAB, H + SLAB + 0.05], [-RZ + 0.25, RZ - 0.25], roof, 'mai');

// ---- Điểm đặt nội thất.
const anchors = [];
const anchor = (id, kind, position, rotation_y_deg) => anchors.push({ id, for: kind, position: position.map((v) => +v.toFixed(3)), rotation_y_deg });
const SEAT_X = Array.from({ length: 10 }, (_, i) => 1.0 + 0.6 * i);
const xs = [...SEAT_X.map((x) => -x).reverse(), ...SEAT_X];     // ghế 01 ở phía -X, ghế 20 ở phía +X
for (let r = 1; r <= ROWS; r++) xs.forEach((x, i) => anchor(`ghe_h${r}_${String(i + 1).padStart(2, '0')}`, 'lecture-chair', [x, rowY(r), rowZ(r)], 0));
anchor('buc_giang', 'lecture-podium', [3.6, FLOOR, 5.2], 180);
anchor('bang_trang', 'whiteboard', [0, FLOOR + 1.0, IZ - 0.06 / 2], 180);

const out = fileURLToPath(new URL('./lecture-hall.glb', import.meta.url));
console.log(`${out}: ${m.write(out)} byte`);

// ---- Dữ liệu cho di chuyển và âm thanh, theo DOCS/design/world-schema.ts. Tọa độ của module.
const r3 = (a) => a.map((v) => +v.toFixed(3));
const colliders = [], col = (id, x, z, y, when) => colliders.push({ id, x: r3(x), z: r3(z), y: r3(y), ...(when && { when }) });
col('tuong_sau', [-HX, HX], [-HZ, -IZ], [0, H]);
col('tuong_trai', [-HX, -IX], [-IZ, IZ], [0, H]);
col('tuong_phai', [IX, HX], [-IZ, IZ], [0, H]);
for (const [i, name] of ['trai', 'giua', 'phai'].entries()) {
  // Gộp khuôn cửa vào mép tường, nên lỗ đi qua đúng bằng bề rộng thông thủy.
  col(`tuong_truoc_${name}`, [edges[2 * i] - (i > 0 ? JAMB : 0), edges[2 * i + 1] + (i < 2 ? JAMB : 0)], FZ, [0, H]);
}
for (const [side, cx] of DOORS) {
  col(`lanh_to_${side}`, [cx - HOLE_W / 2, cx + HOLE_W / 2], FZ, [HOLE_H - JAMB, H]);
  for (const [leaf, dir] of [[1, 1], [2, -1]]) {
    const object = `canh_cua_${side}_${leaf}`, hinge = cx - dir * CLEAR / 2, span = [hinge, hinge + dir * (GAP + LEAF_W)].sort((a, b) => a - b);
    col(`${object}_dong`, span, [HZ - LEAF_T, HZ], [LEAF_Y0, LEAF_Y1], { object, state: 'closed' });
    col(`${object}_mo`, [hinge, hinge - dir * LEAF_T].sort((a, b) => a - b), [HZ, HZ + GAP + LEAF_W], [LEAF_Y0, LEAF_Y1], { object, state: 'open' });
  }
}
const floors = [{ id: 'san', x: r3([-IX, IX]), z: r3([rowZ(2) + ROW_D / 2, IZ]), y: FLOOR }];
for (const [side, cx] of DOORS) floors.push({ id: `nguong_${side}`, x: r3([cx - CLEAR / 2, cx + CLEAR / 2]), z: r3(FZ), y: FLOOR });
for (let r = 2; r <= ROWS; r++) floors.push({ id: `bac_${r}`, x: r3([-IX, IX]), z: r3([r === ROWS ? -IZ : rowZ(r) - ROW_D / 2, rowZ(r) + ROW_D / 2]), y: rowY(r) });
const acousticVolumes = [{ id: 'phong', name: 'Giảng đường', x: r3([-IX, IX]), z: r3([-IZ, IZ]), y: r3([0, H - 0.02]) }];

const info = {
  id: 'lecture-hall', name: 'Giảng đường 160 chỗ', version: '0.2.0', owner: 'b01-architecture', category: 'buildings', unit: 'm',
  size_m: [2 * RX, H + SLAB + RIM, 2 * RZ].map((v) => +v.toFixed(3)), glb: 'lecture-hall.glb',
  interactive_nodes: doorNodes, license: 'CC0-1.0', source: 'Tự tạo bằng tools/glb-writer.mjs', colliders, floors, acousticVolumes, anchors,
};
const list = (a) => `[\n${a.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`;
const body = Object.entries(info).map(([k, v]) => `  ${JSON.stringify(k)}: ${['anchors', 'interactive_nodes', 'colliders', 'floors', 'acousticVolumes'].includes(k) ? list(v) : JSON.stringify(v)}`);
fs.writeFileSync(new URL('./module.json', import.meta.url), `{\n${body.join(',\n')}\n}\n`);
