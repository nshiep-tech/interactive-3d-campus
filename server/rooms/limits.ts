/** Thùng token: nạp đều theo thời gian, dồn tối đa cap. */
export class Bucket {
  private left: number; private at: number;
  private perMs: number; private cap: number;
  constructor(perSecond: number, cap: number, now: number) { this.perMs = perSecond / 1000; this.cap = cap; this.left = cap; this.at = now; }
  take(now: number): boolean {
    this.left = Math.min(this.cap, this.left + (now - this.at) * this.perMs); this.at = now;
    if (this.left < 1) return false; this.left -= 1; return true;
  }
}
/** Tối đa n lần trong mỗi khoảng ms gần nhất. */
export class Window {
  private hits: number[] = []; private n: number; private ms: number;
  constructor(n: number, ms: number) { this.n = n; this.ms = ms; }
  take(now: number): boolean { while (this.hits.length && now - this.hits[0]! >= this.ms) this.hits.shift(); if (this.hits.length >= this.n) return false; this.hits.push(now); return true; }
}
