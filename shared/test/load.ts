import fs from 'node:fs';
import { World, type ModuleInfo } from '../world.ts';
const rd = (f: string) => JSON.parse(fs.readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8'));
/** Thế giới thật của repository, cho kiểm thử. */
export function realWorld(): World {
  const reg = rd('MASTER/ASSET_REGISTRY.json').assets as { id: string; path: string }[], modules: Record<string, ModuleInfo> = {};
  for (const a of reg) modules[a.id] = rd(`${a.path}/module.json`);
  return new World(rd('campus/world.json').instances, modules, rd('campus/campus-map.json'));
}
