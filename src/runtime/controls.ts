/** Bàn phím và camera góc nhìn thứ ba. Camera không đi xuyên tường. */
import * as THREE from 'three';

const KEYS: Record<string, [number, number]> = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
export class Keyboard {
  private down = new Set<string>();
  constructor(typing: () => boolean) { addEventListener('keydown', (e) => { if (typing() || e.ctrlKey || e.metaKey || e.altKey) { this.down.clear(); return; } if (e.code in KEYS) e.preventDefault(); this.down.add(e.code); }); addEventListener('keyup', (e) => this.down.delete(e.code)); addEventListener('blur', () => this.down.clear()); }
  clear(): void { this.down.clear(); }
  get move(): { x: number; y: number; run: boolean } { let x = 0, y = 0; for (const k of this.down) { const v = KEYS[k]; if (v) { x += v[0]; y += v[1]; } } return { x: Math.sign(x), y: Math.sign(y), run: this.down.has('ShiftLeft') || this.down.has('ShiftRight') }; }
}
export class OrbitCamera {
  readonly camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
  /** Hướng nhìn trên mặt đất: 0 là +Z, tăng dần về +X, giống yaw của nhân vật. */
  yaw = Math.PI; pitch = 0.24; distance = 4.2;
  private shown = 4.2; private ray = new THREE.Raycaster(); private pts = new Map<number, { x: number; y: number }>(); private solid: THREE.Object3D[] = [];
  constructor(el: HTMLElement) {
    el.style.touchAction = 'none'; el.addEventListener('contextmenu', (e) => e.preventDefault()); el.addEventListener('pointerdown', (e) => { this.pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); try { el.setPointerCapture(e.pointerId); } catch { /* con trỏ đã nhả */ } });
    const up = (e: PointerEvent) => this.pts.delete(e.pointerId); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('pointermove', (e) => { const p = this.pts.get(e.pointerId); if (!p) return; const others = [...this.pts].filter(([i]) => i !== e.pointerId); if (others.length) { const o = others[0]![1], a = Math.hypot(p.x - o.x, p.y - o.y), b = Math.hypot(e.clientX - o.x, e.clientY - o.y); if (a > 10 && b > 10) this.zoom(a / b); } else { const k = e.pointerType === 'touch' ? 0.006 : 0.0045; this.yaw -= (e.clientX - p.x) * k; this.pitch = Math.min(1.2, Math.max(-0.35, this.pitch + (e.clientY - p.y) * k)); } p.x = e.clientX; p.y = e.clientY; });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(Math.exp(e.deltaY * 0.001)); }, { passive: false });
  }
  private zoom(k: number): void { this.distance = Math.min(9, Math.max(1.6, this.distance * k)); }
  block(solid: THREE.Object3D[]): void { this.solid = solid; }
  follow(x: number, y: number, z: number, dt: number): void {
    const eye = new THREE.Vector3(x, y + 1.55, z), c = Math.cos(this.pitch), back = new THREE.Vector3(-Math.sin(this.yaw) * c, Math.sin(this.pitch), -Math.cos(this.yaw) * c); this.ray.set(eye, back); this.ray.far = this.distance + 0.3; const hit = this.ray.intersectObjects(this.solid, false)[0];
    let want = hit ? Math.max(0.5, hit.distance - 0.3) : this.distance; if (back.y < 0) want = Math.min(want, (eye.y - y - 0.2) / -back.y); this.shown = want < this.shown ? want : this.shown + (want - this.shown) * Math.min(1, dt * 6);
    this.camera.position.copy(eye).addScaledVector(back, this.shown); this.camera.lookAt(eye);
  }
}
