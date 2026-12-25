/** Soi nhân vật bằng đúng lớp Avatar của campus: các góc nhìn, biểu cảm và chuyển động. */
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { Avatar } from '../../src/runtime/avatar.ts';
import type { Expression } from '../../src/runtime/face.ts';

const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); gl.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(gl.domElement);
const id = new URLSearchParams(location.search).get('id') ?? 'nu-2', base = `/data/assets/characters/${id}/base/`;
const module = await (await fetch(`${base}module.json`)).json(), glb: GLTF = await new GLTFLoader().loadAsync(base + module.glb);

export interface Shot { yaw: number; y: number; span: number; clip?: string; at?: number; face?: Expression; lod?: number; x?: number; talk?: boolean; move?: number; label?: string }
function shoot(shots: Shot[], cols: number, w: number, h: number): string {
  const rows = Math.ceil(shots.length / cols); gl.setSize(w * cols, h * rows); gl.setScissorTest(true);
  const out = document.createElement('canvas'); out.width = w * cols; out.height = h * rows; const c2 = out.getContext('2d')!;
  shots.forEach((s, i) => {
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#eef2f8');
    const a = new Avatar(glb, module, id); scene.add(a.root); a.root.children.at(-1)!.visible = false; a.lod(s.lod ?? 0);
    const p = { x: 0, y: 0, z: 0, yaw: 0, player: { move: s.move ?? 0, emote: 0, emoteSeq: 0, outfit: 0 } as never };
    if (s.face) a.face.set(s.face);
    a.update(p, 0, false); if (s.clip) a.animator.gesture(s.clip, 99);
    if (s.face) for (let k = 0; k < 20; k++) a.face.update(0.05, false);
    const at = s.at ?? 0.01, n = Math.ceil(at / 0.05); for (let k = 0; k < n; k++) { if (s.clip) a.animator.update({ move: s.move ?? 0, speed: 0, turn: 0, talking: false, hearing: false }, at / n), a.sway.update(at / n); else a.update(p, at / n, !!s.talk); }
    const cam = new THREE.PerspectiveCamera(20, w / h, 0.05, 40), d = s.span / 2 / Math.tan((10 * Math.PI) / 180), t = (s.yaw * Math.PI) / 180;
    const sx = s.x ?? 0; cam.position.set(sx + Math.sin(t) * d, s.y, Math.cos(t) * d); cam.lookAt(sx, s.y, 0);
    const x = (i % cols) * w, y = (rows - 1 - Math.floor(i / cols)) * h; gl.setViewport(x, y, w, h); gl.setScissor(x, y, w, h); gl.render(scene, cam);
    c2.drawImage(gl.domElement, x, Math.floor(i / cols) * h, w, h, x, Math.floor(i / cols) * h, w, h);
    if (s.label) { c2.fillStyle = '#1b2a44'; c2.font = '18px sans-serif'; c2.fillText(s.label, x + 10, Math.floor(i / cols) * h + 24); }
    a.dispose();
  });
  return out.toDataURL('image/png');
}
Object.assign(window, { shoot });
