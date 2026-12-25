#!/usr/bin/env node
// Kiểm tra toàn dự án bằng mã, không tốn token. Thêm --full để chạy cả npm test và npm run build (nếu có).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, P, abs, readJson, sha256, globMatch, globsOverlap } from './lib/store.mjs';
import { STATUSES, ACTIVE, validateModule, findCycle, walk } from './lib/validate.mjs';

const results = [];
const run = (name, fn) => { const e = [], w = []; try { fn(e, w); } catch (x) { e.push(x.message); } results.push({ name, e, w }); };
const dup = (a) => [...new Set(a.filter((v, i) => a.indexOf(v) !== i))];
const front = (f) => { const m = fs.readFileSync(abs(f), 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/); if (!m) return null; return { ...Object.fromEntries(m[1].split(/\r?\n/).filter((l) => /^[\w-]+:/.test(l)).map((l) => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()])), body: m[2].trim() }; };

run('Cấu trúc thư mục', (e) => {
  for (const f of ['CLAUDE.md', '.claude/settings.json', ...Object.values(P), 'MASTER/PROJECT_REPORT.md', ...['MASTER_ARCHITECTURE', 'AGENT_PROTOCOL', 'TASK_MANAGEMENT', 'INTEGRATION_RULES', 'QA_SPEC'].map((x) => `DOCS/${x}.md`)])
    if (!fs.existsSync(abs(f)) || !fs.statSync(abs(f)).size) e.push(`Thiếu hoặc rỗng: ${f}`);
});
run('JSON hợp lệ', (e) => { for (const f of walk('.').filter((x) => x.endsWith('.json') && !/tsconfig/.test(x))) try { readJson(f); } catch (x) { e.push(x.message); } });
run('Agent và Skill', (e) => {
  const own = readJson(P.ownership).agents;
  for (const id of [...Object.keys(own), 'master']) { const f = `.claude/agents/${id}.md`; if (!fs.existsSync(abs(f))) { e.push(`Thiếu ${f}`); continue; } const h = front(f); if (!h || h.name !== id || !h.description || h.body.length < 300) e.push(`${f}: frontmatter sai hoặc nội dung quá ngắn`); }
  for (const f of walk('.claude/agents')) { const id = path.basename(f, '.md'); if (id !== 'master' && !own[id]) e.push(`${f} không có trong campus/ownership.json`); }
  for (const s of ['plan-campus', 'assign-tasks', 'build-module', 'review-module', 'integrate-world', 'release-campus', 'status', 'stop-agents']) { const f = `.claude/skills/${s}/SKILL.md`; if (!fs.existsSync(abs(f))) { e.push(`Thiếu ${f}`); continue; } const h = front(f); if (!h?.description || h.name !== s) e.push(`${f}: frontmatter sai`); }
});
run('Bản đồ campus', (e) => {
  const m = readJson(P.map), own = readJson(P.ownership).agents, z = Object.fromEntries(m.zones.map((x) => [x.id, x])), area = (r) => (r.x[1] - r.x[0]) * (r.z[1] - r.z[0]);
  for (const x of m.zones) if (own[x.owner]?.zone !== x.id) e.push(`Zone ${x.id}: chủ sở hữu không khớp ownership.json`);
  m.zones.forEach((a, i) => m.zones.slice(i + 1).forEach((b) => { if (a.x[0] < b.x[1] && b.x[0] < a.x[1] && a.z[0] < b.z[1] && b.z[0] < a.z[1]) e.push(`Zone chồng nhau: ${a.id}, ${b.id}`); }));
  if (m.zones.reduce((s, x) => s + area(x), 0) !== area(m.bounds)) e.push('Các zone không phủ kín campus');
  const edge = (r, [x, y]) => x >= r.x[0] && x <= r.x[1] && y >= r.z[0] && y <= r.z[1] && (r.x.includes(x) || r.z.includes(y));
  for (const k of m.connectors) for (const id of k.between) if (!z[id] || !edge(z[id], k.at)) e.push(`Điểm nối ${k.id} không nằm trên biên ${id}`);
  for (const p of m.building_pads) { const r = z[p.zone]; if (!r || p.x[0] < r.x[0] || p.x[1] > r.x[1] || p.z[0] < r.z[0] || p.z[1] > r.z[1]) e.push(`Nền nhà ${p.id} vượt zone ${p.zone}`); }
});
run('Bảng nhiệm vụ', (e) => {
  const b = readJson(P.board), own = readJson(P.ownership).agents, ids = b.tasks.map((t) => t.task_id);
  dup(ids).forEach((d) => e.push(`Trùng task_id ${d}`));
  for (const t of b.tasks) {
    for (const k of ['task_id', 'title', 'description', 'assigned_agent', 'priority', 'dependencies', 'input_files', 'output_files', 'acceptance_criteria', 'status', 'review_result', 'created_at', 'updated_at']) if (t[k] === undefined) e.push(`${t.task_id}: thiếu ${k}`);
    if (!STATUSES.includes(t.status)) e.push(`${t.task_id}: trạng thái lạ ${t.status}`);
    if (!own[t.assigned_agent]) e.push(`${t.task_id}: Agent không tồn tại`);
    for (const d of t.dependencies) if (!ids.includes(d)) e.push(`${t.task_id}: phụ thuộc không tồn tại ${d}`);
    if (['APPROVED', 'INTEGRATED'].includes(t.status) && (t.review_result?.verdict !== 'PASS' || !fs.existsSync(abs(t.evidence ?? '-')) || !fs.existsSync(abs(t.review_result?.file ?? '-')))) e.push(`${t.task_id}: ${t.status} nhưng thiếu bằng chứng hoặc đánh giá QA`);
  }
  const c = findCycle(b.tasks); if (c) e.push(`Phụ thuộc vòng: ${c.join(' -> ')}`);
  const act = b.tasks.filter((t) => ACTIVE.includes(t.status));
  act.forEach((a, i) => act.slice(i + 1).forEach((x) => { if (a.output_files.some((f) => x.output_files.some((g) => globsOverlap(f, g)))) e.push(`Hai task đang mở cùng ghi một file: ${a.task_id}, ${x.task_id}`); }));
});
run('Tài sản 3D', (e, w) => {
  const mods = walk('assets').filter((f) => f.endsWith('/module.json')), ids = [];
  for (const f of mods) { const v = validateModule(f); e.push(...v.errors); w.push(...v.warnings); if (v.module?.id) ids.push(v.module.id); }
  dup(ids).forEach((d) => e.push(`Trùng id tài sản ${d}`));
  const dirs = mods.map((f) => path.posix.dirname(f));
  for (const f of walk('assets').filter((x) => x.endsWith('.glb'))) if (!dirs.some((d) => f.startsWith(`${d}/`))) e.push(`${f}: GLB không có module.json`);
});
run('Sổ tài sản và thế giới', (e, w) => {
  const reg = readJson(P.assets).assets, world = readJson('campus/world.json'), m = readJson(P.map);
  dup(reg.map((a) => a.id)).forEach((d) => e.push(`Sổ tài sản trùng id ${d}`));
  for (const a of reg) if (!fs.existsSync(abs(a.glb))) e.push(`Sổ tài sản trỏ tới file không có: ${a.glb}`); else if (sha256(abs(a.glb)) !== a.sha256) w.push(`${a.glb} đã đổi so với bản đăng ký (cần tích hợp lại)`);
  dup(world.instances.map((i) => i.id)).forEach((d) => e.push(`world.json trùng id ${d}`));
  let tri = 0;
  for (const i of world.instances) { const a = reg.find((x) => x.id === i.module); if (!a) e.push(`world.json: ${i.id} dùng tài sản chưa đăng ký ${i.module}`); else tri += a.triangles ?? 0;
    const [x, , z] = i.position ?? []; if (!(x >= m.bounds.x[0] && x <= m.bounds.x[1] && z >= m.bounds.z[0] && z <= m.bounds.z[1])) e.push(`world.json: ${i.id} nằm ngoài campus`); }
  if (tri > m.budgets.scene.triangles) e.push(`Cảnh có ${tri} tam giác, vượt ngân sách ${m.budgets.scene.triangles}`);
});
if (process.argv.includes('--full') && fs.existsSync(abs('package.json'))) {
  const s = readJson('package.json').scripts ?? {};
  for (const n of ['test', 'build']) if (s[n]) run(`npm run ${n}`, (e) => { const r = spawnSync('npm', ['run', n], { cwd: ROOT, encoding: 'utf8', shell: process.platform === 'win32' }); if (r.status !== 0) e.push(`mã ${r.status}: ${(r.stdout + r.stderr).slice(-600)}`); });
}
for (const r of results) { console.log(`${r.e.length ? 'KHÔNG ĐẠT' : 'ĐẠT'}  ${r.name}`); r.e.forEach((x) => console.log(`  - ${x}`)); r.w.forEach((x) => console.log(`  - cảnh báo: ${x}`)); }
const bad = results.filter((r) => r.e.length).length;
console.log(bad ? `Kết luận: ${bad}/${results.length} nhóm không đạt` : `Kết luận: đạt ${results.length}/${results.length} nhóm`);
process.exitCode = bad ? 1 : 0;
