// Bục giảng đứng: mặt trước kín (+Z), mặt sau hở có kệ, mặt bàn nghiêng về giảng viên (-Z). Chạy: node build.mjs
import { fileURLToPath } from 'node:url';
import { GlbModel } from '../../../tools/glb-writer.mjs';

const m = new GlbModel('lecture-podium');
const wood = m.material('go_than', { color: [0.72, 0.52, 0.32], roughness: 0.65 });
const topWood = m.material('go_mat', { color: [0.56, 0.38, 0.23], roughness: 0.5 });
const trim = m.material('go_nep', { color: [0.82, 0.66, 0.45], roughness: 0.6 });

const TILT = 8, a = (TILT * Math.PI) / 180;
const TOP_W = 0.80, TOP_T = 0.025, TOP_Y = 1.077;
const TOP_L = (0.58 - TOP_T * Math.sin(a)) / Math.cos(a); // chiều dài theo mặt dốc
const SIDE_T = 0.022, BODY_X = 0.38, IN_W = 2 * (BODY_X - SIDE_T);

// Cao độ mặt dưới của mặt bàn tại vị trí z.
const under = (z) => TOP_Y - TOP_T / 2 / Math.cos(a) + z * Math.tan(a);

// Tấm đứng dày theo X, đỉnh vát khít mặt dưới của mặt bàn; z0 < z1.
function panel(name, x0, x1, z0, z1, material) {
  const p = [], n = [], idx = [];
  const v = (x) => [[x, 0, z0], [x, 0, z1], [x, under(z1), z1], [x, under(z0), z0]];
  const [l, r] = [v(x0), v(x1)];
  const quad = (pts, nn) => {
    const b = p.length / 3;
    for (const q of pts) { p.push(...q); n.push(...nn); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  quad([l[0], l[1], l[2], l[3]], [-1, 0, 0]);
  quad([r[1], r[0], r[3], r[2]], [1, 0, 0]);
  quad([l[0], r[0], r[1], l[1]], [0, -1, 0]);
  quad([l[3], l[2], r[2], r[3]], [0, Math.cos(a), -Math.sin(a)]);
  quad([l[1], r[1], r[2], l[2]], [0, 0, 1]);
  quad([r[0], l[0], l[3], r[3]], [0, 0, -1]);
  m.mesh(name, { positions: p, normals: n, indices: idx, material });
}

panel('hong_trai', -BODY_X, -BODY_X + SIDE_T, -0.25, 0.26, wood);
panel('hong_phai', BODY_X - SIDE_T, BODY_X, -0.25, 0.26, wood);
panel('mat_truoc', -IN_W / 2, IN_W / 2, 0.232, 0.252, wood);
m.box('nep_truoc', { size: [0.54, 0.72, 0.006], at: [0, 0.52, 0.255], material: trim });
m.box('day', { size: [IN_W, 0.022, 0.482], at: [0, 0.071, -0.009], material: wood });
m.box('ke_trong', { size: [IN_W, 0.022, 0.462], at: [0, 0.69, 0.001], material: wood });

// Mặt bàn và gờ chặn giấy ở mép thấp. (s, d) là tọa độ vuông góc và dọc theo mặt dốc.
const onTop = (s, d) => [0, TOP_Y + s * Math.cos(a) + d * Math.sin(a), -s * Math.sin(a) + d * Math.cos(a)];
m.box('mat_ban', { size: [TOP_W, TOP_T, TOP_L], at: onTop(0, 0), rotate: [-TILT, 0, 0], material: topWood });
m.box('go_chan_giay', { size: [0.74, 0.02, 0.016], at: onTop(TOP_T / 2 + 0.01, -TOP_L / 2 + 0.008), rotate: [-TILT, 0, 0], material: trim });

const out = fileURLToPath(new URL('./lecture-podium.glb', import.meta.url));
console.log(`${out}: ${m.write(out)} byte`);
