/** Đọc thế giới từ repository, cùng dữ liệu mà client tải qua /data. */
import fs from 'node:fs';
import path from 'node:path';
import { World, type ModuleInfo } from '../../shared/world.ts';

export function loadWorld(root = path.resolve(import.meta.dirname, '../..')): World {
  const rd = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), 'utf8'));
  const modules: Record<string, ModuleInfo> = {}; for (const a of rd('MASTER/ASSET_REGISTRY.json').assets as { id: string; path: string }[]) modules[a.id] = rd(`${a.path}/module.json`);
  return new World(rd('campus/world.json').instances, modules, rd('campus/campus-map.json'));
}
