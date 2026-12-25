import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { RoomQuery, ServerDeps, VoiceServer } from '../../shared/app-contract.ts';
import { readConfig } from './config.ts';
import { createHandler } from './index.ts';
import { createStatic } from './static.ts';
import { sign, verify } from './token.ts';

const SECRET = 'x'.repeat(40), cfg = readConfig({ SESSION_SECRET: SECRET, ACCESS_CODE: 'vao', HOST_CODE: 'thay', RATE_LIMIT_TRUSTED_IPS: '9.9.9.9', TRUST_PROXY: '1' });
const logs: string[] = [], inRoom = new Set<string>(), mutedSet = new Set<string>(), kickedSet = new Set<string>(); let count = 0, up: 'up' | 'down' = 'up'; const issued: [string, boolean][] = [];
const deps: ServerDeps = { env: {}, log: (e, d) => void logs.push(e + JSON.stringify(d ?? {})), verify: (t) => verify(t, SECRET) };
const room: RoomQuery = { count: () => count, has: (u) => inRoom.has(u), isMuted: (u) => mutedSet.has(u), isKicked: (u) => kickedSet.has(u) };
const voice: VoiceServer = { status: () => up, issue: async (u, can) => { issued.push([u, can]); return { url: 'ws://x', token: 't', expiresAtMs: 1 }; }, setCanPublish: async () => true, remove: async () => true };
const h = createHandler(cfg, deps, room, voice), srv = http.createServer((q, s) => h(q, s, () => { s.statusCode = 418; s.end(); })); let base = '', n = 0;
before(async () => { await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r)); base = `http://127.0.0.1:${(srv.address() as { port: number }).port}`; });
after(() => srv.close());
const post = async (p: string, body: unknown, head: Record<string, string> = {}) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${++n}`, ...head }, body: typeof body === 'string' ? body : JSON.stringify(body) }); return { status: r.status, body: (await r.json()) as Record<string, string> }; };
const ok = { displayName: 'Lan', characterId: 'nu-1', outfit: 0xff0000, accessCode: 'vao' };

test('dữ liệu sai trả 400, sai mã hoặc bị mời ra trả 403', async () => {
  for (const b of [{ ...ok, displayName: ' ' }, { ...ok, displayName: 'a' }, { ...ok, displayName: 'a'.repeat(25) }, { ...ok, characterId: '../x' }, { ...ok, outfit: -1 }, { ...ok, outfit: 1.5 }, 'khong phai json', 'null']) assert.equal((await post('/api/session', b)).status, 400, JSON.stringify(b));
  assert.equal((await post('/api/session', { ...ok, accessCode: 'sai' })).status, 403); assert.equal((await post('/api/session', { ...ok, hostCode: 'sai' })).status, 403);
  const a = await post('/api/session', ok); kickedSet.add(a.body.userId!); assert.equal((await post('/api/session', { ...ok, previousToken: a.body.token })).status, 403);
});
test('quá nhanh trả 429, IP tin cậy không bị giới hạn', async () => {
  const from = async (ip: string) => { const r: number[] = []; for (let i = 0; i < 12; i++) r.push((await post('/api/session', ok, { 'x-forwarded-for': ip })).status); return r; };
  const a = await from('10.9.0.1'); assert.deepEqual([a.filter((s) => s === 200).length, a.at(-1)], [10, 429]); assert.ok((await from('9.9.9.9')).every((s) => s === 200));
});
test('previousToken giữ userId; token sửa hoặc quá 30 ngày thì tạo mới', async () => {
  const a = (await post('/api/session', ok)).body, again = async (t: string) => (await post('/api/session', { ...ok, previousToken: t })).body.userId;
  assert.equal(await again(a.token!), a.userId); assert.notEqual(await again(a.token!.slice(0, -2) + 'AA'), a.userId);
  const c = verify(a.token!, SECRET)!, day = 86400e3; assert.equal(await again(sign(c, SECRET, Date.now() - 20 * day).token), a.userId); assert.notEqual(await again(sign(c, SECRET, Date.now() - 31 * day).token), a.userId);
  assert.equal(verify(sign(c, SECRET, Date.now() - day).token, SECRET), null, 'hết hạn thì không vào phòng được');
  const none = `${Buffer.from('{"alg":"none"}').toString('base64url')}.${a.token!.split('.')[1]}.`; assert.equal(verify(none, SECRET), null);
});
test('đúng hostCode mới là host; tắt tiếng thì không có quyền phát', async () => {
  assert.equal((await post('/api/session', ok)).body.role, 'guest'); const a = (await post('/api/session', { ...ok, accessCode: undefined, hostCode: 'thay' })).body; assert.equal(a.role, 'host'); assert.equal(verify(a.token!, SECRET)!.role, 'host');
  const g = (await post('/api/session', ok)).body, auth = { authorization: `Bearer ${g.token}` };
  assert.equal((await post('/api/voice-token', {}, auth)).status, 409); assert.equal((await post('/api/voice-token', {})).status, 401);
  inRoom.add(g.userId!); assert.equal((await post('/api/voice-token', {}, auth)).status, 200); mutedSet.add(g.userId!); await post('/api/voice-token', {}, auth);
  assert.deepEqual(issued.slice(-2), [[g.userId, true], [g.userId, false]]); up = 'down'; assert.equal((await post('/api/voice-token', {}, auth)).status, 503); up = 'up';
  let last = 0; for (let i = 0; i < 6; i++) last = (await post('/api/voice-token', {}, auth)).status; assert.equal(last, 429);
});
test('đầy trả 503 nhưng người đang có chỗ vẫn vào lại được; /health; CORS; nhật ký không có token', async () => {
  const a = (await post('/api/session', ok)).body; count = 20; assert.equal((await post('/api/session', ok)).status, 503); inRoom.add(a.userId!); assert.equal((await post('/api/session', { ...ok, previousToken: a.token })).status, 200);
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true, protocol: 1, players: 20, voice: 'up' }); count = 0;
  assert.equal((await post('/api/session', ok, { origin: 'https://la.example' })).status, 403); const good = await fetch(`${base}/health`, { headers: { origin: 'http://localhost:5173' } }); assert.equal(good.headers.get('access-control-allow-origin'), 'http://localhost:5173');
  assert.equal((await fetch(`${base}/khac`)).status, 418); assert.equal((await post('/api/khong-co', {})).status, 404); assert.ok(logs.length > 5); assert.ok(!logs.some((l) => /eyJ|thay|vao"/.test(l)));
});
test('cấu hình không an toàn thì không khởi động ngoài localhost', () => {
  assert.ok(readConfig({}).secret.length >= 64); assert.throws(() => readConfig({ TRUST_PROXY: '1' }), /SESSION_SECRET/); assert.throws(() => readConfig({ HOST: '0.0.0.0' }), /SESSION_SECRET/); assert.throws(() => readConfig({ HOST: '0.0.0.0', SESSION_SECRET: SECRET }), /ALLOWED_ORIGINS/); assert.throws(() => readConfig({ SESSION_SECRET: 'ngan' }), /SESSION_SECRET/);
  assert.throws(() => readConfig({ HOST: '0.0.0.0', SESSION_SECRET: SECRET, ALLOWED_ORIGINS: 'https://a.vn', LIVEKIT_API_SECRET: 'secret' }), /--dev/);
});
test('hủy tải giữa chừng không rò file; không đọc được ngoài thư mục', { skip: process.platform !== 'linux' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'campus-')); fs.writeFileSync(path.join(dir, 'to.glb'), Buffer.alloc(20e6)); const st = createStatic(dir), s2 = http.createServer((q, r) => st(q, r, () => { r.statusCode = 404; r.end(); })); await new Promise<void>((r) => s2.listen(0, '127.0.0.1', r)); const port = (s2.address() as { port: number }).port;
  for (let i = 0; i < 30; i++) await new Promise<void>((r) => { const q = http.get({ port, path: '/to.glb' }, (x) => x.once('data', () => { q.destroy(); r(); })); q.on('error', () => {}); }); await new Promise((r) => setTimeout(r, 300));
  const open = fs.readdirSync('/proc/self/fd').filter((f) => { try { return fs.readlinkSync(`/proc/self/fd/${f}`).includes('to.glb'); } catch { return false; } }); assert.equal(open.length, 0); for (const p of ['/../../etc/hosts.txt', '/%2e%2e/package.json', '/..%2f..%2fpackage.json']) assert.equal((await new Promise<number>((r) => http.get({ port, path: p }, (x) => { x.resume(); r(x.statusCode!); }))), 404); s2.close(); fs.rmSync(dir, { recursive: true });
});
