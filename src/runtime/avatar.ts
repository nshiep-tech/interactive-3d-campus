/** Một nhân vật trên màn hình: ba mức chi tiết, chuyển động theo tốc độ thật để chân không trượt. */
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { Emote, Move, type PlayerState } from '../../shared/protocol.ts';
import { Animator } from './animator.ts';
import { FaceController, type Expression } from './face.ts';
import { Sway } from './sway.ts';
import { applyToon } from './toon.ts';
import type { Module } from './data.ts';

const EMOTES: Partial<Record<Emote, string>> = { [Emote.Wave]: 'Wave', [Emote.Talk]: 'Talk', [Emote.Look]: 'Look', [Emote.Nod]: 'Nod' };
const FACES: Partial<Record<Emote, Expression>> = { [Emote.Wave]: 'vui', [Emote.Look]: 'ngacNhien' };
export class Avatar {
  readonly root = new THREE.Group(); readonly height: number; readonly characterId: string;
  readonly animator: Animator; readonly face: FaceController; readonly sway: Sway;
  private emoteSeq = -1; private lods: THREE.Object3D[]; private ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; private last = new THREE.Vector3(NaN, 0, 0); private lastYaw = NaN; private speed = 0; private turn = 0; private talkLeft = 0; private hearLeft = 0; private free: () => void = () => {};
  constructor(g: GLTF, m: Module, id: string) {
    this.characterId = id; this.height = m.height_m ?? 1.7; const body = clone(g.scene); this.root.add(body);
    this.lods = ['LOD0', 'LOD1', 'LOD2'].map((n) => body.getObjectByName(n)!);
    if (m.shading === 'toon') this.free = applyToon(body);
    body.traverse((o) => { if (o instanceof THREE.SkinnedMesh) { o.castShadow = !o.name.endsWith('_line'); o.receiveShadow = true; o.frustumCulled = false; } });
    this.sway = new Sway(body, m); this.animator = new Animator(body, g.animations, m); this.face = new FaceController(body);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.4, 40), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.015; this.root.add(this.ring); this.lod(0);
  }
  lod(k: number): void { this.lods.forEach((o, i) => (o.visible = i === k)); }
  update(p: { x: number; y: number; z: number; yaw: number; player: PlayerState }, dt: number, speaking: boolean, hearing = false): void {
    const s = p.player, d = Number.isNaN(this.last.x) ? 0 : Math.hypot(p.x - this.last.x, p.z - this.last.z); this.last.set(p.x, p.y, p.z);
    const turned = Number.isNaN(this.lastYaw) ? 0 : Math.atan2(Math.sin(p.yaw - this.lastYaw), Math.cos(p.yaw - this.lastYaw)); this.lastYaw = p.yaw;
    if (dt > 0) { this.speed += (Math.min(d / dt, 6) - this.speed) * Math.min(1, dt * 12); this.turn += (turned / dt - this.turn) * Math.min(1, dt * 12); }
    this.root.position.set(p.x, this.root.position.y + (p.y - this.root.position.y) * (Math.abs(p.y - this.root.position.y) > 1 ? 1 : Math.min(1, dt * 14)), p.z); this.root.rotation.y = p.yaw; this.ring.material.color.setHex(s.outfit & 0xffffff);
    if (this.emoteSeq < 0) this.emoteSeq = s.emoteSeq; else if (s.emoteSeq !== this.emoteSeq) { this.emoteSeq = s.emoteSeq; const c = EMOTES[s.emote]; if (c && s.move === Move.Idle) { this.animator.gesture(this.animator.has(c) ? c : 'Look'); const f = FACES[s.emote]; if (f) this.face.set(f, 3); } }
    this.talkLeft = speaking ? 0.8 : this.talkLeft - dt; this.hearLeft = hearing ? 0.8 : this.hearLeft - dt;
    this.animator.update({ move: s.move, speed: this.speed, turn: this.turn, talking: this.talkLeft > 0, hearing: this.hearLeft > 0 }, dt);
    this.face.update(dt, this.talkLeft > 0); this.sway.update(dt);
  }
  bone(name: string): THREE.Object3D | undefined { return this.root.getObjectByName(name); }
  dispose(): void { this.animator.dispose(); this.free(); this.ring.geometry.dispose(); this.ring.material.dispose(); this.root.traverse((o) => { if (o instanceof THREE.SkinnedMesh) o.skeleton.dispose(); }); this.root.removeFromParent(); }
}
