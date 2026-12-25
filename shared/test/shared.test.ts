import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { MOVE, Move, VOICE, cleanText, isInputFrame, seqNewer, voiceGain, type InputFrame } from '../protocol.ts';
import { Nav, type Box } from '../nav.ts';
import { World } from '../world.ts';
import { radToDir, step, type Motion } from '../step.ts';
import { realWorld } from './load.ts';

const w = realWorld(), B = { x: [-50, 50] as [number, number], z: [-50, 50] as [number, number] };
const at = (x: number, z: number, y = 0): Motion => ({ x, y, z, yaw: 0, move: Move.Idle });
const go = (m: Motion, tx: number, tz: number, nav: Nav, run = true): Motion => { for (let k = 0; k < 4000; k++) { const d = Math.hypot(tx - m.x, tz - m.z); if (d < 0.12) return m; const n = step(m, { seq: k, dir: radToDir(Math.atan2(tx - m.x, tz - m.z)), moving: true, run: run && d > 0.4 }, nav); if (Math.hypot(n.x - m.x, n.z - m.z) < 1e-6) break; m = n; } return m; };
const near = (m: Motion, x: number, z: number, msg: string) => assert.ok(Math.hypot(m.x - x, m.z - z) < 0.2, `${msg}: dừng ở ${m.x.toFixed(2)}, ${m.z.toFixed(2)}`);

test('10.000 input ngẫu nhiên cho kết quả giống hệt nhau trên hai thế giới dựng riêng', () => {
  let seed = 11; const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 0x7fffffff;
  const inputs: InputFrame[] = Array.from({ length: 10000 }, (_, i) => ({ seq: i & 65535, dir: Math.floor(rnd() * 256), moving: rnd() > 0.05, run: rnd() > 0.5 }));
  let a = at(6, -60), b = at(6, -60); const w2 = realWorld(); for (const i of inputs) { a = step(a, i, w.nav); b = step(b, i, w2.nav); assert.deepEqual(a, b); assert.ok(w.nav.isFree(a.x, a.z, a.y)); }
});
test('tốc độ đúng 1,4 và 3,2 m/s', () => {
  const nav = new Nav([], [], B, () => ''); for (const [run, v] of [[false, MOVE.walk], [true, MOVE.run]] as const) for (const dir of [0, 37, 64, 200]) { let m = at(0, 0); for (let i = 0; i < 20; i++) m = step(m, { seq: i, dir, moving: true, run }, nav); assert.ok(Math.abs(Math.hypot(m.x, m.z) - v) < 1e-6); }
});
test('không xuyên tường mỏng, lên được bậc 0,15 m, không lên được bậc 0,3 m', () => {
  const wall: Box[] = [{ x0: -5, x1: 5, z0: 2, z1: 2.05, y0: 0, y1: 3 }], nav = new Nav(wall, [], B, () => ''); let m = at(0, 0); for (let i = 0; i < 100; i++) m = step(m, { seq: i, dir: 0, moving: true, run: true }, nav); assert.ok(m.z <= 2 - MOVE.radius + 1e-9);
  const st = (h: number) => { const n = new Nav([], [{ x0: -5, x1: 5, z0: 1, z1: 9, y: h }], B, () => ''); let q = at(0, 0); for (let i = 0; i < 20; i++) q = step(q, { seq: i, dir: 0, moving: true, run: true }, n); return q; };
  assert.equal(st(0.15).y, 0.15); assert.ok(st(0.3).z < 1.01); assert.equal(st(0.3).y, 0);
});
test('giảng đường thật: đi từ cổng qua cửa, lên tới hàng ghế 8; ra lại được', () => {
  let m: Motion = { ...w.spawnFor('u1'), move: Move.Idle }; assert.ok(Math.hypot(m.x, m.z - 80) <= 5.001);
  m = go(m, 6, -58, w.nav); near(m, 6, -58, 'trước cửa'); m = go(m, 6, -63.5, w.nav); near(m, 6, -63.5, 'qua cửa'); assert.equal(m.y, 0.02); assert.equal(w.zones[w.zoneAt(m.x, m.y, m.z) - 1]!.name, 'Giảng đường');
  m = go(m, 8, -65, w.nav); m = go(m, 8, -77.2, w.nav); near(m, 8, -77.2, 'lối bên'); assert.ok(Math.abs(m.y - 1.07) < 1e-9); m = go(m, 0, -77.2, w.nav); near(m, 0, -77.2, 'lối sau');
  m = go(m, 0, -66, w.nav); near(m, 0, -66, 'lối giữa'); assert.equal(m.y, 0.02); assert.equal(w.zoneAt(0, 0, 0), 0);
});
test('đi được giữa hai hàng ghế, không đi xuyên ghế', () => { let m = go(at(0, -70.63, 0.47), 6.5, -70.63, w.nav, false); assert.ok(m.x > 6.3, `tới ${m.x}`); const h = at(1.6, -70.63, 0.47); m = go(h, 1.6, -68.4, w.nav, false); assert.ok(m.z < -70.4, `tới ${m.z}`); });
test('cửa đóng thì cản, mở thì qua được', () => {
  const x = realWorld(); for (const o of x.objects.values()) if (o.kind === 'door') x.states.set(o.id, 'closed'); let m = go(at(6, -58), 6, -63.5, x.nav); assert.ok(m.z > -62); x.states.clear(); m = go(m, 6, -63.5, x.nav); near(m, 6, -63.5, 'cửa mở');
});
test('mã vật thể: 160 ghế, 4 cánh cửa, 1 bảng', () => { const n: Record<string, number> = {}; for (const o of w.objects.values()) n[o.kind] = (n[o.kind] ?? 0) + 1; assert.deepEqual(n, { door: 4, seat: 160, board: 1 }); assert.ok(w.objects.has('lecture-hall#canh_cua_trai_1')); assert.ok(w.objects.has('lecture-hall/ghe_h1_01')); });
test('đầu người ngồi ở cả 160 ghế và người đứng ở bục đều thuộc giảng đường; ngoài cửa 1 m thì không', () => { const inst = JSON.parse(fs.readFileSync(new URL('../../campus/world.json', import.meta.url), 'utf8')).instances as { id: string; position: [number, number, number] }[]; for (const i of inst.filter((q) => /ghe_|buc_/.test(q.id))) assert.equal(w.zoneAt(i.position[0], i.position[1] - 0.4, i.position[2]), 1, i.id); assert.equal(w.zoneAt(6, 0, -61), 0); });
test('tòa nhà xoay 90 độ: vật cản xoay theo', () => {
  const m = { h: { id: 'h', category: 'buildings', size_m: [4, 3, 2] as [number, number, number], glb: '', colliders: [{ id: 'a', x: [1, 2] as [number, number], z: [0, 0.2] as [number, number], y: [0, 3] as [number, number] }] } };
  const x = new World([{ id: 'n', module: 'h', position: [10, 0, 10], rotation_y_deg: 90, zone: 'z' }], m, { bounds: B }); assert.equal(x.nav.isFree(10.1, 8.5, 0), false); assert.equal(x.nav.isFree(11.5, 10.1, 0), true);
});
test('protocol: seq quay vòng, kiểm tra dữ liệu, âm lượng luôn giảm và tắt hẳn', () => {
  assert.ok(seqNewer(0, 65535)); assert.ok(!seqNewer(65535, 0)); assert.ok(!isInputFrame({ seq: 1, dir: 256, moving: true, run: false })); assert.ok(!isInputFrame(null)); assert.ok(isInputFrame({ seq: 1, dir: 255, moving: true, run: false }));
  assert.equal(cleanText(' a\u202eb\n ', 10), 'a b'); assert.equal(cleanText('x'.repeat(11), 10), null); assert.equal(cleanText(5, 10), null);
  for (const p of Object.keys(VOICE.profiles) as (keyof typeof VOICE.profiles)[]) { let v = 2; for (let d = 0; d < 50; d += 0.1) { const g = voiceGain(d, p); assert.ok(g <= v && g >= 0); v = g; } assert.equal(voiceGain(VOICE.profiles[p].max, p), 0); }
});
test('shared không phụ thuộc Three.js, DOM hay module của Node; bản DOCS khớp bản dùng thật', () => {
  const dir = new URL('../', import.meta.url); for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.ts'))) { const s = fs.readFileSync(new URL(f, dir), 'utf8'); assert.doesNotMatch(s, /from '(node:|three|[^.])/, f); assert.doesNotMatch(s, /\b(document|window|process)\./, f); }
  const body = (s: string) => s.slice(s.indexOf('export')); for (const f of ['protocol.ts', 'world-schema.ts', 'app-contract.ts']) assert.equal(body(fs.readFileSync(new URL(f, dir), 'utf8')), body(fs.readFileSync(new URL(`../DOCS/design/${f}`, dir), 'utf8')), f);
});
