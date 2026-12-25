// Các phép kiểm tra tất định, dùng chung cho campus.mjs submit và check.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { inspectGlb } from './glb.mjs';
import { abs, readJson, toPosix, P, ROOT } from './store.mjs';

export const STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'REVIEW', 'REVISION_REQUIRED', 'APPROVED', 'INTEGRATED'];
export const ACTIVE = ['IN_PROGRESS', 'BLOCKED', 'REVIEW', 'REVISION_REQUIRED'];

export function walk(dir, root = ROOT, out = []) {
  const d = abs(dir, root); if (!fs.existsSync(d)) return out;
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    if (['node_modules', '.git', 'dist', 'worktrees', '.lock', '.local'].includes(e.name)) continue;
    const rel = toPosix(path.join(dir, e.name));
    if (e.isDirectory()) walk(rel, root, out); else out.push(rel.replace(/^\.\//, ''));
  }
  return out;
}

const isStr = (v) => typeof v === 'string' && v.trim() !== '';

// module.json: hồ sơ của một tài sản 3D. Số liệu khai báo được đối chiếu với file GLB thật.
export function validateModule(file, root = ROOT) {
  const errors = [], warnings = []; let m;
  try { m = readJson(file, root); } catch (e) { return { errors: [e.message], warnings }; }
  const dir = path.posix.dirname(file), cat = file.split('/')[1];
  for (const k of ['id', 'name', 'version', 'owner', 'category', 'glb', 'license', 'source']) if (!isStr(m[k])) errors.push(`${file}: thiếu ${k}`);
  if (m.category && m.category !== cat) errors.push(`${file}: category "${m.category}" khác thư mục "${cat}"`);
  if (m.unit !== 'm') errors.push(`${file}: unit phải là "m"`);
  if (!Array.isArray(m.size_m) || m.size_m.length !== 3) errors.push(`${file}: size_m phải là [rộng, cao, sâu]`);
  if (!isStr(m.glb)) return { errors, warnings, module: m };
  const glb = path.posix.join(dir, m.glb);
  if (!fs.existsSync(abs(glb, root))) { errors.push(`${file}: không có file ${glb}`); return { errors, warnings, module: m }; }
  const g = inspectGlb(abs(glb, root));
  errors.push(...g.errors.map((e) => `${glb}: ${e}`)); warnings.push(...g.warnings.map((e) => `${glb}: ${e}`));
  if (g.bbox) {
    if (Array.isArray(m.size_m)) g.bbox.size.forEach((v, i) => { if (Math.abs(v - m.size_m[i]) > 0.01) errors.push(`${file}: size_m[${i}] khai ${m.size_m[i]} nhưng GLB đo được ${v}`); });
    if (Math.abs(g.bbox.min[1]) > 0.005 && !m.allow_offset) errors.push(`${glb}: đáy ở y = ${g.bbox.min[1]}, phải là 0`);
    for (const [i, ax] of [[0, 'x'], [2, 'z']]) { const c = (g.bbox.min[i] + g.bbox.max[i]) / 2; if (Math.abs(c) > 0.02 && !m.allow_offset) errors.push(`${glb}: lệch tâm trục ${ax} ${c.toFixed(3)} m`); }
  }
  const b = readJson(P.map, root).budgets.per_module[cat];
  if (b && g.triangles > b.triangles) errors.push(`${glb}: ${g.triangles} tam giác, vượt ngân sách ${b.triangles}`);
  if (b && g.bytes / 1024 > b.kb) errors.push(`${glb}: ${Math.round(g.bytes / 1024)} KB, vượt ngân sách ${b.kb} KB`);
  for (const n of m.interactive_nodes ?? []) if (!g.nodes?.includes(n.node)) errors.push(`${file}: interactive_nodes trỏ tới node không có: ${n.node}`);
  return { errors, warnings, module: m, glb: g };
}

export function validateFile(file, root = ROOT) {
  const f = abs(file, root);
  if (!fs.existsSync(f)) return { errors: [`Không có file ${file}`], warnings: [] };
  if (!fs.statSync(f).size) return { errors: [`File rỗng: ${file}`], warnings: [] };
  if (/^assets\/.*\/module\.json$/.test(file)) return validateModule(file, root);
  if (file.endsWith('.json')) { try { readJson(file, root); } catch (e) { return { errors: [e.message], warnings: [] }; } }
  if (file.endsWith('.glb')) { const g = inspectGlb(f); return { errors: g.errors.map((e) => `${file}: ${e}`), warnings: g.warnings.map((e) => `${file}: ${e}`), glb: g }; }
  return { errors: [], warnings: [] };
}

export function findCycle(tasks) {
  const map = new Map(tasks.map((t) => [t.task_id, t])), state = new Map();
  const dfs = (id, trail) => {
    if (state.get(id) === 2) return null;
    if (state.get(id) === 1) return [...trail.slice(trail.indexOf(id)), id];
    state.set(id, 1);
    for (const d of map.get(id)?.dependencies ?? []) { const c = dfs(d, [...trail, id]); if (c) return c; }
    state.set(id, 2); return null;
  };
  for (const t of tasks) { const c = dfs(t.task_id, []); if (c) return c; }
  return null;
}
