/** Ghép thế giới, mạng, voice và giao diện. Mỗi phần hỏng riêng thì các phần khác vẫn chạy. */
import type { NetClient } from '../shared/app-contract.ts';
import { PROTOCOL_VERSION, VoiceState } from '../shared/protocol.ts';
import { createNetClient, type CampusNet } from './net/index.ts';
import { NoWebGL, createRuntime, type Runtime } from './runtime/index.ts';
import { createUi } from './ui/index.ts';
import { createVoiceClient, reportVoice, type CampusVoice, type PlaybackMode } from './voice/index.ts';

const app = document.querySelector<HTMLElement>('#app')!, stage = document.createElement('div'); stage.style.cssText = 'position:absolute;inset:0'; app.append(stage);
const ui = createUi(app), query = new URLSearchParams(location.search), API = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? (import.meta.env.DEV ? 'http://127.0.0.1:2567' : location.origin), KEY = 'campus.token';
const session = { get: () => { try { return sessionStorage.getItem(KEY); } catch { return null; } }, set: (t: string) => { try { sessionStorage.setItem(KEY, t); } catch { /* chế độ riêng tư */ } } }; // theo từng thẻ: mở hai thẻ là hai người
let runtime: Runtime | null = null, net: CampusNet | null = null, voice: CampusVoice | null = null, stopReport: (() => void) | null = null, token = '';
const post = async <T>(path: string, body: object, auth?: string): Promise<{ ok: true; data: T } | { ok: false; text: string }> => { try { const r = await fetch(`${API}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(auth && { authorization: `Bearer ${auth}` }) }, body: JSON.stringify(body) }), d = await r.json().catch(() => null); return r.ok ? { ok: true, data: d as T } : { ok: false, text: d?.text ?? 'Máy chủ campus chưa sẵn sàng' }; } catch { return { ok: false, text: 'Không kết nối được máy chủ campus' }; } };

const loading = createRuntime(stage, () => ui.typing, (k) => ui.loading(k)).then((r) => (runtime = r));
loading.catch((e: Error) => ui.veil({ title: e instanceof NoWebGL ? 'Trình duyệt chưa bật đồ họa 3D' : 'Chưa tải được campus', text: e instanceof NoWebGL ? 'Hãy bật tăng tốc phần cứng trong cài đặt trình duyệt, hoặc mở bằng Chrome, Edge, Cốc Cốc bản mới.' : `${e.message}. Kiểm tra mạng rồi thử lại.`, button: { label: 'Tải lại', run: () => location.reload() } }));

async function leave(): Promise<void> { stopReport?.(); stopReport = null; const [n, v] = [net, voice]; net = null; voice = null; ui.leaveWorld(); await Promise.allSettled([v?.leave(), n?.leave()]); }
function entry(): void {
  ui.showEntry(async (o) => {
    let r: Runtime; try { r = await loading; } catch { return 'Chưa tải được campus'; }
    const s = await post<{ token: string; protocol: number }>('/api/session', { ...o, ...(session.get() && { previousToken: session.get() }) }); if (!s.ok) return s.text; if (s.data.protocol !== PROTOCOL_VERSION) return 'Phiên bản đã cũ, hãy tải lại trang';
    token = s.data.token; session.set(token); const n = createNetClient(r.data.world), m = query.get('voice'), v = createVoiceClient({ mode: (['webaudio', 'loopback', 'element'].includes(m ?? '') ? m : 'webaudio') as PlaybackMode });
    let final = ''; n.on('notice', (x) => { if (x.code === 'KICKED' || x.code === 'FORBIDDEN') final = x.text; }); n.onStatus((st) => watch(n, st, () => final));
    try { await n.connect({ url: API, token }); } catch (e) { return (e as Error).message || 'Không vào được campus'; }
    net = n; voice = v; r.orbit.yaw = (n.state.players.get(n.selfId)!.yaw / 256) * Math.PI * 2; r.keyboard.clear(); (document.activeElement as HTMLElement | null)?.blur(); ui.enterWorld({ net: n, voice: v }); stopReport = reportVoice(n, v);
    void v.connect(async () => { const t = await post<{ url: string; token: string }>('/api/voice-token', {}, token); if (!t.ok) throw new Error(t.text); return t.data; }); return null;
  });
}
function watch(n: NetClient, st: NetClient['status'], why: () => string): void {
  if (n !== net) return;
  if (st === 'reconnecting') { const t0 = Date.now(), show = () => { if (n === net && n.status === 'reconnecting') { ui.veil({ title: 'Đang nối lại', text: `Mất kết nối ${Math.round((Date.now() - t0) / 1000)} giây. Bạn sẽ về đúng chỗ cũ nếu nối lại trong 30 giây.` }); setTimeout(show, 1000); } }; show(); }
  else if (st === 'online') ui.veil(null);
  else if (st === 'offline') { void leave(); ui.veil({ title: 'Bạn đã ra khỏi campus', text: why() || 'Không nối lại được máy chủ.', button: { label: 'Vào lại', run: () => { ui.veil(null); entry(); } } }); }
}
ui.onLeave = () => void leave().then(entry); entry();

let last = performance.now(), voiceAt = 0; const nobody: ReturnType<NetClient['frame']> = new Map();
function loop(now: number): void {
  requestAnimationFrame(loop); const dt = Math.min(0.25, (now - last) / 1000); last = now; const r = runtime; if (!r) return; if (!net) { r.orbit.yaw += dt * 0.03; r.orbit.follow(0, 0, -44, dt); r.render(dt, nobody, '', () => false, () => {}); return; }
  const n = net, v = voice, frame = n.frame(now, r.input(ui.typing ? { x: 0, y: 0, run: false } : ui.joystick)), me = frame.get(n.selfId); r.render(dt, frame, n.selfId, (id) => (v?.level(id) ?? 0) > 0.03, (id, at) => ui.overhead(id, at));
  if (v && me && now - voiceAt >= 100) { voiceAt = now; const others = new Map<string, Parameters<CampusVoice['update']>[1] extends Map<string, infer S> ? S : never>(); for (const [id, p] of frame) if (id !== n.selfId) others.set(id, { x: p.x, y: p.y + 1.6, z: p.z, zone: p.player.acousticZone, profile: p.player.voiceProfile, canSpeak: p.player.voice !== VoiceState.Off }); v.update({ x: me.x, y: me.y + 1.6, z: me.z, cameraYaw: r.orbit.yaw, zone: me.player.acousticZone }, others); }
}
requestAnimationFrame(loop);
// Cho kiểm thử tự động và gỡ lỗi; không chứa mã hay token.
Object.assign(window, { campus: { get net() { return net; }, get voice() { return voice; }, get runtime() { return runtime; } } });
