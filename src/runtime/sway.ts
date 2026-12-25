/** Chuyển động phụ cho bím tóc: chuỗi khớp có quán tính, luôn bị kéo về chỗ nằm tự nhiên trên thân người nên không xuyên vào áo. */
import * as THREE from 'three';
import type { Module } from './data.ts';

const STEP = 1 / 60, PULL = [0.3, 0.18, 0.14, 0.12], HANG = [0, 0.35, 0.7, 0.95], DRAG = 0.86, GRAVITY = 0.0012;
interface Chain { bones: THREE.Object3D[]; anchor: THREE.Object3D; rest: THREE.Vector3[]; dir: THREE.Vector3[]; len: number[]; now: THREE.Vector3[]; old: THREE.Vector3[] }

export class Sway {
  private chains: Chain[] = []; private left = 0; private started = false; private root: THREE.Object3D;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private q = new THREE.Quaternion(); private p = new THREE.Vector3();
  /** Gọi khi thân còn ở tư thế gốc, trước khi phát động tác. */
  constructor(body: THREE.Object3D, module: Module) {
    this.root = body; body.updateMatrixWorld(true);
    for (const s of module.sway ?? []) {
      const bones = s.bones.map((n) => body.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(n))), anchor = body.getObjectByName(THREE.PropertyBinding.sanitizeNodeName(s.anchor)); if (!anchor || bones.some((b) => !b)) continue;
      const list = bones as THREE.Object3D[], pos = list.map((b) => b.getWorldPosition(new THREE.Vector3()));
      this.chains.push({ bones: list, anchor, rest: pos.map((p) => anchor.worldToLocal(p.clone())), dir: list.slice(1).map((b) => b.position.clone().normalize()), len: list.slice(1).map((b) => b.position.length()), now: pos.map((p) => p.clone()), old: pos.map((p) => p.clone()) });
    }
  }
  update(dt: number): void {
    if (!this.chains.length) return;
    this.root.parent?.updateMatrixWorld(true); this.root.updateMatrixWorld(true);
    this.left = Math.min(this.left + dt, 0.1); const steps = Math.floor(this.left / STEP); this.left -= steps * STEP;
    for (const c of this.chains) {
      c.bones[0]!.getWorldPosition(c.now[0]!);
      const jump = !this.started || c.now[0]!.distanceTo(c.old[0]!) > 0.8; c.old[0]!.copy(c.now[0]!);
      if (jump) for (let i = 1; i < c.now.length; i++) { c.anchor.localToWorld(c.now[i]!.copy(c.rest[i]!)); c.old[i]!.copy(c.now[i]!); }
      for (let k = 0; k < steps; k++) for (let i = 1; i < c.now.length; i++) {
        const n = c.now[i]!, o = c.old[i]!; this.a.copy(n).sub(o).multiplyScalar(DRAG); o.copy(n); n.add(this.a); n.y -= GRAVITY;
        c.anchor.localToWorld(this.b.copy(c.rest[i]!)); // đích: chỗ nằm trên ngực, càng gần ngọn càng treo theo khớp phía trên
        this.p.copy(c.rest[i]!).sub(c.rest[i - 1]!).applyQuaternion(c.anchor.getWorldQuaternion(this.q)).add(c.now[i - 1]!); this.b.lerp(this.p, HANG[Math.min(i - 1, 3)]!); n.lerp(this.b, PULL[Math.min(i - 1, 3)]!);
        // chỉ được lệch tối đa một chút so với chỗ nằm, và không lún vào thân
        this.a.copy(n).sub(this.b); const max = 0.012 + 0.014 * i; if (this.a.length() > max) n.copy(this.b).add(this.a.setLength(max));
        c.anchor.worldToLocal(this.a.copy(n)); if (this.a.z < c.rest[i]!.z - 0.004) { this.a.z = c.rest[i]!.z - 0.004; n.copy(c.anchor.localToWorld(this.a)); }
      }
      for (let i = 0; i < c.dir.length; i++) {
        const bone = c.bones[i]!, parent = bone.parent!; parent.updateWorldMatrix(false, false); bone.updateWorldMatrix(false, false); bone.getWorldPosition(this.p);
        this.a.copy(c.now[i + 1]!).sub(this.p); if (this.a.lengthSq() < 1e-10) continue;
        this.a.normalize().applyQuaternion(parent.getWorldQuaternion(this.q).invert()); bone.quaternion.setFromUnitVectors(c.dir[i]!, this.a); bone.updateWorldMatrix(false, false);
        bone.localToWorld(this.b.copy(c.dir[i]!).multiplyScalar(c.len[i]!)); if (steps) c.now[i + 1]!.copy(this.b);
      }
    }
    this.started = true;
  }
}
