/** E01: nạp campus, vẽ thế giới và nhân vật. Không biết gì về mạng: chỉ nhận dữ liệu frame(). */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { NetClient } from '../../shared/app-contract.ts';
import { Avatar } from './avatar.ts';
import { Keyboard, OrbitCamera } from './controls.ts';
import { loadData, type CampusData } from './data.ts';
import { buildScenery, type Scenery } from './scenery.ts';

type Frame = ReturnType<NetClient['frame']>;
export interface Runtime {
  readonly data: CampusData; readonly orbit: OrbitCamera; readonly keyboard: Keyboard; readonly scenery: Scenery; readonly avatars: ReadonlyMap<string, Avatar>;
  /** Cộng bàn phím với cần ảo rồi xoay theo camera, ra hướng đi trong hệ thế giới. */
  input(stick: { x: number; y: number; run: boolean }): { x: number; z: number; run: boolean };
  render(dt: number, frame: Frame, selfId: string, speaking: (id: string) => boolean, overhead: (id: string, at: { left: number; top: number; visible: boolean }) => void): void;
  stats(): { calls: number; triangles: number; fps: number };
}
export class NoWebGL extends Error {}

export async function createRuntime(host: HTMLElement, typing: () => boolean, progress: (k: number) => void): Promise<Runtime> {
  let gl: THREE.WebGLRenderer; try { gl = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); } catch { throw new NoWebGL('Trình duyệt không bật WebGL'); }
  const canvas = gl.domElement; canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'; host.append(canvas); let ratio = Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1.5 : 2);
  gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 0.95; gl.shadowMap.enabled = true; const orbit = new OrbitCamera(canvas), size = () => { gl.setPixelRatio(ratio); gl.setSize(host.clientWidth || innerWidth, host.clientHeight || innerHeight, false); orbit.camera.aspect = (host.clientWidth || innerWidth) / (host.clientHeight || innerHeight); orbit.camera.updateProjectionMatrix(); }; size(); addEventListener('resize', size);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#dfeaf4'); scene.fog = new THREE.Fog('#dfeaf4', 90, 260); const pm = new THREE.PMREMGenerator(gl); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.5; pm.dispose();
  const sun = new THREE.DirectionalLight('#fff4e0', 2.3), R = 24; sun.castShadow = true; sun.shadow.mapSize.setScalar(2048); Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 120 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target, new THREE.HemisphereLight('#eaf3ff', '#b9b39f', 0.25));

  progress(0.03); const data = await loadData(), need = new Set([...data.instances.map((i) => i.module), ...Object.values(data.modules).filter((m) => m.category === 'characters').map((m) => m.id)]), glb = new Map<string, GLTF>(), loader = new GLTFLoader(); let done = 0;
  await Promise.all([...need].map(async (id) => { glb.set(id, await loader.loadAsync(data.modules[id]!.url)); progress(0.05 + (0.85 * ++done) / need.size); }));
  const scenery = buildScenery(data, glb); scene.add(scenery.root); orbit.block(scenery.solid); const avatars = new Map<string, Avatar>(), keyboard = new Keyboard(typing), head = new THREE.Vector3(), base = Object.values(data.modules).filter((m) => m.category === 'characters'); let fps = 60, slow = 0;
  await gl.compileAsync(scene, orbit.camera); progress(1);

  return {
    data, orbit, keyboard, scenery, avatars,
    input(s) { const k = typing() ? { x: 0, y: 0, run: false } : keyboard.move, x = k.x + s.x, y = k.y + s.y, n = Math.max(1, Math.hypot(x, y)), sn = Math.sin(orbit.yaw), cs = Math.cos(orbit.yaw); return { x: (y * sn - x * cs) / n, z: (y * cs + x * sn) / n, run: k.run || s.run }; },
    render(dt, frame, selfId, speaking, overhead) {
      for (const [id, a] of avatars) if (!frame.has(id) || frame.get(id)!.player.characterId !== a.characterId) { a.dispose(); avatars.delete(id); }
      const me = frame.get(selfId), order: { id: string; d: number }[] = [];
      for (const [id, p] of frame) { let a = avatars.get(id); if (!a) { const m = data.modules[p.player.characterId] ?? base[0]!; a = new Avatar(glb.get(m.id)!, m, p.player.characterId); a.root.position.set(p.x, p.y, p.z); avatars.set(id, a); scene.add(a.root); } a.update(p, dt, speaking(id), [...frame].some(([o, q]) => o !== id && speaking(o) && Math.hypot(q.x - p.x, q.z - p.z) < 3)); order.push({ id, d: me ? Math.hypot(p.x - me.x, p.z - me.z) : 0 }); }
      order.sort((a, b) => a.d - b.d).forEach((o, i) => avatars.get(o.id)!.lod(o.id === selfId || (i < 4 && o.d < 8) ? 0 : o.d < 25 && i < 12 ? 1 : 2));
      if (me) { const y = avatars.get(selfId)!.root.position.y; orbit.follow(me.x, y, me.z, dt); sun.target.position.set(Math.round(me.x), y, Math.round(me.z)); sun.position.copy(sun.target.position).add(head.set(18, 42, 26)); }
      gl.render(scene, orbit.camera);
      for (const [id, a] of avatars) { head.copy(a.root.position); head.y += a.height + 0.22; const far = head.distanceTo(orbit.camera.position); head.project(orbit.camera); overhead(id, { left: ((head.x + 1) / 2) * canvas.clientWidth, top: ((1 - head.y) / 2) * canvas.clientHeight, visible: head.z < 1 && far < 40 && Math.abs(head.x) < 1.1 && Math.abs(head.y) < 1.1 }); }
      if (dt > 0 && dt < 0.5) { fps += (1 / dt - fps) * 0.05; slow = fps < 28 ? slow + dt : 0; if (slow > 4 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.75); slow = 0; size(); } } // máy yếu: giảm độ phân giải, không giảm nội dung
    },
    stats: () => ({ calls: gl.info.render.calls, triangles: gl.info.render.triangles, fps: Math.round(fps) }),
  };
}
