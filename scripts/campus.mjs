#!/usr/bin/env node
// Bảng điều phối của MASTER. Mọi thay đổi trạng thái đi qua đây để luật được thực thi bằng mã.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, P, abs, now, readJson, writeJson, withLock, appendLog, sha256, globMatch, globsOverlap, toPosix } from './lib/store.mjs';
import { ACTIVE, validateFile, findCycle, walk } from './lib/validate.mjs';

const HELP = `Dùng: node scripts/campus.mjs <lệnh>
  status [--brief]                 Tình trạng dự án
  add --file plan.json             Thêm task từ kế hoạch
  amend T-0001 --file patch.json   Sửa task chưa chạy hoặc đang chờ sửa
  drop T-0001 --reason "..."       Bỏ task chưa chạy hoặc bị chặn (giữ lại lịch sử)
  ready                            Task có thể giao ngay
  start T-0001                     Giao task (kiểm tra phụ thuộc, đầu vào, xung đột file)
  brief T-0001                     In phiếu giao việc gọn cho Agent
  submit T-0001 [--root thư_mục]   Chạy kiểm tra tự động rồi chuyển sang REVIEW
  review T-0001 --file r.json      Ghi kết quả QA: APPROVED hoặc REVISION_REQUIRED
  block T-0001 --reason "..."      Đánh dấu bị chặn
  integrate T-0001                 Xác nhận đã có trong nhánh tích hợp, ghi sổ tài sản
  ask --title .. --detail ..       Đưa một quyết định vào hàng chờ duyệt (--revise A-001: sửa mục chưa duyệt)
  resolve A-001 --decision approved|rejected [--note ..]   Ghi quyết định của người dùng
  stop --reason ".." | resume      Dừng hoặc cho phép giao việc
  usage                            Token theo Agent (do hook đo)`;

const die = (m) => { console.error(`LỖI: ${m}`); process.exit(1); };
const [cmd, ...rest] = process.argv.slice(2);
const opt = {}, pos = [];
for (let i = 0; i < rest.length; i++) {
  if (rest[i].startsWith('--')) { const k = rest[i].slice(2); opt[k] = rest[i + 1] !== undefined && !rest[i + 1].startsWith('--') ? rest[++i] : true; }
  else pos.push(rest[i]);
}
const need = (k) => (typeof opt[k] === 'string' && opt[k].trim() ? opt[k] : die(`Thiếu --${k}`));
const userFile = (p) => { try { return JSON.parse(fs.readFileSync(path.resolve(p), 'utf8').replace(/^\uFEFF/, '')); } catch (e) { return die(`Không đọc được ${p}: ${e.message}`); } };
const stopped = () => fs.existsSync(abs('MASTER/STOP'));

function check(t, board, owners) {
  const e = [];
  for (const k of ['title', 'description', 'assigned_agent']) if (typeof t[k] !== 'string' || !t[k].trim()) e.push(`thiếu ${k}`);
  if (!['HIGH', 'MEDIUM', 'LOW'].includes(t.priority)) e.push('priority phải là HIGH, MEDIUM hoặc LOW');
  for (const k of ['dependencies', 'input_files', 'output_files', 'acceptance_criteria', 'test_commands']) if (!Array.isArray(t[k]) || t[k].some((v) => typeof v !== 'string' || !v.trim())) e.push(`${k} phải là mảng chuỗi`);
  if (e.length) return e;
  if (!t.output_files.length) e.push('chưa xác định output_files');
  if (!t.acceptance_criteria.length) e.push('chưa có acceptance_criteria');
  const o = owners[t.assigned_agent];
  if (!o) e.push(`không có Agent "${t.assigned_agent}"`);
  for (const f of t.output_files) {
    if (path.isAbsolute(f) || f.includes('\\') || f.split('/').includes('..')) e.push(`đường dẫn phải tương đối, dùng "/": ${f}`);
    else if (o && !o.territory.some((g) => globMatch(g, f.replace(/\*+/g, 'x')))) e.push(`${f} nằm ngoài lãnh thổ của ${t.assigned_agent}`);
  }
  for (const c of t.test_commands) if (!/^(node|npm (test|run)) ?[\w\s./:=@-]*$/.test(c)) e.push(`lệnh kiểm thử không được phép: ${c}`);
  for (const d of t.dependencies) if (!board.tasks.some((x) => x.task_id === d)) e.push(`phụ thuộc không tồn tại: ${d}`);
  if (t.gate && !readJson(P.approvals).items.some((x) => x.id === t.gate)) e.push(`cổng duyệt không tồn tại: ${t.gate}`);
  return e;
}

const FIELDS = ['title', 'description', 'assigned_agent', 'priority', 'dependencies', 'input_files', 'output_files', 'acceptance_criteria', 'test_commands', 'gate'];
const task = (b, id = pos[0]) => b.tasks.find((t) => t.task_id === id) ?? die(`Không có task ${id}`);
const expect = (t, ...s) => { if (!s.includes(t.status)) die(`${t.task_id} đang ở ${t.status}, lệnh "${cmd}" cần ${s.join(' hoặc ')}`); };
function save(b, t, from, extra = {}) { t.updated_at = now(); writeJson(P.board, b); appendLog({ type: 'task', task_id: t.task_id, agent: t.assigned_agent, from, to: t.status, ...extra }); }
function queue(item) { const q = readJson(P.approvals), id = `A-${String(q.next_id++).padStart(3, '0')}`; q.items.push({ id, status: 'PENDING', created_at: now(), ...item }); writeJson(P.approvals, q); appendLog({ type: 'approval', id, title: item.title }); return id; }

function blockers(t, b) {
  const e = [];
  // gate: mục duyệt mà người dùng phải đồng ý trước khi task được chạy (ví dụ sang giai đoạn mới).
  if (t.gate) { const a = readJson(P.approvals).items.find((x) => x.id === t.gate); if (a?.status !== 'APPROVED') e.push(`chờ người dùng duyệt ${t.gate} (${a?.status ?? 'không có'})`); }
  for (const d of t.dependencies) { const x = b.tasks.find((y) => y.task_id === d); if (!x || !['APPROVED', 'INTEGRATED'].includes(x.status)) e.push(`chờ ${d} (${x?.status ?? 'không có'})`); }
  for (const f of t.input_files) if (!f.includes('*') && !fs.existsSync(abs(f))) e.push(`thiếu đầu vào ${f}`);
  for (const x of b.tasks) if (x !== t && ACTIVE.includes(x.status)) for (const f of t.output_files) if (x.output_files.some((g) => globsOverlap(f, g))) { e.push(`trùng file với ${x.task_id}: ${f}`); break; }
  return e;
}

const cmds = {
  add() {
    const plan = userFile(need('file')), list = Array.isArray(plan) ? plan : plan.tasks;
    if (!Array.isArray(list) || !list.length) die('Kế hoạch không có task nào');
    const b = readJson(P.board), owners = readJson(P.ownership).agents, ids = new Map(), made = [];
    list.forEach((t, i) => { const id = `T-${String(b.next_id + i).padStart(4, '0')}`; if (t.key) { if (ids.has(t.key)) die(`Trùng key ${t.key}`); ids.set(t.key, id); } });
    for (const t of list) {
      const n = { task_id: `T-${String(b.next_id++).padStart(4, '0')}` };
      for (const k of FIELDS) n[k] = t[k] ?? (['dependencies', 'input_files', 'test_commands'].includes(k) ? [] : k === 'priority' ? 'MEDIUM' : k === 'gate' ? null : undefined);
      if (Array.isArray(n.dependencies)) n.dependencies = n.dependencies.map((d) => ids.get(d) ?? d);
      Object.assign(n, { status: 'NOT_STARTED', review_result: null, revision: 0, blocked_count: 0, workspace: '.', created_at: now(), updated_at: now() });
      b.tasks.push(n); made.push(n);
    }
    const errs = made.flatMap((t) => check(t, b, owners).map((e) => `${t.task_id} "${t.title}": ${e}`));
    const cyc = findCycle(b.tasks); if (cyc) errs.push(`Phụ thuộc vòng: ${cyc.join(' -> ')}`);
    if (errs.length) die(`Không thêm task nào.\n- ${errs.join('\n- ')}`);
    writeJson(P.board, b);
    for (const t of made) appendLog({ type: 'task', task_id: t.task_id, agent: t.assigned_agent, from: null, to: 'NOT_STARTED', title: t.title });
    made.forEach((t) => console.log(`${t.task_id}  ${t.assigned_agent}  ${t.title}`));
  },
  amend() {
    const b = readJson(P.board), t = task(b), patch = userFile(need('file')); expect(t, 'NOT_STARTED', 'BLOCKED', 'REVISION_REQUIRED');
    const bad = Object.keys(patch).filter((k) => !FIELDS.includes(k)); if (bad.length) die(`Không được sửa: ${bad.join(', ')}`);
    Object.assign(t, patch); const e = check(t, b, readJson(P.ownership).agents); const c = findCycle(b.tasks); if (c) e.push(`Phụ thuộc vòng: ${c.join(' -> ')}`);
    if (e.length) die(e.join('; ')); save(b, t, t.status, { amended: Object.keys(patch) }); console.log(`${t.task_id} đã cập nhật`);
  },
  drop() {
    const b = readJson(P.board), t = task(b), reason = need('reason'); expect(t, 'NOT_STARTED', 'BLOCKED');
    const used = b.tasks.filter((x) => x.dependencies.includes(t.task_id)); if (used.length) die(`Còn task phụ thuộc: ${used.map((x) => x.task_id).join(', ')}`);
    b.tasks = b.tasks.filter((x) => x !== t); b.dropped.push({ ...t, dropped_at: now(), reason }); writeJson(P.board, b);
    appendLog({ type: 'task', task_id: t.task_id, from: t.status, to: 'DROPPED', reason }); console.log(`${t.task_id} đã bỏ`);
  },
  ready() {
    const b = readJson(P.board), rank = { HIGH: 0, MEDIUM: 1, LOW: 2 }, run = b.tasks.filter((t) => t.status === 'IN_PROGRESS').length;
    if (stopped()) console.log('ĐANG DỪNG: chạy "resume" trước khi giao việc.');
    console.log(`Đang chạy ${run}/${b.limits.max_parallel}`);
    for (const t of b.tasks.filter((x) => ['NOT_STARTED', 'REVISION_REQUIRED'].includes(x.status)).sort((x, y) => rank[x.priority] - rank[y.priority])) {
      const e = blockers(t, b); console.log(`${e.length ? 'CHỜ ' : 'SẴN SÀNG '} ${t.task_id} ${t.priority} ${t.assigned_agent}: ${t.title}${e.length ? ` [${e.join('; ')}]` : ''}`);
    }
  },
  start() {
    if (stopped()) die('Hệ thống đang dừng (MASTER/STOP). Chạy "resume" khi người dùng đồng ý.');
    const b = readJson(P.board), t = task(b); expect(t, 'NOT_STARTED', 'REVISION_REQUIRED', 'BLOCKED');
    if (t.status === 'BLOCKED' && t.blocked_count > b.limits.max_blocked) { const a = readJson(P.approvals).items.filter((x) => x.task_id === t.task_id).at(-1); if (a?.status !== 'APPROVED') die(`${t.task_id} đã vượt giới hạn, cần người dùng duyệt ${a?.id ?? ''}`); t.blocked_count = 0; t.revision = 0; }
    const e = blockers(t, b); if (e.length) die(`${t.task_id} chưa giao được: ${e.join('; ')}`);
    if (b.tasks.filter((x) => x.status === 'IN_PROGRESS').length >= b.limits.max_parallel) die(`Đã đủ ${b.limits.max_parallel} task chạy song song`);
    const from = t.status; t.status = 'IN_PROGRESS'; save(b, t, from); console.log(`${t.task_id} -> IN_PROGRESS (${t.assigned_agent})`);
  },
  brief() {
    const b = readJson(P.board), t = task(b), o = readJson(P.ownership).agents[t.assigned_agent];
    const L = (h, a) => (a?.length ? `${h}:\n${a.map((x) => `- ${x}`).join('\n')}\n` : '');
    let fix = ''; if (t.revision && t.review_result?.file) { const r = readJson(t.review_result.file); fix = L(`SỬA LẦN ${t.revision}/${b.limits.max_revisions}, lỗi QA nêu`, r.open_issues) + L('Đề xuất của QA', [].concat(r.recommendation ?? [])); }
    console.log(`TASK ${t.task_id} - ${t.title}\nAgent: ${t.assigned_agent}${o?.zone ? `, zone ${o.zone}` : ''}\n${t.description}\n${L('Đọc trước (chỉ những file này)', t.input_files)}${L('Chỉ được ghi', t.output_files)}${L('Nghiệm thu', t.acceptance_criteria)}${L('Lệnh kiểm thử', t.test_commands)}${fix}`.trim());
  },
  submit() {
    const b = readJson(P.board), t = task(b); expect(t, 'IN_PROGRESS');
    const ws = opt.root ? path.resolve(ROOT, opt.root) : ROOT, errors = [], warnings = [], files = [];
    if (!fs.existsSync(ws)) die(`Không có thư mục ${ws}`);
    for (const g of t.output_files) {
      const hit = g.includes('*') ? walk(g.split('*')[0].replace(/[^/]*$/, '') || '.', ws).filter((f) => globMatch(g, f)) : [g];
      if (!hit.length) errors.push(`Không có file nào khớp ${g}`);
      for (const f of hit) { const v = validateFile(f, ws); errors.push(...v.errors); warnings.push(...v.warnings);
        if (fs.existsSync(abs(f, ws))) files.push({ path: f, bytes: fs.statSync(abs(f, ws)).size, sha256: sha256(abs(f, ws)), ...(v.glb && { glb: { triangles: v.glb.triangles, meshes: v.glb.meshes, bbox: v.glb.bbox } }) }); }
    }
    const tests = t.test_commands.map((c) => {
      const [bin, ...a] = c.split(/\s+/), r = spawnSync(bin === 'node' ? process.execPath : bin, a, { cwd: ws, encoding: 'utf8', timeout: 300000, shell: bin !== 'node' && process.platform === 'win32' });
      if (r.status !== 0) errors.push(`Kiểm thử lỗi (mã ${r.status}): ${c}`);
      return { command: c, exit_code: r.status, output_tail: `${r.stdout ?? ''}${r.stderr ?? ''}`.trim().slice(-800) };
    });
    // File thay đổi ngoài phạm vi đã giao: chỉ cảnh báo vì có thể là việc của người dùng.
    const st = spawnSync('git', ['-c', 'core.quotepath=off', 'status', '--porcelain', '-uall'], { cwd: ws, encoding: 'utf8' });
    const known = b.tasks.filter((x) => x.status !== 'INTEGRATED').flatMap((x) => x.output_files);
    const stray = (st.stdout ?? '').split('\n').filter(Boolean).map((l) => l.slice(3).split(' -> ').at(-1)).filter((f) => !/^"?MASTER\//.test(f) && !known.some((g) => globMatch(g, f)));
    if (stray.length) warnings.push(`File đổi ngoài phạm vi task: ${stray.slice(0, 10).join(', ')}`);
    const rel = `MASTER/evidence/${t.task_id}.r${t.revision}.json`;
    writeJson(rel, { task_id: t.task_id, revision: t.revision, at: now(), workspace: toPosix(path.relative(ROOT, ws)) || '.', passed: !errors.length, errors, warnings, files, tests });
    appendLog({ type: 'check', task_id: t.task_id, passed: !errors.length, evidence: rel });
    warnings.forEach((w) => console.log(`CẢNH BÁO: ${w}`));
    if (errors.length) die(`Kiểm tra tự động không đạt, ${t.task_id} vẫn IN_PROGRESS.\n- ${errors.join('\n- ')}`);
    t.workspace = toPosix(path.relative(ROOT, ws)) || '.'; t.evidence = rel; t.submitted_at = now(); t.status = 'REVIEW'; save(b, t, 'IN_PROGRESS');
    console.log(`${t.task_id} -> REVIEW. Bằng chứng: ${rel}`);
  },
  review() {
    const b = readJson(P.board), t = task(b); expect(t, 'REVIEW');
    const src = toPosix(path.relative(ROOT, path.resolve(need('file')))), r = userFile(opt.file), e = [];
    if (!src.startsWith('MASTER/reviews/')) e.push('file đánh giá phải nằm trong MASTER/reviews/');
    if (r.task_id !== t.task_id || r.revision !== t.revision) e.push(`đánh giá phải ghi đúng task_id ${t.task_id} và revision ${t.revision}`);
    const by = t.assigned_agent === 'e02-qa' ? 'm00-architect' : 'e02-qa'; // người làm không được tự nghiệm thu
    if (r.reviewer !== by) e.push(`reviewer phải là ${by}`);
    if (!['PASS', 'FAIL'].includes(r.verdict)) e.push('verdict phải là PASS hoặc FAIL');
    for (const k of ['completed', 'output_files', 'test_results', 'open_issues', 'criteria']) if (!Array.isArray(r[k])) e.push(`${k} phải là mảng`);
    if (r.recommendation === undefined) e.push('thiếu recommendation');
    if (!e.length) {
      if (!r.test_results.length || r.test_results.some((x) => !x.command || !Number.isInteger(x.exit_code))) e.push('mỗi test_results cần command và exit_code đã chạy thật');
      if (r.criteria.length !== t.acceptance_criteria.length || r.criteria.some((c) => typeof c.met !== 'boolean' || !c.evidence)) e.push(`criteria cần đủ ${t.acceptance_criteria.length} mục, mỗi mục có met và evidence`);
      if (r.verdict === 'PASS' && (r.criteria.some((c) => !c.met) || r.test_results.some((x) => x.exit_code !== 0))) e.push('không thể PASS khi còn tiêu chí chưa đạt hoặc kiểm thử lỗi');
      if (r.verdict === 'FAIL' && !r.open_issues.length) e.push('FAIL phải nêu open_issues');
    }
    if (e.length) die(`Đánh giá không hợp lệ:\n- ${e.join('\n- ')}`);
    const ev = readJson(t.evidence), moved = ev.files.filter((f) => !fs.existsSync(abs(f.path, abs(t.workspace))) || sha256(abs(f.path, abs(t.workspace))) !== f.sha256);
    if (moved.length) die(`File đã đổi sau khi nộp, phải submit lại: ${moved.map((f) => f.path).join(', ')}`);
    // Hook ghi agent_stop mỗi khi một Agent con kết thúc: đó là dấu vết QA có chạy thật hay không.
    const ran = readJson(P.log).events.some((x) => x.type === 'agent_stop' && x.agent === by && x.at >= t.submitted_at);
    t.review_result = { verdict: r.verdict, reviewer: r.reviewer, file: src, at: now(), qa_run_logged: ran };
    if (r.verdict === 'PASS') t.status = 'APPROVED';
    else if (++t.revision > b.limits.max_revisions) {
      t.status = 'BLOCKED'; t.blocked_count = b.limits.max_blocked + 1;
      const id = queue({ title: `${t.task_id} vượt ${b.limits.max_revisions} lần sửa`, detail: r.open_issues.join('; '), task_id: t.task_id, action: 'Cho làm tiếp, đổi yêu cầu hoặc bỏ task' });
      console.log(`Dừng sửa: cần người dùng quyết định ${id}`);
    } else t.status = 'REVISION_REQUIRED';
    save(b, t, 'REVIEW', { review: src, verdict: r.verdict, qa_run_logged: ran });
    if (!ran) console.log(`CẢNH BÁO: nhật ký không có lượt chạy của ${by} sau khi nộp. Kiểm tra lại QA có chạy thật không.`);
    console.log(`${t.task_id} -> ${t.status}`);
  },
  block() {
    const b = readJson(P.board), t = task(b), reason = need('reason'); expect(t, 'IN_PROGRESS', 'REVISION_REQUIRED', 'NOT_STARTED');
    const from = t.status; t.status = 'BLOCKED'; t.blocked_count++; t.blocked_reason = reason;
    if (t.blocked_count > b.limits.max_blocked) console.log(`Cần người dùng quyết định ${queue({ title: `${t.task_id} bị chặn ${t.blocked_count} lần`, detail: reason, task_id: t.task_id, action: 'Gỡ vướng, đổi yêu cầu hoặc bỏ task' })}`);
    save(b, t, from, { reason }); console.log(`${t.task_id} -> BLOCKED`);
  },
  integrate() {
    const b = readJson(P.board), t = task(b); expect(t, 'APPROVED');
    const ev = readJson(t.evidence), bad = ev.files.filter((f) => !fs.existsSync(abs(f.path)) || sha256(abs(f.path)) !== f.sha256);
    if (bad.length) die(`Thư mục chính chưa có đúng bản đã nghiệm thu: ${bad.map((f) => f.path).join(', ')}. Hãy merge nhánh của task vào integration trước.`);
    const reg = readJson(P.assets);
    for (const f of ev.files.filter((x) => /^assets\/.*\/module\.json$/.test(x.path))) {
      const m = readJson(f.path), dir = path.posix.dirname(f.path), glb = path.posix.join(dir, m.glb), dup = reg.assets.find((a) => a.id === m.id && a.path !== dir);
      if (dup) die(`Trùng id tài sản "${m.id}" với ${dup.path}`);
      const g = ev.files.find((x) => x.path === glb)?.glb;
      reg.assets = reg.assets.filter((a) => a.id !== m.id);
      reg.assets.push({ id: m.id, name: m.name, category: m.category, version: m.version, path: dir, glb, sha256: sha256(abs(glb)), bytes: fs.statSync(abs(glb)).size, triangles: g?.triangles ?? null, size_m: m.size_m, owner: m.owner, task_id: t.task_id, license: m.license, source: m.source, registered_at: now() });
    }
    writeJson(P.assets, reg); t.status = 'INTEGRATED'; save(b, t, 'APPROVED'); console.log(`${t.task_id} -> INTEGRATED`);
  },
  ask() {
    if (opt.revise) { // chỉ sửa được mục người dùng CHƯA quyết định; bản cũ giữ trong history
      const q = readJson(P.approvals), i = q.items.find((x) => x.id === opt.revise) ?? die(`Không có ${opt.revise}`); if (i.status !== 'PENDING') die(`${i.id} đã là ${i.status}, phải tạo mục mới`);
      (i.history ??= []).push({ at: now(), detail: i.detail }); i.detail = need('detail'); writeJson(P.approvals, q); appendLog({ type: 'approval', id: i.id, revised: true }); return console.log(`${i.id} đã cập nhật, vẫn chờ duyệt`);
    }
    console.log(`${queue({ title: need('title'), detail: need('detail'), action: opt.action ?? null, task_id: opt.task ?? null })} đang chờ duyệt`);
  },
  resolve() {
    const q = readJson(P.approvals), i = q.items.find((x) => x.id === pos[0]) ?? die(`Không có ${pos[0]}`), d = need('decision');
    if (!['approved', 'rejected'].includes(d)) die('--decision phải là approved hoặc rejected'); if (i.status !== 'PENDING') die(`${i.id} đã là ${i.status}`);
    Object.assign(i, { status: d.toUpperCase(), resolved_at: now(), note: opt.note ?? null }); writeJson(P.approvals, q); appendLog({ type: 'approval', id: i.id, decision: i.status }); console.log(`${i.id} -> ${i.status}`);
  },
  stop() { fs.writeFileSync(abs('MASTER/STOP'), `${now()} ${opt.reason ?? ''}\n`); appendLog({ type: 'stop', reason: opt.reason ?? null }); console.log('Đã dừng giao việc. Agent đang chạy sẽ không được thay thế; dùng TaskStop để dừng ngay từng Agent.'); },
  resume() { fs.rmSync(abs('MASTER/STOP'), { force: true }); appendLog({ type: 'resume' }); console.log('Cho phép giao việc trở lại.'); },
};

const reads = {
  status() {
    const b = readJson(P.board), q = readJson(P.approvals).items.filter((x) => x.status === 'PENDING'), a = readJson(P.assets).assets, n = {};
    b.tasks.forEach((t) => { n[t.status] = (n[t.status] ?? 0) + 1; });
    console.log(`INTERACTIVE 3D CAMPUS - ${now().slice(0, 16).replace('T', ' ')} (GMT+7)${stopped() ? ' - ĐANG DỪNG' : ''}`);
    if (!opt.brief) console.log('NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên');
    console.log(`Task: ${b.tasks.length ? Object.entries(n).map(([k, v]) => `${k} ${v}`).join(', ') : 'chưa có'} | Tài sản: ${a.length} | Chờ duyệt: ${q.length}`);
    const show = b.tasks.filter((t) => t.status !== 'INTEGRATED');
    for (const t of opt.brief ? show.slice(0, 8) : show) console.log(`- ${t.task_id} ${t.status} ${t.assigned_agent}: ${t.title}${t.status === 'BLOCKED' ? ` [${t.blocked_reason ?? 'vượt số lần sửa'}]` : ''}`);
    if (opt.brief && show.length > 8) console.log(`- ... còn ${show.length - 8} task`);
    q.forEach((x) => console.log(`- ${x.id} CHỜ ANH DUYỆT: ${x.title}`));
  },
  usage() {
    const s = {}; for (const e of readJson(P.log).events) if (e.type === 'agent_stop' && e.tokens) { const r = (s[e.agent] ??= { runs: 0, input: 0, cache_read: 0, output: 0 }); r.runs++; for (const k of ['input', 'cache_read', 'output']) r[k] += e.tokens[k] ?? 0; }
    if (!Object.keys(s).length) return console.log('Chưa có số đo. Hook chỉ ghi khi Agent chạy trong Claude Code tại repository này.');
    for (const [k, r] of Object.entries(s)) console.log(`${k}: ${r.runs} lượt, vào ${r.input}, đọc cache ${r.cache_read}, ra ${r.output}`);
  },
};

try {
  if (cmds[cmd]) { let code; const exit = process.exit; // die() phải nhả khóa trước khi thoát
    process.exit = (c) => { code = c; throw new Error('__exit'); };
    try { withLock(cmds[cmd]); } catch (e) { if (e.message !== '__exit') throw e; } finally { process.exit = exit; }
    if (code) process.exit(code);
  } else if (reads[cmd]) reads[cmd]();
  else if (cmd === 'brief') cmds.brief();
  else { console.log(HELP); process.exitCode = cmd && cmd !== 'help' ? 1 : 0; }
} catch (e) { die(e.message); }
