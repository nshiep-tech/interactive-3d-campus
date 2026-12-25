/** Tải dữ liệu campus đã duyệt: sổ tài sản, world.json, bản đồ và module.json. */
import { World, type MapInfo, type ModuleInfo } from '../../shared/world.ts';
import type { WorldInstance } from '../../shared/world-schema.ts';

export interface Clip { seconds: number; loop: boolean; speed_mps?: number }
export interface Module extends ModuleInfo { url: string; height_m?: number; /** Độ nghiêng hông (rad) ứng với hai biến hình váy. */ skirt_pitch?: { sit: number; bend: number }; /** Vật cầm tay hiện theo động tác. */ props?: Record<string, string[]>; /** Việc tự làm khi đứng yên lâu. */ idle_extras?: string[]; /** Chuỗi khớp đung đưa. */ sway?: { anchor: string; bones: string[] }[]; shading?: string; head_bone?: string; clips?: Record<string, Clip>; lods?: Record<string, { node: string }>; interactive_nodes?: (NonNullable<ModuleInfo['interactive_nodes']>[number] & { axis?: 'x' | 'y' | 'z'; angle_deg?: number })[] }
export interface CampusMap extends MapInfo { paths: { id: string; width: number; points: [number, number][] }[]; open_areas: { id: string; x: [number, number]; z: [number, number] }[]; building_pads?: { id: string; center?: [number, number]; size?: [number, number]; x?: [number, number]; z?: [number, number] }[] }
export interface CampusData { world: World; instances: WorldInstance[]; modules: Record<string, Module>; map: CampusMap }

/** Nhân vật chưa vào sổ tài sản cho tới khi T-0007 được nghiệm thu; tạm nạp theo đường dẫn cố định, trùng CHARACTERS trong server/app/config.ts. */
const CHARACTERS = [{ id: 'nam-1', path: 'assets/characters/nam-1/base' }, { id: 'nu-1', path: 'assets/characters/nu-1/base' }, { id: 'nu-2', path: 'assets/characters/nu-2/base' }, { id: 'nu-3', path: 'assets/characters/nu-3/base' }];
const get = async <T>(p: string): Promise<T> => { const r = await fetch(new URL(p, document.baseURI)); if (!r.ok) throw new Error(`Không tải được ${p} (${r.status})`); return r.json() as Promise<T>; };
export async function loadData(): Promise<CampusData> {
  const [reg, w, map] = await Promise.all([get<{ assets: { id: string; path: string }[] }>('data/registry.json'), get<{ instances: WorldInstance[] }>('data/world.json'), get<CampusMap>('data/map.json')]);
  const list = [...reg.assets, ...CHARACTERS.filter((c) => !reg.assets.some((a) => a.id === c.id))], mods = await Promise.all(list.map(async (a) => { const m = await get<Module>(`data/${a.path}/module.json`); return [a.id, { ...m, url: new URL(`data/${a.path}/${m.glb}`, document.baseURI).href }] as const; }));
  const modules = Object.fromEntries(mods); return { world: new World(w.instances, modules, map), instances: w.instances, modules, map };
}
