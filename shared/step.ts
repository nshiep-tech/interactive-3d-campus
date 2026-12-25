/** Một bước di chuyển 50 ms. Client dùng để dự đoán, server dùng để quyết định: PHẢI cho cùng kết quả. */
import { MOVE, Move, NET, type InputFrame } from './protocol.ts';
import type { Nav } from './nav.ts';

/** Mét. yaw 0..255, 0 là hướng +Z, tăng dần về phía +X. */
export interface Motion { x: number; y: number; z: number; yaw: number; move: Move }

// Bảng tra làm tròn, vì Math.sin của các trình duyệt có thể lệch nhau ở chữ số cuối.
const SIN = Float64Array.from({ length: 256 }, (_, i) => Math.round(Math.sin((i / 256) * Math.PI * 2) * 1e9) / 1e9);
const COS = Float64Array.from({ length: 256 }, (_, i) => Math.round(Math.cos((i / 256) * Math.PI * 2) * 1e9) / 1e9);
export const radToDir = (rad: number): number => ((Math.round((rad / (Math.PI * 2)) * 256) % 256) + 256) % 256;
export const dirToRad = (dir: number): number => (dir / 256) * Math.PI * 2;
export const toCm = (m: number): number => Math.max(-32768, Math.min(32767, Math.round(m * 100)));

export function step(m: Motion, i: InputFrame, nav: Nav): Motion {
  if (!i.moving) return { ...m, move: Move.Idle };
  const d = ((i.run ? MOVE.run : MOVE.walk) * NET.stepMs) / 1000;
  const [x, z] = nav.slide(m.x, m.z, m.y, SIN[i.dir]! * d, COS[i.dir]! * d);
  return { x, z, y: nav.floorAt(x, z, m.y), yaw: i.dir, move: i.run ? Move.Run : Move.Walk };
}
