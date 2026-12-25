// Bảng trắng treo tường 4,0 x 1,25 m, khung nhôm, khay bút ở mép dưới. Chạy: node build.mjs
import { fileURLToPath } from 'node:url';
import { GlbModel } from '../../../tools/glb-writer.mjs';

const m = new GlbModel('whiteboard');
const alu = m.material('nhom', { color: [0.68, 0.70, 0.73], metallic: 0.8, roughness: 0.4 });
const white = m.material('mat_trang', { color: [0.96, 0.97, 0.97], roughness: 0.25 });

const W = 4.0, H = 1.25, BACK = -0.03, FRONT = 0.03;
const FRAME = 0.03, BOTTOM = 0.045, IN_W = W - 2 * FRAME;

// Khối hộp theo hai góc [x, y, z].
const block = (name, [x0, y0, z0], [x1, y1, z1], material = alu) =>
  m.box(name, { size: [x1 - x0, y1 - y0, z1 - z0], at: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], material });

block('khung_trai', [-W / 2, 0, BACK], [-IN_W / 2, H, FRONT]);
block('khung_phai', [IN_W / 2, 0, BACK], [W / 2, H, FRONT]);
block('khung_tren', [-IN_W / 2, H - FRAME, BACK], [IN_W / 2, H, FRONT]);
block('khung_duoi', [-IN_W / 2, 0, BACK], [IN_W / 2, BOTTOM, 0.008]);
// Khay bút nằm trong bề dày bảng.
block('khay_but', [-IN_W / 2, 0, 0.008], [IN_W / 2, 0.012, FRONT]);
block('go_khay', [-IN_W / 2, 0.012, 0.024], [IN_W / 2, 0.022, FRONT]);

block('tam_lung', [-IN_W / 2, BOTTOM, BACK], [IN_W / 2, H - FRAME, 0]);
block('mat_bang', [-IN_W / 2, BOTTOM, 0], [IN_W / 2, H - FRAME, 0.006], white);

const out = fileURLToPath(new URL('./whiteboard.glb', import.meta.url));
console.log(`${out}: ${m.write(out)} byte`);
