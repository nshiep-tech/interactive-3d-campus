import assert from 'node:assert/strict';
import { test } from 'node:test';
import { VOICE, VoiceState, voiceGain } from '../../shared/protocol.ts';
import type { NetClient } from '../../shared/app-contract.ts';
import { choose, split, type Source } from './select.ts';

const at = (x: number, o: Partial<Source> = {}): Source => ({ x, y: 1.6, z: 0, zone: 0, profile: 'normal', canSpeak: true, ...o }), ear = { x: 0, y: 1.6, z: 0, zone: 0 }, no = () => false;
test('chọn người nghe: khoảng đệm, tối đa 8, đang nói trước, người bị tắt tiếng không chiếm chỗ', () => {
  const one = (d: number, cur: string[]) => choose(ear, new Map([['a', at(d)]]), new Set(cur), no, no).size; assert.deepEqual([one(17.9, []), one(18.1, []), one(21.9, ['a']), one(22.1, ['a'])], [1, 0, 1, 0]);
  const many = new Map(Array.from({ length: 12 }, (_, i) => [`p${i}`, at(i + 1)])); assert.deepEqual([...choose(ear, many, new Set(), no, no)], ['p0', 'p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
  const c = choose(ear, many, new Set(), (i) => i === 'p11', (i) => i === 'p0'); assert.ok(c.has('p11') && !c.has('p0') && c.size === VOICE.maxSubscriptions); assert.equal(choose(ear, new Map([['a', at(1, { canSpeak: false })]]), new Set(), no, no).size, 0);
});
test('phần GainNode nhân phần PannerNode đúng bằng voiceGain, kể cả khi thu tầm nghe', () => {
  for (const p of Object.keys(VOICE.profiles) as (keyof typeof VOICE.profiles)[]) for (const s of [1, 0.75, 0.5]) for (let d = 0.2; d < 45; d += 0.7) { const g = split(d, p, true, s), pan = g.ref / (g.ref + g.rolloff * (Math.max(d, g.ref) - g.ref)); assert.ok(Math.abs(g.fade * pan - voiceGain(d / s, p)) < 1e-9); }
});
test('báo trạng thái micro: gộp, tối đa 2 lần mỗi giây, luôn đến bản mới nhất, gửi lại khi nối lại', async () => {
  (globalThis as Record<string, unknown>).window ??= globalThis; const { reportVoice } = await import('./index.ts'); const sent: number[] = []; let change = () => {}, status = (_: NetClient['status']) => {}, state: number = VoiceState.Off;
  const net = { status: 'online', sendVoiceState: (m: { voice: number }) => sent.push(m.voice), onStatus: (f: typeof status) => { status = f; return () => {}; }, on: () => () => {} } as unknown as NetClient, v = { status: 'online', get voiceState() { return state; }, profile: 'normal', onChange: (f: () => void) => { change = f; return () => {}; }, setAudience() {} };
  const stop = reportVoice(net, v as never), wait = (ms: number) => new Promise((r) => setTimeout(r, ms)); await wait(20); assert.deepEqual(sent, [0]); for (let i = 0; i < 20; i++) { state = i % 2 ? 2 : 1; change(); await wait(30); } await wait(650); assert.ok(sent.length <= 4, String(sent)); assert.equal(sent.at(-1), 2); const n = sent.length; status('online'); await wait(620); assert.equal(sent.length, n + 1); stop();
});
