/** Dựng thế giới tĩnh: gộp lưới theo vật liệu, ghế dùng InstancedMesh, cửa xoay theo trạng thái, mặt đất tạm theo bản đồ. */
import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { objectId } from '../../shared/world-schema.ts';
import type { CampusData, CampusMap, Module } from './data.ts';

interface Part { node: string | null; geometry: THREE.BufferGeometry; material: THREE.Material; pivot: THREE.Matrix4 }

/** Gộp mọi lưới cùng vật liệu, giữ riêng từng nút tương tác để còn xoay được. */
function parts(scene: THREE.Object3D, m: Module): Part[] {
  scene.updateMatrixWorld(true); const names = new Set((m.interactive_nodes ?? []).map((n) => n.node)), groups = new Map<string, { node: string | null; pivot: THREE.Matrix4; material: THREE.Material; list: THREE.BufferGeometry[] }>();
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return; let a: THREE.Object3D | null = o; while (a && !names.has(a.name)) a = a.parent; const node = a?.name ?? null, pivot = a ? a.matrixWorld.clone() : new THREE.Matrix4(), material = o.material as THREE.Material;
    let g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(pivot.clone().invert().multiply(o.matrixWorld)); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && !(k === 'uv' && 'map' in material && material.map)) g.deleteAttribute(k);
    const key = `${node}|${material.uuid}`; let q = groups.get(key); if (!q) groups.set(key, (q = { node, pivot, material, list: [] })); q.list.push(g);
  });
  return [...groups.values()].map((q) => ({ node: q.node, pivot: q.pivot, material: q.material, geometry: mergeGeometries(q.list)! }));
}

function paving(kind: 'grass' | 'path', size: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d')!; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  g.fillStyle = kind === 'grass' ? '#8fb573' : '#c9c2b3'; g.fillRect(0, 0, 256, 256);
  if (kind === 'grass') for (let i = 0; i < 2600; i++) { g.fillStyle = ['#84aa69', '#9bc07f', '#8ab06e'][i % 3]!; g.fillRect(rnd() * 256, rnd() * 256, 2 + rnd() * 3, 2 + rnd() * 4); }
  else { for (let i = 0; i < 16; i++) { g.fillStyle = ['#c3bbab', '#cfc8ba', '#c7c0b0'][Math.floor(rnd() * 3)]!; g.fillRect((i % 4) * 64, Math.floor(i / 4) * 64, 64, 64); } g.strokeStyle = '#a89f8d'; g.lineWidth = 2; for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, 256); g.moveTo(0, i * 64); g.lineTo(256, i * 64); g.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.setScalar(1 / size); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
/** Hình phẳng theo tọa độ thế giới; uv tính bằng mét. */
function flat(rects: [number, number, number, number][], y: number): THREE.BufferGeometry {
  const p: number[] = [], n: number[] = [], u: number[] = []; for (const [x0, x1, z0, z1] of rects) for (const [x, z] of [[x0, z0], [x0, z1], [x1, z1], [x0, z0], [x1, z1], [x1, z0]] as const) { p.push(x, y, z); n.push(0, 1, 0); u.push(x, z); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}
function ground(map: CampusMap): THREE.Object3D {
  const root = new THREE.Group(), b = map.bounds, add = (g: THREE.BufferGeometry, m: THREE.Material) => { const q = new THREE.Mesh(g, m); q.receiveShadow = true; root.add(q); };
  add(flat([[b.x[0] - 60, b.x[1] + 60, b.z[0] - 60, b.z[1] + 60]], -0.02), new THREE.MeshStandardMaterial({ map: paving('grass', 4), roughness: 1 })); const roads: [number, number, number, number][] = [], squares: [number, number, number, number][] = [];
  for (const p of map.paths) for (let i = 1; i < p.points.length; i++) { const [a, c] = [p.points[i - 1]!, p.points[i]!], h = p.width / 2; roads.push([Math.min(a[0], c[0]) - h, Math.max(a[0], c[0]) + h, Math.min(a[1], c[1]) - (a[1] === c[1] ? h : 0), Math.max(a[1], c[1]) + (a[1] === c[1] ? h : 0)]); }
  for (const o of map.open_areas) squares.push([o.x[0], o.x[1], o.z[0], o.z[1]]); const layer = (f: number) => ({ polygonOffset: true, polygonOffsetFactor: f, polygonOffsetUnits: f });
  add(flat(roads, 0), new THREE.MeshStandardMaterial({ map: paving('path', 4), roughness: 0.95, ...layer(-1) })); add(flat(squares, 0.004), new THREE.MeshStandardMaterial({ map: paving('path', 8), color: '#e8dfd0', roughness: 0.95, ...layer(-2) })); return root;
}

export interface Scenery { root: THREE.Object3D; /** Lưới chắn camera. */ solid: THREE.Object3D[]; setState(objectId: string, state: string): void }
export function buildScenery(data: CampusData, glb: Map<string, GLTF>): Scenery {
  const root = new THREE.Group(), solid: THREE.Object3D[] = [], movers = new Map<string, { o: THREE.Object3D[]; axis: 'x' | 'y' | 'z'; rad: number }>(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1); root.add(ground(data.map));
  const by = new Map<string, typeof data.instances>(); for (const i of data.instances) (by.get(i.module) ?? by.set(i.module, []).get(i.module)!).push(i);
  for (const [id, list] of by) {
    const m = data.modules[id]!, nodes = m.interactive_nodes ?? [], at = list.map((i) => new THREE.Matrix4().compose(new THREE.Vector3(...i.position), new THREE.Quaternion().setFromAxisAngle(up, (i.rotation_y_deg * Math.PI) / 180), one));
    for (const p of parts(glb.get(id)!.scene, m)) {
      const clear = p.material.transparent;
      if (list.length > 3) { const q = new THREE.InstancedMesh(p.geometry, p.material, list.length); at.forEach((a, k) => q.setMatrixAt(k, a.clone().multiply(p.pivot))); q.computeBoundingSphere(); q.castShadow = q.receiveShadow = true; root.add(q); continue; }
      list.forEach((i, k) => {
        const holder = new THREE.Group(); holder.applyMatrix4(at[k]!.clone().multiply(p.pivot)); const q = new THREE.Mesh(p.geometry, p.material), swing = new THREE.Group(); swing.add(q); holder.add(swing); q.castShadow = !clear; q.receiveShadow = true; root.add(holder); if (m.category === 'buildings' && !clear) solid.push(q);
        const n = p.node ? nodes.find((z) => z.node === p.node) : undefined; if (n?.axis) { const key = objectId(i.id, n.node, nodes.length); let v = movers.get(key); if (!v) movers.set(key, (v = { o: [], axis: n.axis, rad: ((n.angle_deg ?? 0) * Math.PI) / 180 })); v.o.push(swing); }
      });
    }
  }
  const setState = (id: string, s: string) => { const v = movers.get(id); if (v) for (const o of v.o) o.rotation[v.axis] = s === 'open' ? v.rad : 0; };
  for (const o of data.world.objects.values()) setState(o.id, data.world.states.get(o.id) ?? o.initial); root.updateMatrixWorld(true); return { root, solid, setState };
}
