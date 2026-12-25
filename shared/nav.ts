/**
 * Va chạm và mặt sàn, chạy giống hệt nhau ở client và server.
 * Ý tưởng vòng tròn va với hộp và trượt dọc vật cản lấy từ src/environment/Navigation.js của
 * AI 3D Character Studio (https://github.com/nshiep-tech/ai-3d-character-studio, commit 1eb76ad).
 */
import { MOVE } from './protocol.ts';

export interface Box { x0: number; x1: number; z0: number; z1: number; y0: number; y1: number; when?: { object: string; state: string } }
export interface Slab { x0: number; x1: number; z0: number; z1: number; y: number }
export interface Bounds { x: [number, number]; z: [number, number] }

const CELL = 8, BODY = 1.7;

class Grid<T extends { x0: number; x1: number; z0: number; z1: number }> {
  private cells = new Map<number, T[]>();
  constructor(items: readonly T[], pad: number) {
    for (const it of items) for (let i = Math.floor((it.x0 - pad) / CELL); i <= Math.floor((it.x1 + pad) / CELL); i++) for (let j = Math.floor((it.z0 - pad) / CELL); j <= Math.floor((it.z1 + pad) / CELL); j++) {
      const k = Grid.key(i, j), c = this.cells.get(k); if (c) c.push(it); else this.cells.set(k, [it]);
    }
  }
  static key(i: number, j: number): number { return (i + 512) * 1024 + (j + 512); }
  at(x: number, z: number): readonly T[] { return this.cells.get(Grid.key(Math.floor(x / CELL), Math.floor(z / CELL))) ?? []; }
}

export class Nav {
  private boxes: Grid<Box>;
  private slabs: Grid<Slab>;
  readonly bounds: Bounds;
  private stateOf: (object: string) => string;
  constructor(boxes: readonly Box[], slabs: readonly Slab[], bounds: Bounds, stateOf: (object: string) => string) {
    this.boxes = new Grid(boxes, MOVE.radius); this.slabs = new Grid(slabs, 0); this.bounds = bounds; this.stateOf = stateOf;
  }

  /** Mặt sàn cao nhất mà người đứng ở độ cao y bước lên được. Không có sàn nào thì là mặt đất 0. */
  floorAt(x: number, z: number, y: number): number {
    let best = 0;
    for (const s of this.slabs.at(x, z)) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y <= y + MOVE.stepUp + 1e-9 && s.y > best) best = s.y;
    return best;
  }

  isFree(x: number, z: number, y: number, r: number = MOVE.radius): boolean {
    const b = this.bounds;
    if (x < b.x[0] + r || x > b.x[1] - r || z < b.z[0] + r || z > b.z[1] - r) return false;
    for (const s of this.slabs.at(x, z)) if (x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1 && s.y > y + MOVE.stepUp + 1e-9 && s.y < y + BODY) return false; // bậc quá cao
    for (const c of this.boxes.at(x, z)) {
      if (c.y1 <= y + MOVE.stepUp || c.y0 >= y + BODY) continue;
      const dx = x - Math.max(c.x0, Math.min(x, c.x1)), dz = z - Math.max(c.z0, Math.min(z, c.z1));
      if (dx * dx + dz * dz < r * r && (!c.when || this.stateOf(c.when.object) === c.when.state)) return false;
    }
    return true;
  }

  /** Bước có trượt dọc vật cản. Đang kẹt trong vật cản (ví dụ cửa vừa đổi trạng thái) thì cho đi ra. */
  slide(x: number, z: number, y: number, dx: number, dz: number): [number, number] {
    if (this.isFree(x + dx, z + dz, y)) return [x + dx, z + dz];
    if (dx !== 0 && this.isFree(x + dx, z, y)) return [x + dx, z];
    if (dz !== 0 && this.isFree(x, z + dz, y)) return [x, z + dz];
    if (!this.isFree(x, z, y)) { const b = this.bounds; return [Math.max(b.x[0], Math.min(b.x[1], x + dx)), Math.max(b.z[0], Math.min(b.z[1], z + dz))]; }
    return [x, z];
  }
}
