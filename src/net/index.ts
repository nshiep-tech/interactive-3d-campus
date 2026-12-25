/** N01: kết nối phòng campus, dự đoán bản thân, nội suy người khác, tự nối lại. */
import { Client, type Room } from '@colyseus/sdk';
import type { NetClient, Result } from '../../shared/app-contract.ts';
import { LIMITS, MOVE, PROTOCOL_VERSION, type CampusState, type PlayerState, type ServerMessages } from '../../shared/protocol.ts';
import { dirToRad, radToDir } from '../../shared/step.ts';
import type { World } from '../../shared/world.ts';
import { ServerClock, Track, turn } from './interpolate.ts';
import { Predictor } from './predict.ts';

/** Phải khớp CLOSE trong server/rooms/index.ts; src/net/net.test.ts kiểm tra. */
export const FINAL_CODES: Record<number, string> = { 4101: 'Bạn vừa vào campus từ một cửa sổ khác', 4102: 'Bạn được mời ra khỏi campus', 4103: 'Phiên bản đã cũ, hãy tải lại trang', 4104: 'Kết nối gửi dữ liệu không hợp lệ', 401: 'Phiên đã hết hạn, hãy vào lại' };
const MESSAGES = ['result', 'chat', 'socialRequest', 'socialUpdate', 'voiceAudience', 'greeted', 'notice'] as const, REJOIN_MS = 120_000;
type Status = NetClient['status'];
type Frame = ReturnType<NetClient['frame']>;

export interface CampusNet extends NetClient { readonly stats: { corrections: number; lastError: number } }

export function createNetClient(world: World): CampusNet {
  let room: Room | null = null, status: Status = 'offline', selfId = '', reqId = 0, last: number | null = null, me: Predictor | null = null, wanted = false, opened: { url: string; token: string } | null = null;
  let clock = new ServerClock(); const tracks = new Map<string, Track>(), yaws = new Map<string, number>(), waiting = new Map<number, (r: Result) => void>(), statusFns = new Set<(s: Status) => void>(), handlers = new Map<string, Set<(m: never) => void>>();
  const empty: CampusState = { protocol: PROTOCOL_VERSION, serverTimeMs: 0, players: new Map(), objects: new Map(), activities: new Map() };
  const set = (s: Status) => { if (s === status) return; status = s; if (s !== 'online') { for (const f of waiting.values()) f({ ok: false, code: 'OFFLINE' }); waiting.clear(); } for (const f of statusFns) f(s); };
  const emit = <K extends keyof ServerMessages>(k: K, m: ServerMessages[K]) => { for (const f of handlers.get(k) ?? []) (f as (m: ServerMessages[K]) => void)(m); };
  const players = () => (room?.state as unknown as { players?: Map<string, PlayerState> } | undefined)?.players;
  const resetSelf = () => { const p = players()?.get(selfId); if (p) me = new Predictor(world.nav, { x: p.x / 100, y: p.y / 100, z: p.z / 100, yaw: p.yaw, move: 0 }); };

  function onState(): void {
    const s = room!.state as unknown as { serverTimeMs: number; players: Map<string, PlayerState> }, now = performance.now(); if (!s.players) return; clock.add(now, s.serverTimeMs);
    const alive = new Set<string>();
    s.players.forEach((p, id) => {
      alive.add(id); if (id === selfId) { if (me) me.confirm(p); else resetSelf(); return; }
      let t = tracks.get(id); if (!t) tracks.set(id, (t = new Track())); t.push({ t: s.serverTimeMs, x: p.x / 100, y: p.y / 100, z: p.z / 100, yaw: p.yaw, move: p.move });
    });
    for (const id of tracks.keys()) if (!alive.has(id)) { tracks.delete(id); yaws.delete(id); }
  }
  async function join(): Promise<void> {
    const o = opened!, r = await new Client(o.url).join('campus', { token: o.token, protocol: PROTOCOL_VERSION });
    if (!wanted) { void r.leave(); throw new Error('đã rời'); }
    room = r; me = null; clock = new ServerClock(); tracks.clear(); r.reconnection.maxRetries = 12; r.reconnection.minUptime = 0; r.reconnection.maxDelay = 4000;
    for (const k of MESSAGES) r.onMessage(k, (m: never) => { if (k === 'result') { const q = m as ServerMessages['result']; waiting.get(q.reqId)?.(q.ok ? { ok: true, ...(q.rev !== undefined && { rev: q.rev }) } : { ok: false, code: q.code }); waiting.delete(q.reqId); } emit(k, m); });
    r.onStateChange(() => { if (room === r) onState(); });
    r.onError((code, text) => console.warn('campus', code, text));
    r.onDrop(() => { if (room === r) set('reconnecting'); });
    r.onReconnect(() => { if (room === r) { me = null; clock = new ServerClock(); tracks.clear(); set('online'); } });
    r.onLeave((code) => { if (room !== r) return; room = null; me = null; const why = FINAL_CODES[code]; if (!wanted || why) { wanted = false; if (why) emit('notice', { code: code === 4102 ? 'KICKED' : 'FORBIDDEN', text: why }); set('offline'); } else void rejoin(); });
    await new Promise<void>((ok, no) => { const end = performance.now() + 5000, look = () => { if (players()?.get(selfId)) { if (!me) resetSelf(); ok(); } else if (room !== r) no(new Error('Bị ngắt khi đang vào')); else if (performance.now() > end) no(new Error('Không nhận được trạng thái campus')); else setTimeout(look, 20); }; look(); });
    set('online');
  }
  async function rejoin(): Promise<void> {
    set('reconnecting'); const end = Date.now() + REJOIN_MS;
    for (let wait = 1000; wanted && Date.now() < end; wait = Math.min(wait * 1.6, 6000)) {
      await new Promise((r) => setTimeout(r, wait + Math.random() * 500)); if (!wanted) return;
      try { await join(); return; } catch (e) { const code = (e as { code?: number }).code ?? 0; if (FINAL_CODES[code]) { wanted = false; emit('notice', { code: 'FORBIDDEN', text: FINAL_CODES[code]! }); break; } }
    }
    wanted = false; set('offline');
  }

  return {
    async connect(o) {
      opened = o; wanted = true; selfId = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(o.token.split('.')[1]!.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)))).sub; set('connecting');
      try { await join(); } catch (e) { wanted = false; room = null; set('offline'); throw e; }
    },
    async leave() { wanted = false; const r = room; room = null; me = null; set('offline'); if (r) await Promise.race([r.leave(), new Promise((k) => setTimeout(k, 1000))]); },
    get status() { return status; }, get selfId() { return selfId; },
    get state() { const p = players(); return p ? { ...empty, serverTimeMs: (room!.state as unknown as CampusState).serverTimeMs, players: p } : empty; },
    get stats() { return { corrections: me?.corrections ?? 0, lastError: me?.lastError ?? 0 }; },
    frame(nowMs, input) {
      const out: Frame = new Map(), all = players(), dt = Math.min(1000, Math.max(0, nowMs - (last ?? nowMs))); last = nowMs; if (!all) return out;
      const t = clock.renderTime(performance.now()), maxTurn = (MOVE.turnRate * dt) / 1000;
      all.forEach((p, id) => {
        let v: { x: number; y: number; z: number; yaw: number; move: PlayerState['move'] };
        if (id === selfId) {
          if (!me) return; const moving = status === 'online' && Math.hypot(input.x, input.z) > 0.05;
          for (const i of me.advance(dt, { dir: moving ? radToDir(Math.atan2(input.x, input.z)) : 0, moving, run: input.run })) if (status === 'online') room!.send('input', i);
          v = me.view();
        } else { const k = tracks.get(id); if (!k) return; v = k.at(t); }
        const want = dirToRad(v.yaw), yaw = turn(yaws.get(id) ?? want, want, maxTurn); yaws.set(id, yaw);
        out.set(id, { x: v.x, y: v.y, z: v.z, yaw, player: { displayName: p.displayName, characterId: p.characterId, outfit: p.outfit, role: p.role, x: p.x, y: p.y, z: p.z, yaw: v.yaw, move: v.move, emote: p.emote, emoteSeq: p.emoteSeq, seatId: p.seatId, groupId: p.groupId, activityId: p.activityId, acousticZone: p.acousticZone, voice: p.voice, voiceProfile: p.voiceProfile, lastInput: p.lastInput, connected: p.connected } });
      });
      return out;
    },
    request(k, m) {
      if (status !== 'online' || !room) return Promise.resolve({ ok: false, code: 'OFFLINE' });
      const id = (reqId = (reqId + 1) % 1e9); room.send(k, { ...m, reqId: id });
      return new Promise<Result>((r) => { const t = setTimeout(() => { waiting.delete(id); r({ ok: false, code: 'TIMEOUT' }); }, LIMITS.requestTimeoutMs); waiting.set(id, (x) => { clearTimeout(t); r(x); }); });
    },
    sendVoiceState(m) { if (status === 'online') room?.send('voiceState', m); },
    on(k, f) { let s = handlers.get(k); if (!s) handlers.set(k, (s = new Set())); s.add(f as never); return () => void s.delete(f as never); },
    onStatus(f) { statusFns.add(f); return () => void statusFns.delete(f); },
  };
}
