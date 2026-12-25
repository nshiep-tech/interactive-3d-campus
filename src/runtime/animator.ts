/** Bộ điều khiển chuyển động dùng chung: đi, chạy, xoay, ngồi, đứng dậy, cử chỉ, nói, nghe. Thiếu clip nào thì bỏ qua trạng thái đó. */
import * as THREE from 'three';
import { MOVE, Move } from '../../shared/protocol.ts';
import type { Module } from './data.ts';

const FADE = 0.2;
export interface Motion { move: number; speed: number; turn: number; talking: boolean; hearing: boolean }

export class Animator {
  current = '';
  private mixer: THREE.AnimationMixer; private actions = new Map<string, THREE.AnimationAction>(); private module: Module;
  private hold = 0; private seated = false; private idle = 0; private turning = 0; private skirts: THREE.Mesh[] = []; private thighs: THREE.Object3D[] = []; private pelvis?: THREE.Object3D; private down = new THREE.Vector3(); private props = new Map<string, THREE.Object3D>(); private extra = 0;
  constructor(body: THREE.Object3D, clips: THREE.AnimationClip[], module: Module) {
    this.module = module; this.mixer = new THREE.AnimationMixer(body);
    for (const c of clips) { const a = this.mixer.clipAction(c); if (!module.clips?.[c.name]?.loop) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } this.actions.set(c.name, a); }
    body.traverse((o) => { if (o instanceof THREE.Mesh && o.morphTargetDictionary?.['sit'] !== undefined) this.skirts.push(o); if (/^Bip01_[LR]_Thigh$/.test(o.name)) this.thighs.push(o); if (o.name === 'Bip01_Pelvis') this.pelvis = o; });
    for (const n of new Set(Object.values(module.props ?? {}).flat())) { const o = body.getObjectByName(n); if (o) { o.visible = false; this.props.set(n, o); } }
    this.play('Idle', 0);
  }
  has(name: string): boolean { return this.actions.has(name); }
  private seconds(name: string): number { return this.module.clips?.[name]?.seconds ?? 2; }
  play(name: string, fade = FADE, again = false): void {
    if (name === this.current && !again) return; const a = this.actions.get(name); if (!a) return; const b = this.actions.get(this.current);
    a.reset().play(); if (b === a) return; if (fade && b) a.crossFadeFrom(b, fade, false); else b?.stop(); this.current = name;
    const show = this.module.props?.[name] ?? []; for (const [n, o] of this.props) o.visible = show.includes(n);
  }
  /** Phát một lần rồi trở về trạng thái thường; di chuyển thì hủy. */
  gesture(name: string, cap = 4): void { if (!this.actions.has(name)) return; this.play(name, FADE, true); this.hold = Math.min(this.seconds(name), cap); }
  update(m: Motion, dt: number): void {
    this.hold -= dt;
    const walking = (m.move === Move.Walk || m.move === Move.Run) && m.speed > 0.25, sitting = m.move === Move.Sit;
    if (sitting) {
      if (!this.seated) { this.seated = true; this.gesture(this.has('SitDown') ? 'SitDown' : 'Sit', 9); }
      else if (this.hold <= 0) this.play('Sit', 0.3);
    } else if (this.seated) {
      this.seated = false; if (!walking) this.gesture('StandUp', 9);
    } else if (walking) {
      this.hold = 0; const run = m.move === Move.Run, n = run ? 'Run' : 'Walk'; this.play(n);
      const v = run ? MOVE.run : MOVE.walk, use = m.speed > v * 0.75 ? v : m.speed, a = this.actions.get(n); if (a) a.timeScale = use / (this.module.clips?.[n]?.speed_mps ?? v);
    } else if (this.hold <= 0) {
      this.turning = Math.abs(m.turn) > 1.2 ? 0.35 : this.turning - dt;
      this.idle = m.talking || m.hearing || this.turning > 0 ? 0 : this.idle + dt;
      const turn = this.turning > 0 ? (this.current === 'TurnL' || this.current === 'TurnR' ? this.current : m.turn > 0 ? 'TurnL' : 'TurnR') : '';
      if (turn && this.has(turn)) { this.play(turn, 0.12); const a = this.actions.get(turn)!; if (!a.isRunning()) a.reset().play(); }
      else if (m.talking) this.play('Talk');
      else if (m.hearing && this.has('Listen')) this.play('Listen', 0.35);
      else if (this.module.idle_extras?.length && this.idle > 12) { this.idle = 0; this.gesture(this.module.idle_extras[this.extra++ % this.module.idle_extras.length]!, 16); }
      else this.play(this.idle % 24 > 12 && this.has('IdleLong') ? 'IdleLong' : 'Idle', 0.4);
    }
    this.mixer.update(dt);
    // Váy phủ lên đùi theo độ gập thật của cả hai chân, nên khớp ở mọi lúc ngồi xuống và đứng dậy.
    if (this.skirts.length && this.thighs.length === 2) {
      const bend = Math.min(...this.thighs.map((t) => { this.down.set(0, -1, 0).applyQuaternion(t.quaternion); return Math.atan2(this.down.z, -this.down.y); })), w = THREE.MathUtils.smoothstep(bend, 0.3, 0.85);
      const pitch = this.module.skirt_pitch; let k = 0;
      if (pitch && this.pelvis) { this.down.set(0, 1, 0).applyQuaternion(this.pelvis.quaternion); k = THREE.MathUtils.clamp((Math.atan2(this.down.z, this.down.y) - pitch.sit) / (pitch.bend - pitch.sit || 1), 0, 1); }
      for (const m of this.skirts) { const d = m.morphTargetDictionary!, v = m.morphTargetInfluences!; v[d['sit']!] = w * (1 - k); if (d['bend'] !== undefined) v[d['bend']] = w * k; }
    }
  }
  dispose(): void { this.mixer.stopAllAction(); }
}
