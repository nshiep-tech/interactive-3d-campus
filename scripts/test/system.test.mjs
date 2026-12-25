// Kiểm thử bộ điều phối trên một bản sao tạm của repository. Chạy: node --test scripts/test/system.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
let dir;
const sh = (c, a, o = {}) => spawnSync(c, a, { cwd: dir, encoding: 'utf8', ...o, env: { ...process.env, CAMPUS_ROOT: '', CLAUDE_PROJECT_DIR: dir, ...o.env } });
const git = (...a) => { const r = sh('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a]); assert.equal(r.status, 0, r.stderr); return r.stdout; };
const c = (...a) => sh(process.execPath, ['scripts/campus.mjs', ...a]);
const ok = (...a) => { const r = c(...a); assert.equal(r.status, 0, r.stdout + r.stderr); return r.stdout; };
const no = (re, ...a) => { const r = c(...a); assert.notEqual(r.status, 0, 'lẽ ra phải bị từ chối'); assert.match(r.stderr, re); };
const put = (f, d) => { const p = path.join(dir, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, typeof d === 'string' ? d : JSON.stringify(d)); return f; };
const get = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
const st = (id) => get('MASTER/TASK_BOARD.json').tasks.find((t) => t.task_id === id);
const T = (o = {}) => ({ title: 'x', description: 'x', assigned_agent: 'd01-interaction', priority: 'HIGH', output_files: ['src/interaction/a.js'], acceptance_criteria: ['chạy được'], ...o });
const R = (id, rev, verdict, o = {}) => ({ task_id: id, revision: rev, reviewer: 'e02-qa', completed: ['x'], output_files: [], criteria: [{ text: 'x', met: verdict === 'PASS', evidence: 'đo' }], test_results: [{ command: 'node -v', exit_code: 0 }], open_issues: verdict === 'PASS' ? [] : ['lỗi'], verdict, recommendation: '', ...o });
const reset = () => { for (const [f, d] of Object.entries({ TASK_BOARD: { schema_version: 1, limits: { max_parallel: 2, max_revisions: 2, max_blocked: 1 }, next_id: 1, tasks: [], dropped: [] }, ASSET_REGISTRY: { assets: [] }, APPROVAL_QUEUE: { next_id: 1, items: [] }, EXECUTION_LOG: { events: [] }, AGENT_STATUS: { agents: {} } })) put(`MASTER/${f}.json`, d); fs.rmSync(path.join(dir, 'src'), { recursive: true, force: true }); fs.rmSync(path.join(dir, 'MASTER/STOP'), { force: true }); };
const hook = (n, i) => { const r = sh(process.execPath, [`.claude/hooks/${n}.mjs`], { input: JSON.stringify({ cwd: dir, ...i }) }); return { ...r, d: r.stdout.startsWith('{') ? JSON.parse(r.stdout).hookSpecificOutput : null }; };

before(() => {
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'campus-')));
  fs.cpSync(SRC, dir, { recursive: true, filter: (s) => !/[\\/](\.git|node_modules|worktrees|\.lock|\.local|dist)$/.test(s) });
  for (const d of ['evidence', 'reviews', 'plans']) fs.rmSync(path.join(dir, 'MASTER', d), { recursive: true, force: true }); // như vừa clone
  git('init', '-q', '-b', 'main'); git('add', '-A'); git('commit', '-qm', 'goc'); git('switch', '-qc', 'integration');
});
after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));

test('từ chối kế hoạch thiếu đầu ra, sai lãnh thổ, phụ thuộc vòng', () => {
  reset();
  no(/output_files/, 'add', '--file', put('p.json', [T({ output_files: [] })]));
  no(/acceptance_criteria/, 'add', '--file', put('p.json', [T({ acceptance_criteria: [] })]));
  no(/lãnh thổ/, 'add', '--file', put('p.json', [T({ output_files: ['assets/furniture/a.glb'] })]));
  no(/lãnh thổ|tương đối/, 'add', '--file', put('p.json', [T({ output_files: ['src/interaction/../../CLAUDE.md'] })]));
  no(/không được phép/, 'add', '--file', put('p.json', [T({ test_commands: ['node a.js; rm -rf /'] })]));
  no(/vòng/, 'add', '--file', put('p.json', [T({ key: 'a', dependencies: ['b'] }), T({ key: 'b', dependencies: ['a'], output_files: ['src/interaction/b.js'] })]));
  assert.equal(get('MASTER/TASK_BOARD.json').tasks.length, 0);
});

test('phụ thuộc, xung đột file và giới hạn song song', () => {
  reset();
  ok('add', '--file', put('p.json', [T({ key: 'a' }), T({ key: 'b', dependencies: ['a'], output_files: ['src/interaction/b.js'] }), T({ output_files: ['src/interaction/**'] }), T({ assigned_agent: 'c01-furniture', output_files: ['assets/furniture/x/module.json'] }), T({ assigned_agent: 'c02-props', output_files: ['assets/props/y/module.json'] })]));
  no(/chờ T-0001/, 'start', 'T-0002'); ok('start', 'T-0001');
  no(/trùng file với T-0001/, 'start', 'T-0003'); ok('start', 'T-0004'); no(/đủ 2 task/, 'start', 'T-0005');
});

test('không APPROVED nếu thiếu bằng chứng, dừng sau số lần sửa cho phép', () => {
  reset(); ok('add', '--file', put('p.json', [T({ test_commands: ['node --check src/interaction/a.js'] })])); ok('start', 'T-0001');
  no(/Không có file/, 'submit', 'T-0001'); put('src/interaction/a.js', 'const = 1'); no(/Kiểm thử lỗi/, 'submit', 'T-0001'); assert.equal(st('T-0001').status, 'IN_PROGRESS');
  const send = (rev, v, o) => put(`MASTER/reviews/T-0001.r${rev}.json`, R('T-0001', rev, v, o));
  put('src/interaction/a.js', 'export const a = 1;'); no(/cần REVIEW/, 'review', 'T-0001', '--file', send(0, 'PASS')); ok('submit', 'T-0001');
  no(/reviewer/, 'review', 'T-0001', '--file', send(0, 'PASS', { reviewer: 'd01-interaction' }));
  no(/exit_code/, 'review', 'T-0001', '--file', send(0, 'PASS', { test_results: [] }));
  no(/không thể PASS/, 'review', 'T-0001', '--file', send(0, 'PASS', { test_results: [{ command: 'x', exit_code: 1 }] }));
  put('src/interaction/a.js', 'export const a = 2;'); no(/đã đổi sau khi nộp/, 'review', 'T-0001', '--file', send(0, 'PASS'));
  put('src/interaction/a.js', 'export const a = 1;');
  for (const [r, s] of [[0, 'REVISION_REQUIRED'], [1, 'REVISION_REQUIRED'], [2, 'BLOCKED']]) { if (r) { ok('start', 'T-0001'); ok('submit', 'T-0001'); } ok('review', 'T-0001', '--file', send(r, 'FAIL')); assert.equal(st('T-0001').status, s); }
  no(/cần người dùng duyệt A-001/, 'start', 'T-0001'); ok('resolve', 'A-001', '--decision', 'approved'); ok('start', 'T-0001');
});

test('BLOCKED lần hai phải xin người dùng; STOP chặn giao việc', () => {
  reset(); ok('add', '--file', put('p.json', [T()])); ok('start', 'T-0001'); ok('block', 'T-0001', '--reason', 'a'); ok('start', 'T-0001');
  ok('block', 'T-0001', '--reason', 'b'); no(/A-001/, 'start', 'T-0001'); ok('stop', '--reason', 'thử'); no(/đang dừng/, 'start', 'T-0001');
  ok('drop', 'T-0001', '--reason', 'x'); assert.equal(get('MASTER/TASK_BOARD.json').dropped.length, 1);
});

test('hai task song song trong hai worktree, merge vào integration, main không đổi', () => {
  reset(); git('add', '-A'); git('commit', '-qm', 'reset'); const main = git('rev-parse', 'main');
  ok('add', '--file', put('p.json', [T(), T({ assigned_agent: 'd02-scenario', output_files: ['src/scenarios/b.js'] })])); fs.rmSync(path.join(dir, 'p.json'));
  for (const [id, f] of [['T-0001', 'src/interaction/a.js'], ['T-0002', 'src/scenarios/b.js']]) {
    ok('start', id); const w = `.claude/worktrees/${id}`; git('worktree', 'add', '-q', w, '-b', `task-${id}`); put(`${w}/${f}`, 'export const x = 1;\n');
    git('-C', w, 'add', '-A'); git('-C', w, 'commit', '-qm', id); ok('submit', id, '--root', w);
    ok('review', id, '--file', put(`MASTER/reviews/${id}.r0.json`, R(id, 0, 'PASS')));
  }
  no(/merge nhánh/, 'integrate', 'T-0001'); git('add', 'MASTER'); git('commit', '-qm', 'bang');
  for (const id of ['T-0001', 'T-0002']) { git('merge', '-q', '--no-ff', '-m', id, `task-${id}`); ok('integrate', id); assert.equal(st(id).status, 'INTEGRATED'); }
  assert.equal(git('rev-parse', 'main'), main);
});

test('ghi đồng thời không mất sự kiện', async () => {
  reset(); await Promise.all(Array.from({ length: 12 }, (_, i) => new Promise((res) => spawn(process.execPath, ['scripts/campus.mjs', 'ask', '--title', `t${i}`, '--detail', 'x'], { cwd: dir, env: { ...process.env, CAMPUS_ROOT: '' } }).on('close', res))));
  const q = get('MASTER/APPROVAL_QUEUE.json').items; assert.equal(q.length, 12); assert.equal(new Set(q.map((x) => x.id)).size, 12); assert.equal(get('MASTER/EXECUTION_LOG.json').events.length, 12);
});

test('guard: phân quyền MASTER và Agent con', () => {
  reset(); ok('add', '--file', put('p.json', [T()])); 
  const call = (tool_name, tool_input, agent) => hook('guard', { tool_name, tool_input, ...(agent && { agent_id: 'a1', agent_type: agent }) }).d?.permissionDecision ?? 'none';
  const sh1 = (command, a) => call('Bash', { command }, a), wr = (f, a) => call('Write', { file_path: path.join(dir, f) }, a), D = 'd01-interaction';
  assert.equal(call('Agent', { subagent_type: D, prompt: 'T-0001' }), 'deny'); ok('start', 'T-0001');
  assert.equal(call('Agent', { subagent_type: D, prompt: 'T-0001' }), 'none'); assert.equal(call('Agent', { subagent_type: D, prompt: 'làm đi' }), 'deny'); assert.equal(call('Agent', { subagent_type: 'e02-qa', prompt: 'T-0001' }), 'deny');
  assert.equal(wr('src/interaction/a.js', D), 'none'); assert.equal(wr('.claude/worktrees/w1/src/interaction/a.js', D), 'none'); assert.equal(wr('src/runtime/a.js', D), 'deny'); assert.equal(wr('../x.txt', D), 'deny'); assert.equal(wr('src/interaction/a.js', 'c01-furniture'), 'deny');
  assert.equal(wr('MASTER/TASK_BOARD.json'), 'deny'); assert.equal(wr('campus/campus-map.json'), 'ask'); assert.equal(wr('MASTER/plans/a.json'), 'none');
  for (const x of ['git push origin main', 'npm install three', 'rm -rf assets', 'git reset --hard', 'cd a && git clean -fd', 'git switch main', 'bash -c "rm x"', 'node scripts/campus.mjs resolve A-001 --decision approved']) assert.equal(sh1(x), 'ask', x);
  for (const x of ['git push --force', 'echo {} > MASTER/TASK_BOARD.json']) assert.equal(sh1(x), 'deny', x);
  for (const x of ['git status', 'git merge --no-ff task', 'git commit -m "không git push; rm x"', 'node scripts/check.mjs', 'npm test']) assert.equal(sh1(x), 'none', x);
  for (const x of ['git commit -m a', 'npm i three', 'rm a', 'node scripts/campus.mjs review T-0001 --file x', 'git merge x']) assert.equal(sh1(x, D), 'deny', x);
  git('stash', '-uq'); git('switch', '-q', 'main'); assert.equal(sh1('git merge integration'), 'ask'); assert.equal(sh1('git commit -m a'), 'ask'); git('switch', '-q', 'integration'); git('stash', 'pop', '-q');
  assert.equal(hook('guard', { tool_name: 'Bash', tool_input: { command: 'ls' }, cwd: dir }).d, null);
});

test('hook nhật ký đo token, hook JSON báo lỗi, SessionStart in tình trạng', () => {
  reset(); const tr = path.join(dir, 't.jsonl'), u = { input_tokens: 10, cache_creation_input_tokens: 5, cache_read_input_tokens: 100, output_tokens: 7 };
  fs.writeFileSync(tr, [{ message: { id: 'm1', usage: u } }, { message: { id: 'm1', usage: u } }, { message: { id: 'm2', usage: u } }].map((x) => JSON.stringify(x)).join('\n'));
  hook('agent-log', { hook_event_name: 'SubagentStart', agent_type: 'c01-furniture', agent_id: 'z' }); assert.equal(get('MASTER/AGENT_STATUS.json').agents['c01-furniture'].state, 'RUNNING');
  hook('agent-log', { hook_event_name: 'SubagentStop', agent_type: 'c01-furniture', agent_id: 'z', agent_transcript_path: tr, last_assistant_message: 'STATUS: DONE T-0001' });
  const e = get('MASTER/EXECUTION_LOG.json').events.at(-1); assert.deepEqual(e.tokens, { input: 30, cache_read: 200, output: 14 }); assert.equal(e.task_id, 'T-0001'); assert.match(ok('usage'), /1 lượt/);
  put('x.json', '{'); assert.equal(hook('json-check', { tool_input: { file_path: 'x.json' } }).status, 2); put('x.json', '{}'); assert.equal(hook('json-check', { tool_input: { file_path: 'x.json' } }).status, 0);
  assert.match(hook('session-start', { source: 'startup' }).stdout, /INTERACTIVE 3D CAMPUS[\s\S]*nhánh integration/);
});

test('GLB: bộ ghi tạo file hợp lệ, bộ kiểm tra bắt được file hỏng và hồ sơ sai', async () => {
  const { GlbModel } = await import('../../tools/glb-writer.mjs'), { inspectGlb } = await import('../lib/glb.mjs');
  const m = new GlbModel('thu'); m.box('hop', { size: [1, 2, 3], at: [0, 1, 0] }); m.group('g', { at: [0, 2, 0], rotate: [0, 0, 90] }); m.cylinder('tru', { radius: 0.1, height: 1, parent: 'g' }); m.cylinder('non', { radius: 0.2, radiusTop: 0, height: 0.5, at: [0, 0.25, 1] }); m.sphere('cau', { radius: 0.3, at: [0, 1, -1] });
  const f = path.join(dir, 'a.glb'); m.write(f); const g = inspectGlb(f); assert.deepEqual(g.errors, []); assert.deepEqual(g.warnings, []); assert.deepEqual(g.bbox.size, [1, 2.1, 3]);
  const b = fs.readFileSync(f); fs.writeFileSync(f, b.subarray(0, b.length - 40)); assert.equal(inspectGlb(f).ok, false); fs.writeFileSync(f, 'không phải glb, chỉ là chữ'); assert.equal(inspectGlb(f).ok, false);
  const { validateModule } = await import('../lib/validate.mjs'), k = new GlbModel('k'); k.box('a', { size: [0.5, 1, 0.5], at: [0, 0.5, 0] }); k.write(path.join(dir, 'assets/props/k/k.glb'));
  const mod = { id: 'k', name: 'k', version: '1.0.0', owner: 'c02-props', category: 'props', unit: 'm', size_m: [0.5, 1, 0.5], glb: 'k.glb', license: 'MIT', source: 'tự tạo', interactive_nodes: [{ node: 'a', action: 'x' }] };
  put('assets/props/k/module.json', mod); assert.deepEqual(validateModule('assets/props/k/module.json', dir).errors, []);
  put('assets/props/k/module.json', { ...mod, size_m: [0.5, 2, 0.5], interactive_nodes: [{ node: 'zz' }] }); assert.equal(validateModule('assets/props/k/module.json', dir).errors.length, 2);
});

test('đặt tòa nhà: xoay đúng quy ước, báo thiếu tài sản, từ chối khi không vừa nền', async () => {
  const { placeBuilding } = await import('../place.mjs'), pad = { id: 'p', zone: 'z', x: [10, 30], z: [-30, -10] };
  const building = { id: 'n', size_m: [10, 3, 6], anchors: [{ id: 'a', for: 'ghe', position: [1, 0.2, 2], rotation_y_deg: 180 }, { id: 'b', for: 'khong_co', position: [0, 0, 0] }] };
  const r = placeBuilding({ building, pad, registry: [{ id: 'ghe' }], rotation: 90 });
  assert.deepEqual(r.missing, ['khong_co']); assert.deepEqual(r.instances[0].position, [20, 0, -20]); assert.deepEqual(r.instances[1].position, [22, 0.2, -21]); assert.equal(r.instances[1].rotation_y_deg, 270);
  assert.throws(() => placeBuilding({ building: { ...building, size_m: [25, 3, 6] }, pad, registry: [] }), /không vừa/);
});

test('cổng duyệt: task của giai đoạn sau không chạy khi người dùng chưa duyệt', () => {
  reset(); no(/cổng duyệt không tồn tại/, 'add', '--file', put('p.json', [T({ gate: 'A-009' })]));
  ok('ask', '--title', 'giai đoạn 2', '--detail', 'x'); ok('add', '--file', put('p.json', [T({ gate: 'A-001' })]));
  no(/chờ người dùng duyệt A-001 \(PENDING\)/, 'start', 'T-0001'); ok('resolve', 'A-001', '--decision', 'rejected'); no(/REJECTED/, 'start', 'T-0001');
  ok('ask', '--title', 'lần 2', '--detail', 'x'); ok('amend', 'T-0001', '--file', put('q.json', { gate: 'A-002' })); ok('resolve', 'A-002', '--decision', 'approved'); ok('start', 'T-0001');
});

test('sửa mục chờ duyệt: được khi chưa quyết định, bị từ chối khi đã duyệt', () => {
  reset(); ok('ask', '--title', 'a', '--detail', 'cũ'); ok('ask', '--revise', 'A-001', '--detail', 'mới');
  const i = get('MASTER/APPROVAL_QUEUE.json').items[0]; assert.equal(i.detail, 'mới'); assert.equal(i.history[0].detail, 'cũ'); assert.equal(i.status, 'PENDING');
  ok('resolve', 'A-001', '--decision', 'approved'); no(/phải tạo mục mới/, 'ask', '--revise', 'A-001', '--detail', 'lén');
});
