/** Một nhân vật trên màn hình: ba mức chi tiết, chuyển động theo tốc độ thật để chân không trượt. */
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Emote, MOVE, Move, type PlayerState } from '../../shared/protocol.ts';
import type { Module } from './data.ts';

const EMOTES: Partial<Record<Emote, string>> = { [Emote.Wave]: 'Wave', [Emote.Talk]: 'Talk', [Emote.Look]: 'Look', [Emote.Nod]: 'Look' }, FADE = 0.2;
export class Avatar {
  readonly root = new THREE.Group(); readonly height: number; readonly characterId: string;
  private mixer: THREE.AnimationMixer; private actions = new Map<string, THREE.AnimationAction>(); private now = ''; private emoteSeq = -1; private emoteLeft = 0; private lods: THREE.Object3D[]; private module: Module; private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; private last = new THREE.Vector3(NaN, 0, 0); private speed = 0; private talkLeft = 0;
  constructor(g: GLTF, m: Module, id: string) {
    this.module = m; this.characterId = id; this.height = m.height_m ?? 1.7; const body = clone(g.scene); this.root.add(body); this.mixer = new THREE.AnimationMixer(body);
    this.lods = ['LOD0', 'LOD1', 'LOD2'].map((n) => body.getObjectByName(n)!); body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; } });
    for (const c of g.animations) { const a = this.mixer.clipAction(c); if (!m.clips?.[c.name]?.loop) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } this.actions.set(c.name, a); }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.4, 40), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.015; this.root.add(this.ring); this.lod(0); this.play('Idle', 0);
  }
  private play(n: string, fade = FADE): void { if (n === this.now) return; const a = this.actions.get(n); if (!a) return; const b = this.actions.get(this.now); a.reset().play(); if (fade && b) a.crossFadeFrom(b, fade, false); else b?.stop(); this.now = n; }
  lod(k: number): void { this.lods.forEach((o, i) => (o.visible = i === k)); }
  update(p: { x: number; y: number; z: number; yaw: number; player: PlayerState }, dt: number, speaking: boolean): void {
    const s = p.player, d = Number.isNaN(this.last.x) ? 0 : Math.hypot(p.x - this.last.x, p.z - this.last.z); this.last.set(p.x, p.y, p.z); if (dt > 0) this.speed += (Math.min(d / dt, 6) - this.speed) * Math.min(1, dt * 12);
    this.root.position.set(p.x, this.root.position.y + (p.y - this.root.position.y) * (Math.abs(p.y - this.root.position.y) > 1 ? 1 : Math.min(1, dt * 14)), p.z); this.root.rotation.y = p.yaw; this.ring.material.color.setHex(s.outfit & 0xffffff);
    if (this.emoteSeq < 0) this.emoteSeq = s.emoteSeq; else if (s.emoteSeq !== this.emoteSeq) { this.emoteSeq = s.emoteSeq; const c = EMOTES[s.emote]; if (c && s.move === Move.Idle) { this.now = ''; this.play(c); this.emoteLeft = Math.min(this.module.clips?.[c]?.seconds ?? 2, 4); } }
    this.emoteLeft -= dt; this.talkLeft = speaking ? 0.8 : this.talkLeft - dt;
    if ((s.move === Move.Walk || s.move === Move.Run) && this.speed > 0.25) { this.emoteLeft = 0; const run = s.move === Move.Run, n = run ? 'Run' : 'Walk'; this.play(n); const v = run ? MOVE.run : MOVE.walk, use = this.speed > v * 0.75 ? v : this.speed; this.actions.get(n)!.timeScale = use / (this.module.clips?.[n]?.speed_mps ?? v); }
    else if (this.emoteLeft <= 0) this.play(this.talkLeft > 0 ? 'Talk' : 'Idle');
    this.mixer.update(dt);
  }
  bone(name: string): THREE.Object3D | undefined { return this.root.getObjectByName(name); }
  dispose(): void { this.mixer.stopAllAction(); this.ring.geometry.dispose(); this.ring.material.dispose(); this.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); }); this.root.removeFromParent(); }
}
