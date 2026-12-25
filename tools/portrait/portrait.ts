import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Avatar } from '../../src/runtime/avatar.ts';
const W = 480, H = 640, gl = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); gl.setSize(W, H); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.shadowMap.enabled = true; document.body.append(gl.domElement);
Object.assign(window, { async portrait(id: string): Promise<string> {
  const s = new THREE.Scene(), b = `/data/assets/characters/${id}/base/`, m = await (await fetch(`${b}module.json`)).json(), g = await new GLTFLoader().loadAsync(b + m.glb), a = new Avatar(g, m, id); s.environment = new THREE.PMREMGenerator(gl).fromScene(new RoomEnvironment(), 0.04).texture; s.environmentIntensity = 0.8;
  const l = new THREE.DirectionalLight('#fff4e0', 2.2); l.position.set(1.5, 3, 3); s.add(l, a.root); a.root.children.at(-1)!.visible = false; const p = { x: 0, y: 0, z: 0, yaw: 0.35, player: { move: 0, emote: 0, emoteSeq: 0, outfit: 0 } as never }; a.update(p, 0, false); a.update(p, 0.6, false);
  const c = new THREE.PerspectiveCamera(24, W / H, 0.1, 20); c.position.set(0, 1.15, 5); c.lookAt(0, m.height_m / 2 + 0.02, 0); gl.render(s, c); return gl.domElement.toDataURL('image/webp', 0.88);
} });
