/** Dự đoán bản thân: chạy trước đúng luật của server, khi server trả kết quả khác thì đặt lại và chạy tiếp các input chưa xác nhận. */
import { Move, NET, seqNewer, type InputFrame } from '../../shared/protocol.ts';
import { step, toCm, type Motion } from '../../shared/step.ts';
import type { Nav } from '../../shared/nav.ts';

const SMOOTH_PER_SECOND = 10, MAX_STEPS = 5;
interface Pending { i: InputFrame; x: number; y: number; z: number } // kết quả dự đoán, cm

export class Predictor {
  corrections = 0; lastError = 0;
  private cur: Motion; private prev: Motion; private pending: Pending[] = []; private seq = 0; private left = 0; private wasMoving = false;
  private off = { x: 0, y: 0, z: 0 }; // phần lệch đang được kéo dần về 0 trên hình
  private nav: Nav;
  constructor(nav: Nav, start: Motion) { this.nav = nav; this.cur = this.prev = { ...start }; }

  /** Trả các input cần gửi. Đứng yên thì không gửi gì, chỉ gửi một input dừng. */
  advance(dtMs: number, want: { dir: number; moving: boolean; run: boolean }): InputFrame[] {
    const out: InputFrame[] = []; this.left += dtMs;
    for (let n = 0; this.left >= NET.stepMs; n++) {
      if (n >= MAX_STEPS) { this.left = 0; break; } // máy bị khựng lâu: bỏ phần dư, không đuổi theo
      this.left -= NET.stepMs; this.prev = this.cur;
      if (!want.moving && !this.wasMoving) continue;
      this.wasMoving = want.moving; this.seq = (this.seq + 1) & 0xffff; const i = { seq: this.seq, dir: want.dir, moving: want.moving, run: want.run };
      this.cur = step(this.cur, i, this.nav); this.pending.push({ i, x: toCm(this.cur.x), y: toCm(this.cur.y), z: toCm(this.cur.z) }); out.push(i);
    }
    const k = Math.exp((-SMOOTH_PER_SECOND * dtMs) / 1000); this.off.x *= k; this.off.y *= k; this.off.z *= k;
    return out;
  }

  /** Không có server (tham quan một mình): coi như đã xác nhận. */
  acknowledge(seq: number): void { while (this.pending.length && !seqNewer(this.pending[0]!.i.seq, seq)) this.pending.shift(); }

  /** x, y, z của server là cm, tính tới hết input lastInput. */
  confirm(s: { x: number; y: number; z: number; yaw: number; lastInput: number }): void {
    let hit: Pending | undefined; while (this.pending.length && !seqNewer(this.pending[0]!.i.seq, s.lastInput)) hit = this.pending.shift();
    const mine = hit && hit.i.seq === s.lastInput ? hit : this.pending.length ? null : { x: toCm(this.cur.x), y: toCm(this.cur.y), z: toCm(this.cur.z) };
    if (!mine) return; // chưa có gì mới để so
    const e = Math.max(Math.abs(mine.x - s.x), Math.abs(mine.y - s.y), Math.abs(mine.z - s.z)); if (e <= 1) return; // 1 cm là sai số làm tròn
    const before = this.view(); let m: Motion = { x: s.x / 100, y: s.y / 100, z: s.z / 100, yaw: this.cur.yaw, move: Move.Idle };
    for (const p of this.pending) { m = step(m, p.i, this.nav); p.x = toCm(m.x); p.y = toCm(m.y); p.z = toCm(m.z); }
    this.cur = m; this.prev = m; this.corrections++; this.off = { x: 0, y: 0, z: 0 }; const after = this.view(), d = { x: before.x - after.x, y: before.y - after.y, z: before.z - after.z };
    this.lastError = Math.hypot(d.x, d.y, d.z); if (this.lastError <= NET.snapDistance) this.off = d;
  }

  view(): Motion {
    const a = this.left / NET.stepMs, p = this.prev, c = this.cur, o = this.off;
    return { x: p.x + (c.x - p.x) * a + o.x, y: p.y + (c.y - p.y) * a + o.y, z: p.z + (c.z - p.z) * a + o.z, yaw: c.yaw, move: c.move };
  }
}
