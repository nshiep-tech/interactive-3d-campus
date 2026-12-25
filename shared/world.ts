/** Dựng thế giới từ world.json và module.json: vật cản, sàn, vật thể tương tác, vùng âm học. Dùng ở cả client và server. */
import { Nav, type Bounds, type Box, type Slab } from './nav.ts';
import type { ObjectKind } from './protocol.ts';
import { ACTION_MAP, objectId, type ModuleWorldData, type WorldInstance } from './world-schema.ts';

export interface ModuleInfo extends Partial<ModuleWorldData> { id: string; category: string; size_m: [number, number, number]; glb: string }
export interface MapInfo { bounds: Bounds; spawn?: { at: [number, number]; radius: number; facing_yaw_deg: number } }
export interface WorldObject { id: string; kind: ObjectKind; instance: string; node: string; initial: string; position: [number, number, number] }
export interface Zone { key: string; name: string; x0: number; x1: number; z0: number; z1: number; y0: number; y1: number }

const EAR = 1.6;

export class World {
  readonly nav: Nav;
  readonly objects = new Map<string, WorldObject>();
  /** Chỉ số trong mảng này cộng 1 là acousticZone; 0 là ngoài trời. */
  readonly zones: Zone[] = [];
  readonly map: MapInfo;
  /** Trạng thái đang có, do phòng cập nhật. Vật thể không có mặt ở đây thì ở trạng thái ban đầu. */
  readonly states = new Map<string, string>();

  constructor(instances: readonly WorldInstance[], modules: Record<string, ModuleInfo>, map: MapInfo) {
    this.map = map;
    const boxes: Box[] = [], slabs: Slab[] = [];
    for (const w of instances) {
      const m = modules[w.module]; if (!m) throw new Error(`world.json dùng module không có: ${w.module}`);
      const q = (((Math.round(w.rotation_y_deg / 90) % 4) + 4) % 4), [px, py, pz] = w.position;
      if (Math.abs(w.rotation_y_deg - Math.round(w.rotation_y_deg / 90) * 90) > 1e-6) throw new Error(`${w.id}: góc xoay phải là bội của 90`);
      const pt = (x: number, z: number): [number, number] => (q === 0 ? [px + x, pz + z] : q === 1 ? [px + z, pz - x] : q === 2 ? [px - x, pz - z] : [px - z, pz + x]);
      const rect = (x: readonly [number, number], z: readonly [number, number]) => { const [a, b] = pt(x[0], z[0]), [c, d] = pt(x[1], z[1]); return { x0: Math.min(a, c), x1: Math.max(a, c), z0: Math.min(b, d), z1: Math.max(b, d) }; };
      const nodes = m.interactive_nodes ?? [], ids = new Map(nodes.map((n) => [n.node, objectId(w.id, n.node, nodes.length)]));
      for (const n of nodes) { const a = ACTION_MAP[n.action]; if (!a) throw new Error(`${w.module}: action lạ ${n.action}`); this.objects.set(ids.get(n.node)!, { id: ids.get(n.node)!, kind: a.kind, instance: w.id, node: n.node, initial: a.initial, position: w.position }); }
      if (m.colliders) for (const c of m.colliders) boxes.push({ ...rect(c.x, c.z), y0: py + c.y[0], y1: py + c.y[1], ...(c.when && { when: { object: ids.get(c.when.object) ?? c.when.object, state: c.when.state } }) });
      else if (m.category === 'furniture' || m.category === 'props') {
        // Đồ đạc không khai colliders: dùng hộp theo kích thước. Ghế mặt gập chỉ cản nửa sau, để đi được giữa hai hàng ghế.
        const [sx, sy, sz] = m.size_m, fold = nodes.some((n) => n.action === 'toggle_seat');
        boxes.push({ ...rect([-sx / 2, sx / 2], [-sz / 2, fold ? 0 : sz / 2]), y0: py, y1: py + sy });
      }
      for (const f of m.floors ?? []) slabs.push({ ...rect(f.x, f.z), y: py + f.y });
      for (const v of m.acousticVolumes ?? []) this.zones.push({ key: `${w.id}/${v.id}`, name: v.name, ...rect(v.x, v.z), y0: py + v.y[0], y1: py + v.y[1] });
    }
    this.zones.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    this.nav = new Nav(boxes, slabs, map.bounds, (o) => this.states.get(o) ?? this.objects.get(o)?.initial ?? '');
  }

  zoneAt(x: number, y: number, z: number): number {
    const h = y + EAR;
    return this.zones.findIndex((v) => x >= v.x0 && x <= v.x1 && z >= v.z0 && z <= v.z1 && h >= v.y0 && h <= v.y1) + 1;
  }

  /** Điểm vào cố định theo mã người, rải trong bán kính cho phép. */
  spawnFor(userId: string): { x: number; y: number; z: number; yaw: number } {
    const s = this.map.spawn ?? { at: [0, 0], radius: 0, facing_yaw_deg: 0 };
    let h = 2166136261; for (const c of userId) h = Math.imul(h ^ c.codePointAt(0)!, 16777619) >>> 0;
    const a = ((h & 0xffff) / 65536) * Math.PI * 2, r = Math.sqrt((h >>> 16) / 65536) * s.radius, x = s.at[0] + Math.sin(a) * r, z = s.at[1] + Math.cos(a) * r;
    return { x, z, y: this.nav.floorAt(x, z, 0), yaw: ((Math.round((s.facing_yaw_deg / 360) * 256) % 256) + 256) % 256 };
  }
}
