/** NetClient thật nối vào server thật qua một đường truyền giả lập trễ. WebSocket chạy trên TCP nên gói mất không biến mất mà đến muộn thêm một lần gửi lại. */
import assert from 'node:assert/strict';
import net from 'node:net';
import { after, before, test } from 'node:test';
import { start } from '../../server/index.ts';
import { CLOSE } from '../../server/rooms/index.ts';
import { loadWorld } from '../../server/rooms/world-data.ts';
import { MOVE, NET } from '../../shared/protocol.ts';
import { FINAL_CODES, createNetClient, type CampusNet } from './index.ts';
import { ServerClock, Track } from './interpolate.ts';
import { Predictor } from './predict.ts';
import { step, toCm, type Motion } from '../../shared/step.ts';

console.info = console.warn = () => {};
const world = loadWorld(), sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let srv: Awaited<ReturnType<typeof start>>, bad: net.Server, badPort = 0, sockets: net.Socket[] = [], seed = 7; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
/** Trễ một chiều 75 ms (khứ hồi 150), dao động 0..25 ms, 3% số gói đến muộn thêm 200 ms và chặn các gói sau, đúng như TCP. */
const link = (from: net.Socket, to: net.Socket) => { let free = 0; const q: Buffer[] = []; from.on('data', (d) => { const now = performance.now(), at = Math.max(free, now + 75 + rnd() * 25 + (rnd() < 0.03 ? 200 : 0)); free = at; q.push(d as Buffer); setTimeout(() => { const b = q.shift()!; if (to.writable) to.write(b); }, at - now); }); from.on('close', () => to.destroy()); from.on('error', () => to.destroy()); };
before(async () => {
  srv = await start({ PORT: '0', CAMPUS_SPAWN: '6,-50', RATE_LIMIT_TRUSTED_IPS: '127.0.0.1' }, true);
  bad = net.createServer((c) => { const s = net.connect(srv.port, '127.0.0.1'); sockets.push(c); link(c, s); link(s, c); }); await new Promise<void>((r) => bad.listen(0, '127.0.0.1', r)); badPort = (bad.address() as net.AddressInfo).port;
});
after(async () => { bad.close(); for (const s of sockets) s.destroy(); await srv.stop(); setTimeout(() => process.exit(), 500).unref(); });
async function enter(name: string, port: number): Promise<CampusNet> {
  const r = await (await fetch(`http://127.0.0.1:${srv.port}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: name, characterId: 'nam-1', outfit: 1 }) })).json() as { token: string };
  const c = createNetClient(world); await c.connect({ url: `http://127.0.0.1:${port}`, token: r.token }); return c;
}
/** Chạy như trình duyệt 60 khung hình mỗi giây. */
async function drive(ms: number, clients: { c: CampusNet; input: (t: number) => { x: number; z: number; run: boolean }; each: (f: ReturnType<CampusNet['frame']>, t: number) => void }[]): Promise<void> {
  const t0 = performance.now(); for (;;) { const now = performance.now(), t = now - t0; if (t > ms) return; for (const k of clients) k.each(k.c.frame(now, k.input(t)), t); await sleep(16); }
}
const still = { x: 0, z: 0, run: false };

test('trễ 150 ms, 3% gói đến muộn: mình đi ngay, không giật; người khác đi mượt và dừng đúng chỗ', async () => {
  const a = await enter('An', badPort), b = await enter('Bình', badPort); assert.equal(a.status, 'online');
  const mine: [number, number, number][] = [], seen: [number, number, number][] = []; let first = -1, start0: { x: number; z: number } | null = null;
  const path = (t: number) => t < 500 ? still : t < 3000 ? { x: 1, z: 1, run: true } : t < 5000 ? { x: -1, z: 0.3, run: false } : t < 7000 ? { x: 0, z: 1, run: true } : still;
  await drive(9000, [
    { c: a, input: path, each: (f, t) => { const p = f.get(a.selfId)!; start0 ??= { x: p.x, z: p.z }; if (first < 0 && Math.hypot(p.x - start0.x, p.z - start0.z) > 0.01) first = t; mine.push([t, p.x, p.z]); } },
    { c: b, input: () => still, each: (f, t) => { const p = f.get(a.selfId); if (p) seen.push([t, p.x, p.z]); } },
  ]);
  const speed = (s: [number, number, number][]) => s.slice(1).map((p, i) => ({ d: Math.hypot(p[1] - s[i]![1], p[2] - s[i]![2]), dt: p[0] - s[i]![0] }));
  assert.ok(first - 500 < 100, `đi sau ${(first - 500).toFixed(0)} ms`); const jump = Math.max(...speed(mine).map((q) => q.d - (MOVE.run * q.dt) / 1000)); assert.ok(jump < 0.1, `bước nhảy thừa ${jump}`);
  const theirs = Math.max(...speed(seen).map((q) => q.d - (MOVE.run * q.dt) / 1000)); assert.ok(theirs < NET.snapDistance, `người khác giật ${theirs}`);
  const p = a.state.players.get(a.selfId)!, m = mine.at(-1)!, s = seen.at(-1)!; assert.ok(Math.hypot(m[1] - p.x / 100, m[2] - p.z / 100) < 0.05); assert.ok(Math.hypot(s[1] - m[1], s[2] - m[2]) < 0.05);
  console.log(`# phản hồi ${(first - 500).toFixed(0)} ms; số lần chỉnh ${a.stats.corrections}; nhảy thừa bản thân ${jump.toFixed(3)} m, người khác ${theirs.toFixed(3)} m; lệch khi dừng ${(Math.hypot(s[1] - m[1], s[2] - m[2]) * 100).toFixed(1)} cm`);
  assert.deepEqual(await a.request('chat', { scope: 'campus', text: 'chào' }), { ok: true }); assert.deepEqual(await a.request('chat', { scope: 'private', to: 'x', text: 'chào' }), { ok: false, code: 'NOT_FOUND' }); await Promise.all([a.leave(), b.leave()]); assert.equal(a.status, 'offline');
  assert.deepEqual(await a.request('chat', { scope: 'campus', text: 'x' }), { ok: false, code: 'OFFLINE' });
});
test('đứt mạng thì tự nối lại đúng chỗ và đi tiếp được', async () => {
  const a = await enter('Cúc', badPort), log: string[] = []; a.onStatus((s) => log.push(s)); await drive(1500, [{ c: a, input: () => ({ x: 0, z: 1, run: true }), each: () => {} }]); await drive(600, [{ c: a, input: () => still, each: () => {} }]);
  const p = { ...a.frame(performance.now(), still).get(a.selfId)! }; for (const s of sockets.splice(0)) s.destroy(); for (let i = 0; i < 100 && log.at(-1) !== 'online'; i++) await sleep(100); assert.deepEqual(log, ['reconnecting', 'online']);
  await sleep(500); let q = a.frame(performance.now(), still).get(a.selfId)!; assert.ok(Math.hypot(q.x - p.x, q.z - p.z) < 0.05, `${q.x},${q.z} thay vì ${p.x},${p.z}`); await drive(1000, [{ c: a, input: () => ({ x: 0, z: 1, run: true }), each: () => {} }]); await drive(500, [{ c: a, input: () => still, each: () => {} }]);
  q = a.frame(performance.now(), still).get(a.selfId)!; const s = a.state.players.get(a.selfId)!; assert.ok(q.z - p.z > 2.5); assert.ok(Math.abs(q.z - s.z / 100) < 0.05); await a.leave();
});
test('vào từ cửa sổ khác thì cửa sổ cũ dừng hẳn, không giành nhau', async () => {
  const r = await (await fetch(`http://127.0.0.1:${srv.port}/api/session`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: 'Dung', characterId: 'nu-1', outfit: 1 }) })).json() as { token: string }, url = `http://127.0.0.1:${srv.port}`;
  const a = createNetClient(world), b = createNetClient(world), notes: string[] = []; a.on('notice', (n) => notes.push(n.text)); await a.connect({ url, token: r.token }); await b.connect({ url, token: r.token }); await sleep(2500); assert.equal(a.status, 'offline'); assert.equal(b.status, 'online'); assert.deepEqual(notes, [FINAL_CODES[4101]]); await b.leave();
});
test('dự đoán: server bỏ input thì kéo về dần, lệch xa thì đặt lại ngay; mã đóng khớp server', () => {
  const at = (): Motion => ({ x: 20, y: 0, z: 0, yaw: 0, move: 0 }), go = { dir: 64, moving: true, run: true }; const p = new Predictor(world.nav, at()); let s = at(); const sent = p.advance(250, go); assert.equal(sent.length, 5);
  for (const i of sent.slice(0, 3)) s = step(s, i, world.nav); const x0 = p.view().x; p.confirm({ x: toCm(s.x), y: 0, z: 0, yaw: 64, lastInput: sent[4]!.seq }); assert.equal(p.corrections, 1); assert.ok(Math.abs(p.view().x - x0) < 1e-6, 'hình không nhảy'); for (let i = 0; i < 60; i++) p.advance(16, { dir: 0, moving: false, run: false }); assert.ok(Math.abs(p.view().x - s.x) < 0.02);
  p.confirm({ x: 3000, y: 0, z: 0, yaw: 0, lastInput: 6 }); assert.equal(p.view().x, 30); assert.equal(p.advance(5000, go).length, 5, 'khựng lâu thì không đuổi');
  for (const k of ['REPLACED', 'KICKED', 'PROTOCOL', 'ABUSE'] as const) assert.ok(FINAL_CODES[CLOSE[k]]); assert.ok(!FINAL_CODES[CLOSE.SHUTDOWN]);
  const c = new ServerClock(); c.add(1000, 500); c.add(1090, 550); assert.equal(c.renderTime(1100), 600 - NET.interpolationDelayMs); const t = new Track(), n = { y: 0, z: 0, yaw: 0, move: 1 as const }; t.push({ t: 0, x: 0, ...n }); t.push({ t: 50, x: 1, ...n }); assert.equal(t.at(25).x, 0.5); assert.equal(t.at(500).x, 1);
});
