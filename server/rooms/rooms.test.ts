/** Chạy server thật trong tiến trình này, client thật của Colyseus nối vào. LiveKit là bản giả. */
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import http from 'node:http';
import { Server, matchMaker } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { Client, type Room } from '@colyseus/sdk';
import type { Claims, VoiceServer } from '../../shared/app-contract.ts';
import { VoiceState } from '../../shared/protocol.ts';
import { updateAudience, type Speaker } from './audience.ts';
import { CLOSE, createCampus } from './index.ts';
import { loadWorld } from './world-data.ts';

console.info = () => {}; // client Colyseus in nhật ký nối lại
const calls: string[] = [], voice: VoiceServer = { status: () => 'up', issue: async () => null, setCanPublish: async (u, c) => !!calls.push(`publish ${u} ${c}`), remove: async (u) => !!calls.push(`remove ${u}`) };
const verify = (t: string): Claims | null => { try { return JSON.parse(t); } catch { return null; } };
const campus = createCampus({ env: {}, log: () => {}, verify }, voice, { world: loadWorld(), spawn: [6, -58], reconnectSeconds: 1 });
const web = http.createServer(), game = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({ server: web }) }); let url = '';
type P = { x: number; y: number; z: number; move: number; lastInput: number; connected: boolean; acousticZone: number; voice: number; voiceProfile: string; outfit: number };
interface C { room: Room; id: string; chats: { text: string; from: string; scope: string }[]; audience: string[]; notices: string[]; results: Map<number, { ok: boolean; code?: string }>; left: number | null; me(): P; seen(id: string): P | undefined; go(x: number, z: number, run?: boolean): Promise<void> }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const until = async (f: () => unknown, what: string, ms = 3000) => { const end = Date.now() + ms; while (!f()) { if (Date.now() > end) assert.fail(`hết giờ chờ: ${what}`); await sleep(10); } };
let n = 0, seq = 0; const everyone: C[] = [];
async function enter(id = `u${++n}`, role: 'guest' | 'host' = 'guest'): Promise<C> {
  const room = await new Client(url).join('campus', { token: JSON.stringify({ userId: id, role, name: id, characterId: 'nam-1', outfit: 1 }), protocol: 1 }); room.reconnection.enabled = false;
  const st = () => (room.state as { players: Map<string, P> }).players;
  const c: C = { room, id, chats: [], audience: [], notices: [], results: new Map(), left: null, me: () => st().get(id)!, seen: (u) => st()?.get(u),
    async go(x, z, run = true) { const end = Date.now() + 40_000; for (;;) { const p = c.me(), dx = x - p.x / 100, dz = z - p.z / 100; if (Math.hypot(dx, dz) < 0.35 || Date.now() > end) break; room.send('input', { seq: seq = (seq + 1) & 65535, dir: ((Math.round((Math.atan2(dx, dz) / Math.PI / 2) * 256) % 256) + 256) % 256, moving: true, run }); await sleep(50); } room.send('input', { seq: seq = (seq + 1) & 65535, dir: 0, moving: false, run: false }); await sleep(120); const p = c.me(); assert.ok(Math.hypot(x - p.x / 100, z - p.z / 100) < 0.8, `${id} tới ${p.x},${p.z} thay vì ${x},${z}`); } };
  room.onMessage('chat', (m) => void c.chats.push(m)); room.onMessage('voiceAudience', (m) => void (c.audience = m.listeners)); room.onMessage('notice', (m) => void c.notices.push(m.code)); room.onMessage('result', (m) => void c.results.set(m.reqId, m)); room.onLeave((code) => void (c.left = code));
  everyone.push(c); await until(() => st()?.get(id), 'thấy mình'); return c;
}
let req = 0; const ask = async (c: C, k: string, m: object) => { const reqId = ++req; c.room.send(k, { ...m, reqId }); await until(() => c.results.has(reqId), `result ${k}`); return c.results.get(reqId)!; };
/** Cắt ngang đường truyền từ phía server, như khi mất mạng. */
const cut = (c: C) => { for (const k of matchMaker.getLocalRoomById(c.room.roomId).clients) if (k.sessionId === c.room.sessionId) (k.ref as unknown as { terminate(): void }).terminate(); };
const out = async (...cs: C[]) => { await Promise.all(cs.map((c) => c.left === null && c.room.leave())); await until(() => cs.every((c) => !campus.query.has(c.id)), 'rời phòng'); };
before(async () => { game.define('campus', campus.roomClass as never); await game.listen(0, '127.0.0.1'); url = `http://127.0.0.1:${(web.address() as { port: number }).port}`; await campus.openRoom(); });
after(async () => { await game.gracefullyShutdown(false); });
afterEach(async () => { const cs = everyone.splice(0); for (const c of cs) if (c.left === null) void c.room.leave(); await until(() => campus.query.count() === 0, 'dọn phòng', 4000); });

test('chỉ có một campus; client không tự tạo được phòng; token sai và phiên bản cũ bị từ chối', async () => {
  await assert.rejects(new Client(url).create('campus', {})); await assert.rejects(new Client(url).join('campus', { token: 'x', protocol: 1 })); await assert.rejects(new Client(url).join('campus', { token: JSON.stringify({ userId: 'z', role: 'guest', name: 'z', characterId: 'nam-1', outfit: 0 }), protocol: 0 }));
  const c = await enter(); await out(c); assert.equal(campus.query.count(), 0);
});
test('gửi vị trí giả không đổi được vị trí; gửi rác nhiều thì bị ngắt', async () => {
  const c = await enter(), p = { ...c.me() }; c.room.send('input', { seq: 1, dir: 0, moving: false, run: false, x: 5000, z: 5000 }); c.room.send('position', { x: 1, z: 1 }); c.room.send('input', { seq: 2, dir: 999, moving: true, run: true }); await sleep(200);
  assert.deepEqual([c.me().x, c.me().z], [p.x, p.z]); for (let i = 0; i < 30; i++) c.room.send('input', 'rac'); await until(() => c.left !== null, 'bị ngắt'); assert.equal(c.left, CLOSE.ABUSE);
  await until(() => !campus.query.has(c.id), 'không giữ chỗ cho người bị ngắt');
});
test('60 input mỗi giây trong 10 giây: không nhanh quá 3,7 m/s, vẫn báo đã nhận', async () => {
  const c = await enter(); await c.go(6, -50); const a = { ...c.me() }; const t0 = Date.now();
  // Gửi 60/giây vì trên 80 message/giây Colyseus tự ngắt kết nối (kiểm ở cuối bài).
  while (Date.now() - t0 < 10_000) { for (let i = 0; i < 3; i++) c.room.send('input', { seq: seq = (seq + 1) & 65535, dir: 0, moving: true, run: true }); await sleep(50); }
  await sleep(200); const v = Math.hypot(c.me().x - a.x, c.me().z - a.z) / 100 / ((Date.now() - t0 - 200) / 1000); assert.ok(v > 3 && v <= 3.7, `đo được ${v.toFixed(2)} m/s`); assert.equal(c.me().lastInput, seq);
  for (let i = 0; i < 200 && c.left === null; i++) c.room.send('input', { seq: seq = (seq + 1) & 65535, dir: 0, moving: true, run: true }); await until(() => c.left !== null, '200 message dồn một lúc thì bị ngắt');
});
test('đi từ sân qua cửa vào giảng đường; người kia thấy đúng chỗ', async () => {
  const a = await enter(), b = await enter(); await a.go(6, -63.5); assert.ok(a.me().acousticZone > 0); await until(() => b.seen(a.id)?.x === a.me().x && b.seen(a.id)?.z === a.me().z, 'b thấy a đúng chỗ'); await out(a, b); assert.ok(calls.includes(`remove ${a.id}`));
});
test('chat: ở gần chỉ tới người trong 15 m cùng vùng, riêng tư chỉ tới một người, chặn thì không nhận, giới hạn 5 tin mỗi 10 giây', async () => {
  const [a, b, inside, far] = await Promise.all([enter(), enter(), enter(), enter()]); await Promise.all([inside.go(6, -63.5), far.go(6, -40)]);
  assert.deepEqual(await ask(a, 'chat', { scope: 'near', text: ' chào\u202e ' }), { reqId: req, ok: true }); await sleep(100); const got = (c: C) => c.chats.map((m) => m.text);
  assert.deepEqual([a, b, inside, far].map(got), [['chào'], ['chào'], [], []]); await ask(a, 'chat', { scope: 'campus', text: 'cả campus' }); await ask(a, 'chat', { scope: 'private', to: far.id, text: 'riêng' }); await sleep(100);
  assert.deepEqual([b, inside, far].map(got), [['chào', 'cả campus'], ['cả campus'], ['cả campus', 'riêng']]);
  await ask(b, 'block', { userId: a.id, blocked: true }); await ask(a, 'chat', { scope: 'campus', text: 'nữa' }); await sleep(100); assert.equal(b.chats.length, 2); assert.equal(far.chats.at(-1)!.text, 'nữa');
  await ask(a, 'chat', { scope: 'campus', text: '5' }); assert.equal((await ask(a, 'chat', { scope: 'campus', text: '6' })).code, 'RATE_LIMIT'); assert.equal((await ask(b, 'chat', { scope: 'private', to: 'khong-co', text: 'x' })).code, 'NOT_FOUND'); assert.equal((await ask(b, 'chat', { scope: 'campus', text: 'x'.repeat(301) })).code, 'BAD_INPUT'); await out(a, b, inside, far);
});
test('danh sách người nghe voice: bật dưới 18 m, tắt trên 22 m, có khoảng đệm; người chặn nhau không có', async () => {
  const s: Speaker = { userId: 'a', x: 0, y: 0, z: 0, profile: 'normal', audience: new Set() }, at = (x: number, bl = false) => { updateAudience(s, [{ userId: 'b', x, y: 0, z: 0 }], () => bl); return s.audience.has('b'); };
  assert.deepEqual([at(18.1), at(17.9), at(21.9), at(22.1), at(21.9), at(5), at(5, true)], [false, true, true, false, false, true, false]);
  const a = await enter(), b = await enter(); await sleep(300); assert.deepEqual(a.audience, []); a.room.send('voiceState', { voice: VoiceState.Open, profile: 'lecture' }); await until(() => a.audience.includes(b.id), 'có người nghe'); assert.equal(b.seen(a.id)!.voiceProfile, 'normal', 'khách không dùng được giọng giảng bài');
  await b.go(6, -35); await until(() => !a.audience.length, 'ra xa thì hết nghe'); await b.go(6, -50); await until(() => a.audience.includes(b.id), 'lại gần'); await ask(b, 'block', { userId: a.id, blocked: true }); await until(() => !a.audience.length, 'chặn'); await out(a, b);
});
test('giảng viên tắt tiếng và mời ra; khách không làm được', async () => {
  const h = await enter('thay', 'host'), g = await enter(); assert.equal((await ask(g, 'hostAction', { kind: 'kick', target: h.id })).code, 'FORBIDDEN'); g.room.send('voiceState', { voice: VoiceState.Open, profile: 'normal' }); await until(() => h.seen(g.id)?.voice === 2, 'mở micro');
  assert.ok((await ask(h, 'hostAction', { kind: 'mute', target: g.id })).ok); assert.ok(calls.includes(`publish ${g.id} false`)); await until(() => h.seen(g.id)?.voice === VoiceState.Muted, 'bị tắt tiếng'); assert.equal((await ask(g, 'chat', { scope: 'campus', text: 'x' })).code, 'FORBIDDEN'); assert.ok(campus.query.isMuted(g.id));
  assert.ok((await ask(h, 'hostAction', { kind: 'kick', target: g.id })).ok); await until(() => g.left === CLOSE.KICKED, 'bị mời ra'); assert.ok(campus.query.isKicked(g.id)); await assert.rejects(enter(g.id)); assert.equal(campus.query.count(), 1); await out(h);
});
test('bị mời ra: cắt mạng đúng lúc hay lờ lệnh đóng đều không vào lại được, không gửi được gì', async () => {
  const h = await enter('thay2', 'host'), g = await enter(), ref = matchMaker.getLocalRoomById(g.room.roomId).clients.find((k) => k.sessionId === g.room.sessionId)!.ref as unknown as { close(): void; terminate(): void }, t = g.room.reconnectionToken; ref.close = () => {}; // lệnh đóng không tới nơi
  assert.ok((await ask(h, 'hostAction', { kind: 'kick', target: g.id })).ok); assert.ok(!campus.query.has(g.id)); g.room.send('chat', { reqId: 1, scope: 'campus', text: 'vẫn còn đây' }); await sleep(150); assert.equal(h.chats.length, 0); ref.terminate(); await sleep(100); await assert.rejects(new Client(url).reconnect(t)); assert.equal(campus.query.count(), 1); g.left ??= 0;
});
test('không có token thì không giữ được chỗ nào', async () => { for (let i = 0; i < 40; i++) assert.notEqual((await fetch(`${url}/matchmake/joinOrCreate/campus`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json' } })).status, 200); const c = await enter(); assert.ok(c.me()); });
test('kết nối mới cùng userId thay kết nối cũ, giữ vị trí; rớt mạng giữ chỗ rồi mới mất', async () => {
  const w = await enter(), a = await enter(); await a.go(8, -50); const p = { ...a.me() }, b = await enter(a.id); await until(() => a.left === CLOSE.REPLACED, 'cửa sổ cũ bị đóng'); assert.deepEqual([b.me().x, b.me().z], [p.x, p.z]); await sleep(100); assert.equal(campus.query.count(), 2); await b.go(8, -48);
  cut(b); await until(() => w.seen(a.id)?.connected === false, 'báo rớt mạng'); assert.ok(campus.query.has(a.id)); await until(() => !w.seen(a.id), 'hết giờ giữ chỗ'); assert.equal(campus.query.count(), 1);
  const c = await enter(); cut(c); await until(() => w.seen(c.id)?.connected === false, 'rớt'); const d = await enter(c.id); assert.equal(d.me().connected, true); await sleep(1200); assert.ok(campus.query.has(c.id), 'vào lại trong lúc giữ chỗ thì không bị xóa'); await out(w, d);
});
test('đủ 20 người thì người thứ 21 bị từ chối, người đang ở trong vẫn vào lại được', async () => {
  const all = await Promise.all(Array.from({ length: 20 }, () => enter())); assert.equal(campus.query.count(), 20); await assert.rejects(enter('u-21')); const again = await enter(all[0]!.id); assert.equal(campus.query.count(), 20); await out(again, ...all.slice(1));
});
test('server tắt thì báo SERVER_RESTART trước', async () => { const c = await enter(); void game.gracefullyShutdown(false); await until(() => c.notices.includes('SERVER_RESTART'), 'thông báo'); await until(() => c.left !== null, 'đóng'); assert.equal(c.left, CLOSE.SHUTDOWN); });
