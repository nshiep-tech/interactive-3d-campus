/** Vẽ người khác trễ 120 ms so với giờ server, nội suy giữa hai trạng thái đã nhận. */
import { NET, type Move } from '../../shared/protocol.ts';

export interface Snap { t: number; x: number; y: number; z: number; yaw: number; move: Move }

/** Ước lượng giờ server: lấy gói đến nhanh nhất trong 5 giây gần đây. */
export class ServerClock {
  private seen: { at: number; off: number }[] = []; private off: number | null = null;
  add(localMs: number, serverMs: number): void {
    this.seen.push({ at: localMs, off: localMs - serverMs }); while (this.seen[0]!.at < localMs - 5000) this.seen.shift();
    const best = Math.min(...this.seen.map((s) => s.off)); this.off = this.off === null || Math.abs(best - this.off) > 500 ? best : this.off + (best - this.off) * 0.1;
  }
  renderTime(localMs: number): number { return localMs - (this.off ?? 0) - NET.interpolationDelayMs; }
}

export class Track {
  private s: Snap[] = [];
  push(p: Snap): void { const l = this.s.at(-1); if (l && p.t <= l.t) return; this.s.push(p); if (this.s.length > 40) this.s.shift(); }
  at(t: number): Snap {
    while (this.s.length > 2 && this.s[1]!.t <= t) this.s.shift();
    const [a, b] = this.s; if (!b || t <= a!.t) return a!; if (t >= b.t) return b;
    if (Math.hypot(b.x - a!.x, b.z - a!.z) > 3) return b; // dịch chuyển tức thời thì không trượt ngang màn hình
    const k = (t - a!.t) / (b.t - a!.t); return { t, x: a!.x + (b.x - a!.x) * k, y: a!.y + (b.y - a!.y) * k, z: a!.z + (b.z - a!.z) * k, yaw: b.yaw, move: k < 0.5 ? a!.move : b.move };
  }
}
export function turn(from: number, to: number, max: number): number { const d = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + Math.max(-max, Math.min(max, d)); }
