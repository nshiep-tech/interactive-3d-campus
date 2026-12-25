#!/usr/bin/env node
// Đặt một tòa nhà vào nền đất và đặt nội thất theo anchors của nó, ghi vào campus/world.json.
// Dùng: node scripts/place.mjs <id tòa nhà> <id nền đất> [--rotation độ] [--dry]
// Chạy lại thì thay đúng các mục của tòa nhà đó, không đụng mục khác.
import { P, readJson, writeJson, withLock } from './lib/store.mjs';

export function placeBuilding({ building, pad, registry, rotation = 0 }) {
  const r3 = (v) => Math.round(v * 1000) / 1000 + 0, t = (rotation * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  const cx = (pad.x[0] + pad.x[1]) / 2, cz = (pad.z[0] + pad.z[1]) / 2, [w, , d] = building.size_m;
  const W = Math.abs(w * c) + Math.abs(d * s), D = Math.abs(w * s) + Math.abs(d * c);
  if (W > pad.x[1] - pad.x[0] + 1e-6 || D > pad.z[1] - pad.z[0] + 1e-6) throw new Error(`${building.id} (${r3(W)} x ${r3(D)} m) không vừa nền ${pad.id}`);
  const out = [{ id: `${pad.id}`, module: building.id, position: [r3(cx), 0, r3(cz)], rotation_y_deg: rotation, zone: pad.zone }], missing = new Set();
  for (const a of building.anchors ?? []) {
    if (!registry.some((x) => x.id === a.for)) { missing.add(a.for); continue; }
    const [x, y, z] = a.position; // quay quanh +Y theo quy ước Three.js
    out.push({ id: `${pad.id}/${a.id}`, module: a.for, position: [r3(cx + x * c + z * s), r3(y), r3(cz - x * s + z * c)], rotation_y_deg: (((a.rotation_y_deg ?? 0) + rotation) % 360 + 360) % 360, zone: pad.zone });
  }
  return { instances: out, missing: [...missing] };
}

if (process.argv[1]?.endsWith('place.mjs')) {
  const [id, padId] = process.argv.slice(2), ri = process.argv.indexOf('--rotation');
  try {
    const registry = readJson(P.assets).assets, asset = registry.find((a) => a.id === id), pad = readJson(P.map).building_pads.find((p) => p.id === padId);
    if (!asset) throw new Error(`${id ?? '(thiếu id)'} chưa có trong sổ tài sản`); if (!pad) throw new Error(`Không có nền đất ${padId}`);
    const r = placeBuilding({ building: readJson(`${asset.path}/module.json`), pad, registry, rotation: ri > 0 ? Number(process.argv[ri + 1]) : 0 });
    if (!process.argv.includes('--dry')) withLock(() => { const w = readJson('campus/world.json'); w.instances = [...w.instances.filter((i) => i.id !== padId && !i.id.startsWith(`${padId}/`)), ...r.instances]; writeJson('campus/world.json', w); });
    console.log(`${r.instances.length} mục cho ${padId}${r.missing.length ? `. Chưa có tài sản: ${r.missing.join(', ')}` : ''}`);
  } catch (e) { console.error(`LỖI: ${e.message}`); process.exit(1); }
}
