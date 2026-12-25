/** Trang thử voice, không cần campus: người nghe đứng ở gốc, mọi người khác đứng cách d mét ngay trước mặt. */
import type { Source } from '../select.ts';
import { createVoiceClient, type CampusVoice, type PlaybackMode } from '../index.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T, q = new URLSearchParams(location.search), IDS = ['A', 'B', 'C'];
let v: CampusVoice | null = null, d = 2, audience: string[] = IDS, zone = 0;
if (q.get('who')) $<HTMLSelectElement>('who').value = q.get('who')!; if (q.get('mode')) $<HTMLSelectElement>('mode').value = q.get('mode')!;
$<HTMLInputElement>('d').oninput = (e) => { d = Number((e.target as HTMLInputElement).value); $('dv').textContent = String(d); };
$('go').onclick = async () => {
  const who = $<HTMLSelectElement>('who').value; v = createVoiceClient({ mode: $<HTMLSelectElement>('mode').value as PlaybackMode, rawMic: q.has('raw') }); v.setAudience(audience.filter((x) => x !== who));
  for (const b of ['mic', 'out']) $<HTMLButtonElement>(b).disabled = false; $<HTMLButtonElement>('go').disabled = true;
  await v.connect(async () => { const r = await fetch(`/spike-token?who=${who}`); if (!r.ok) throw new Error('không xin được token'); return r.json(); });
};
$('mic').onclick = async () => { const on = v!.mic === 'off', r = await v!.setMic(on ? 'open' : 'off'); $('mic').textContent = v!.mic === 'off' ? 'Bật micro' : 'Tắt micro'; if (r !== 'ok') alert(r === 'denied' ? 'Micro bị từ chối' : 'Không có micro'); };
$('out').onclick = async () => { await v?.leave(); v = null; for (const b of ['mic', 'out']) $<HTMLButtonElement>(b).disabled = true; $<HTMLButtonElement>('go').disabled = false; };
setInterval(() => {
  if (!v) return; const others = new Map<string, Source>(IDS.map((i) => [i, { x: 0, y: 1.6, z: d, zone, profile: 'normal', canSpeak: true }])); others.delete($<HTMLSelectElement>('who').value);
  v.update({ x: 0, y: 1.6, z: 0, zone: 0, cameraYaw: 0 }, others); $('log').textContent = `Kết nối: ${v.status}\nMicro: ${v.mic}\nĐang nhận tiếng của: ${v.subscribed().join(', ') || 'chưa ai'}\nĐộ lớn đang phát: ${v.rms().toFixed(4)}`;
}, 100);
// Cho bài kiểm thử tự động
Object.assign(window, { spike: { get v() { return v; }, set(o: { d?: number; audience?: string[]; zone?: number }) { if (o.d !== undefined) d = o.d; if (o.zone !== undefined) zone = o.zone; if (o.audience) { audience = o.audience; v?.setAudience(audience.filter((x) => x !== $<HTMLSelectElement>('who').value)); } } } });
