/** Bộ điều khiển nét mặt: chớp mắt, biểu cảm, khẩu hình khi nói. Nhân vật không có biến hình thì không làm gì. */
import * as THREE from 'three';

export const EXPRESSIONS = ['binhThuong', 'vui', 'ngacNhien', 'buon', 'ngaiNgung', 'phaCach'] as const;
export type Expression = (typeof EXPRESSIONS)[number];
const MOUTH = ['aa', 'oo', 'mim'];

export class FaceController {
  private meshes: THREE.Mesh[] = []; private weights = new Map<string, number>(); private now: Expression = 'binhThuong'; private left = 0; private blinkIn = 2; private blink = 0; private t = 0;
  constructor(body: THREE.Object3D) { body.traverse((o) => { if (o instanceof THREE.Mesh && o.morphTargetDictionary?.['blink'] !== undefined) this.meshes.push(o); }); }
  get expression(): Expression { return this.now; }
  /** Giữ biểu cảm trong `seconds` giây; bỏ trống là giữ tới khi đổi. */
  set(name: Expression, seconds = Infinity): void { this.now = name; this.left = seconds; }
  update(dt: number, talking: boolean): void {
    if (!this.meshes.length) return;
    this.t += dt; this.left -= dt; if (this.left <= 0) this.now = 'binhThuong';
    this.blinkIn -= dt; if (this.blinkIn <= 0) { this.blink = 0.16; this.blinkIn = 2 + Math.random() * 3.5; }
    this.blink = Math.max(0, this.blink - dt);
    const eyesBusy = this.now === 'vui' || this.now === 'phaCach' || this.now === 'ngaiNgung';
    const want: Record<string, number> = { [this.now]: 1 };
    if (talking) { const a = Math.max(0, Math.sin(this.t * 13)) * (0.55 + 0.45 * Math.sin(this.t * 4.3)); want['aa'] = Math.max(0, a); want['oo'] = Math.max(0, Math.sin(this.t * 7.1 + 1)) * 0.35; }
    const k = Math.min(1, dt * 14);
    for (const name of [...EXPRESSIONS.slice(1), ...MOUTH]) { const w = this.weights.get(name) ?? 0; this.weights.set(name, w + ((want[name] ?? 0) - w) * (MOUTH.includes(name) ? Math.min(1, dt * 30) : k)); }
    this.weights.set('blink', eyesBusy ? 0 : Math.sin((this.blink / 0.16) * Math.PI));
    for (const m of this.meshes) for (const [name, w] of this.weights) { const i = m.morphTargetDictionary![name]; if (i !== undefined) m.morphTargetInfluences![i] = w; }
  }
}
