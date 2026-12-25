/** Trang soi nhân vật 360 độ, dùng đúng lớp Avatar của campus. Mở nhan-vat/?id=nu-3. */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Move } from '../shared/protocol.ts';
import { Avatar } from '../src/runtime/avatar.ts';
import type { Expression } from '../src/runtime/face.ts';
import type { Module } from '../src/runtime/data.ts';

interface View { name: string; yaw: number; y: number; span: number; x?: number }
const PEOPLE = [['nu-3', 'Tóc tết'], ['nu-2', 'Đồng phục'], ['nu-1', 'Nữ'], ['nam-1', 'Nam']] as const;
const VIEWS: View[] = [
  { name: 'Mặt chính diện', yaw: 0, y: 0.875, span: 0.5 }, { name: '3/4 trái', yaw: 45, y: 0.875, span: 0.5 }, { name: '3/4 phải', yaw: -45, y: 0.875, span: 0.5 }, { name: 'Nghiêng trái', yaw: 90, y: 0.875, span: 0.5 }, { name: 'Nghiêng phải', yaw: -90, y: 0.875, span: 0.5 },
  { name: 'Toàn thân trước', yaw: 0, y: 0.51, span: 1.85 }, { name: 'Toàn thân sau', yaw: 180, y: 0.51, span: 1.85 }, { name: 'Kính và mắt', yaw: 15, y: 0.89, span: 0.24 }, { name: 'Bím tóc và nơ', yaw: 20, y: 0.72, span: 0.44, x: 0.06 }, { name: 'Áo và cà vạt', yaw: 0, y: 0.7, span: 0.5 },
];
const FACES: [Expression, string][] = [['binhThuong', 'Bình thường'], ['vui', 'Vui vẻ'], ['ngacNhien', 'Ngạc nhiên'], ['ngaiNgung', 'Ngại ngùng'], ['buon', 'Buồn nhẹ'], ['phaCach', 'Phá cách']];
const CLIPS: [string, string][] = [['Idle', 'Đứng thở'], ['LookAround', 'Nhìn trái phải'], ['ReadStand', 'Đứng đọc sách'], ['Read', 'Ngồi đọc sách'], ['Write', 'Viết'], ['HoldBook', 'Ôm sách'], ['HoldBookSide', 'Cầm sách'], ['AdjustGlasses', 'Chỉnh kính'], ['Walk', 'Đi'], ['Run', 'Chạy'], ['SitDown', 'Ngồi xuống'], ['Sit', 'Ngồi'], ['StandUp', 'Đứng dậy'], ['Wave', 'Vẫy chào'], ['Bow', 'Cúi chào'], ['Talk', 'Nói'], ['Listen', 'Nghe'], ['Look', 'Ngó nghiêng']];
const stage = document.querySelector<HTMLElement>('#stage')!, panel = document.querySelector<HTMLElement>('#panel')!, info = document.querySelector<HTMLElement>('#info')!, query = new URLSearchParams(location.search);
const id = PEOPLE.find(([p]) => p === query.get('id'))?.[0] ?? 'nu-3', base = new URL(`../data/assets/characters/${id}/base/`, document.baseURI);

function group(title: string, items: readonly (readonly [string, string])[], pick: (key: string) => void, on = ''): (key: string) => void {
  const h = document.createElement('h2'), row = document.createElement('div'), list: HTMLButtonElement[] = []; h.textContent = title; row.className = 'row';
  const mark = (k: string) => list.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset['key'] === k)));
  for (const [k, label] of items) { const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset['key'] = k; b.onclick = () => { mark(k); pick(k); }; list.push(b); row.append(b); }
  mark(on); panel.append(h, row); return mark;
}

async function start(): Promise<void> {
  const res = await fetch(new URL('module.json', base)); if (!res.ok) throw new Error(`Không tải được dữ liệu (${res.status})`);
  const m = await res.json() as Module & { glb: string; name: string }, glb = await new GLTFLoader().loadAsync(new URL(m.glb, base).href);
  const gl = new THREE.WebGLRenderer({ antialias: true }); gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.toneMapping = THREE.ACESFilmicToneMapping; gl.shadowMap.enabled = true; stage.prepend(gl.domElement);
  const scene = new THREE.Scene(); scene.background = new THREE.Color('#eef2f8'); scene.add(new THREE.HemisphereLight(0xffffff, 0xc8d2e0, 2)); const sun = new THREE.DirectionalLight(0xffffff, 2); sun.position.set(1.5, 4, 3); sun.castShadow = true; scene.add(sun);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.1, 64), new THREE.MeshStandardMaterial({ color: 0xdde5ef })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const a = new Avatar(glb, m, id); scene.add(a.root); const H = a.height, cam = new THREE.PerspectiveCamera(24, 1, 0.05, 30);
  const goal = { yaw: 0, pitch: 0.05, y: 0.51 * H, span: 1.85, x: 0 }, now = { ...goal }; let spin = !matchMedia('(prefers-reduced-motion: reduce)').matches, speaking = false, hearing = false, move: number = Move.Idle, clip = '', from: number = 0;
  const state = { displayName: '', characterId: id, outfit: 0x23527c, emote: 0, emoteSeq: 0 };
  const turnTo = (v: View) => { goal.yaw = goal.yaw + Math.atan2(Math.sin(v.yaw * Math.PI / 180 - goal.yaw), Math.cos(v.yaw * Math.PI / 180 - goal.yaw)); goal.pitch = 0.02; goal.y = v.y * H; goal.span = v.span; goal.x = v.x ?? 0; };
  const show = (k: string) => { clip = k; speaking = k === 'Talk'; hearing = k === 'Listen'; from = move; move = k === 'Sit' || k === 'Read' || k === 'SitDown' ? Move.Sit : k === 'Walk' ? Move.Walk : k === 'Run' ? Move.Run : Move.Idle; if (from === Move.Sit && move !== Move.Sit) a.animator.gesture('Idle', 0.01); a.animator.gesture(k, 1e9); if (k === 'Wave') a.face.set('vui', 4); };
  const rotate = document.createElement('button'), mark = () => { rotate.textContent = spin ? 'Dừng xoay' : 'Tự xoay 360°'; rotate.setAttribute('aria-pressed', String(spin)); };
  const people = group('Nhân vật', PEOPLE, (k) => { query.set('id', k); location.search = query.toString(); }, id); void people;
  const views = group('Góc nhìn', VIEWS.map((v) => [v.name, v.name] as const), (k) => { spin = false; mark(); turnTo(VIEWS.find((v) => v.name === k)!); }); rotate.type = 'button'; rotate.onclick = () => { spin = !spin; if (spin) views(''); mark(); }; panel.lastElementChild!.prepend(rotate); mark();
  const face = scene.getObjectsByProperty('isSkinnedMesh', true).some((o) => (o as THREE.Mesh).morphTargetDictionary?.['blink'] !== undefined);
  if (face) group('Biểu cảm', FACES, (k) => a.face.set(k as Expression), 'binhThuong');
  group('Động tác', CLIPS.filter(([k]) => a.animator.has(k)), show, 'Idle'); show('Idle');
  group('Mức chi tiết', [['0', 'Gần'], ['1', 'Vừa'], ['2', 'Xa']], (k) => { a.lod(Number(k)); lod = k; }, '0'); let lod = '0';
  const drag = new Map<number, { x: number; y: number }>(); let pinch = 0; const el = gl.domElement;
  el.onpointerdown = (e) => { el.setPointerCapture(e.pointerId); drag.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = 0; spin = false; mark(); views(''); };
  el.onpointermove = (e) => { const o = drag.get(e.pointerId); if (!o) return; const dx = e.clientX - o.x, dy = e.clientY - o.y; o.x = e.clientX; o.y = e.clientY; if (drag.size === 1) { goal.yaw -= dx * 0.008; goal.pitch = THREE.MathUtils.clamp(goal.pitch + dy * 0.006, -0.35, 1.2); } else { const [p, q] = [...drag.values()], d = Math.hypot(p!.x - q!.x, p!.y - q!.y); if (pinch) goal.span = THREE.MathUtils.clamp(goal.span * pinch / d, 0.2, 3); pinch = d; goal.y = THREE.MathUtils.clamp(goal.y + dy * goal.span / el.clientHeight / 2, 0, H); } };
  el.onpointerup = el.onpointercancel = (e) => { drag.delete(e.pointerId); pinch = 0; };
  el.addEventListener('wheel', (e) => { e.preventDefault(); goal.span = THREE.MathUtils.clamp(goal.span * Math.exp(e.deltaY * 0.001), 0.2, 3); }, { passive: false });
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }; new ResizeObserver(size).observe(stage); size();
  const p = { x: 0, y: 0, z: 0, yaw: 0, player: state as never }; let last = performance.now();
  const frame = (dt: number) => {
    if (spin) goal.yaw += dt * 0.5; const k = Math.min(1, dt * 7); now.yaw += (goal.yaw - now.yaw) * k; now.pitch += (goal.pitch - now.pitch) * k; now.y += (goal.y - now.y) * k; now.span += (goal.span - now.span) * k; now.x += (goal.x - now.x) * k;
    // Trang này đứng tại chỗ nên tự đưa trạng thái vào bộ điều khiển thay vì suy ra từ quãng đường.
    p.player = { ...state, move: Move.Idle } as never; a.root.position.set(0, 0, 0);
    a.animator.update({ move: move === Move.Sit ? Move.Sit : Move.Idle, speed: 0, turn: 0, talking: speaking, hearing }, dt); a.face.update(dt, speaking); a.sway.update(dt);
    const d = now.span / 2 / Math.tan(THREE.MathUtils.degToRad(12)) * Math.max(1, (now.span > 1 ? 0.55 : 1) / cam.aspect), c = Math.cos(now.pitch) * d; cam.position.set(now.x + Math.sin(now.yaw) * c, now.y + Math.sin(now.pitch) * d, Math.cos(now.yaw) * c); cam.lookAt(now.x, now.y, 0); gl.render(scene, cam);
  };
  gl.setAnimationLoop(() => { const t = performance.now(); frame(Math.min(0.1, (t - last) / 1000)); last = t; info.textContent = 'Kéo để xoay, chụm hoặc lăn chuột để phóng'; });
  Object.assign(window, { soi: { avatar: a, show, turnTo, VIEWS, CLIPS, goal, now, frame, clip: () => clip, lod: () => lod, stop: () => gl.setAnimationLoop(null) } });
}
start().catch((e: unknown) => { info.textContent = `Không mở được nhân vật: ${e instanceof Error ? e.message : String(e)}`; });
