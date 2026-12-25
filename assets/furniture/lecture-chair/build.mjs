// Ghế giảng đường mặt gập, bắt cố định xuống sàn. Chạy: node build.mjs
import { fileURLToPath } from 'node:url';
import { GlbModel } from '../../../tools/glb-writer.mjs';

const m = new GlbModel('lecture-chair');
const metal = m.material('kim_loai', { color: [0.42, 0.45, 0.48], metallic: 0.7, roughness: 0.45 });
const wood = m.material('go', { color: [0.76, 0.56, 0.35], roughness: 0.65 });

const PIVOT_Y = 0.44;    // trục quay giữa chiều dày mặt ghế
const PIVOT_Z = -0.139;  // mép sau mặt ghế
const SEAT_T = 0.03, SEAT_D = 0.40, SEAT_W = 0.44;
const LEAN = 8;          // tựa lưng nghiêng về sau (độ)

// Thanh trụ nằm ngang theo trục X.
const rod = (name, o) => m.cylinder(name, { segments: 8, rotate: [0, 0, 90], material: metal, ...o });

// Khung cố định hai bên.
for (const [side, sx] of [['trai', -1], ['phai', 1]]) {
  m.box(`de_${side}`, { size: [0.058, 0.012, 0.32], at: [sx * 0.255, 0.006, PIVOT_Z + 0.06], material: metal });
  for (const [end, dz] of [['sau', -0.07], ['truoc', 0.19]]) {
    m.cylinder(`bulong_${end}_${side}`, { radius: 0.009, height: 0.006, segments: 8, at: [sx * 0.268, 0.014, PIVOT_Z + dz], material: metal });
  }
  // Chân trụ từ đế lên tới tay vịn.
  m.box(`tru_${side}`, { size: [0.03, 0.624, 0.07], at: [sx * 0.255, 0.318, PIVOT_Z - 0.01], material: metal });
  // Thanh chống đỡ đầu trước tay vịn.
  m.box(`chong_tay_${side}`, { size: [0.022, 0.35, 0.025], at: [sx * 0.256, 0.495, PIVOT_Z + 0.1], rotate: [35.5, 0, 0], material: metal });
  m.box(`tay_vin_${side}`, { size: [0.05, 0.03, 0.33], at: [sx * 0.255, 0.64, PIVOT_Z + 0.105], material: wood });
  // Chốt tỳ giữ mặt ghế ở tư thế ngồi (hở 1 mm dưới mặt ghế).
  rod(`chot_do_${side}`, { radius: 0.008, height: 0.045, at: [sx * 0.2275, PIVOT_Y - SEAT_T / 2 - 0.009, PIVOT_Z + 0.06] });
}
rod('giang_ngang', { radius: 0.016, height: 0.51, at: [0, 0.14, PIVOT_Z - 0.005] });
rod('truc_quay', { radius: 0.011, height: 0.50, at: [0, PIVOT_Y, PIVOT_Z] });

// Tựa lưng: tấm gỗ và hai thanh đỡ phía sau, cùng mặt phẳng nghiêng.
const a = (LEAN * Math.PI) / 180, BACK_T = 0.022, BACK_H = 0.34, BACK_Y = 0.69;
// Mặt trước tấm lưng cách trục quay 3 cm tại độ cao trục.
const BACK_Z = PIVOT_Z - 0.03 - BACK_T / 2 / Math.cos(a) - (BACK_Y - PIVOT_Y) * Math.tan(a);
const onBack = (x, s, d) => [x, BACK_Y + s * Math.cos(a) + d * Math.sin(a), BACK_Z - s * Math.sin(a) + d * Math.cos(a)];
m.box('tua_lung', { size: [0.49, BACK_H, BACK_T], at: onBack(0, 0, 0), rotate: [-LEAN, 0, 0], material: wood });
for (const [side, sx] of [['trai', -1], ['phai', 1]]) {
  m.box(`do_lung_${side}`, { size: [0.026, 0.405, 0.03], at: onBack(sx * 0.252, -0.091, -0.015), rotate: [-LEAN, 0, 0], material: metal });
}

// Mặt ghế gập: gốc nhóm nằm trên trục quay; quay quanh X góc âm để nâng mép trước.
m.group('seat_pivot', { at: [0, PIVOT_Y, PIVOT_Z] });
m.box('mat_ghe', { size: [SEAT_W, SEAT_T, SEAT_D], at: [0, 0, SEAT_D / 2], material: wood, parent: 'seat_pivot' });
for (const [side, sx] of [['trai', -1], ['phai', 1]]) {
  m.box(`ban_le_${side}`, { size: [0.035, 0.008, 0.16], at: [sx * 0.17, -SEAT_T / 2 - 0.002, 0.082], material: metal, parent: 'seat_pivot' });
}

const out = fileURLToPath(new URL('./lecture-chair.glb', import.meta.url));
console.log(`${out}: ${m.write(out)} byte`);
