/** N01: phòng campus. Server quyết định mọi thứ; client chỉ nói ý định. Không await giữa lúc đọc và ghi trạng thái. */
import { Room, ServerError, matchMaker, type Client } from '@colyseus/core';
import crypto from 'node:crypto';
import type { Claims, RoomQuery, ServerDeps, VoiceServer } from '../../shared/app-contract.ts';
import { Emote, LIMITS, Move, NET, PROTOCOL_VERSION, VOICE, VoiceState, cleanText, isInputFrame, seqNewer, type ErrorCode, type InputFrame, type VoiceProfile } from '../../shared/protocol.ts';
import { step, toCm, type Motion } from '../../shared/step.ts';
import type { World } from '../../shared/world.ts';
import { updateAudience, type Speaker } from './audience.ts';
import { Bucket, Window } from './limits.ts';
import { CampusS, PlayerS } from './state.ts';

export const CLOSE = { REPLACED: 4101, KICKED: 4102, PROTOCOL: 4103, ABUSE: 4104, SHUTDOWN: 4105 } as const;

interface Member {
  userId: string; role: 'guest' | 'host'; client: Client; held: boolean; motion: Motion; queue: InputFrame[]; lastSeq: number; lastAt: number;
  inputs: Bucket; chat: Window; emotes: Window; other: Window; voice: Window; bad: Window; speaker: Speaker; blocked: Set<string>;
  release: (() => void) | null; wantVoice: VoiceState;
}
export interface RoomOptions { world: World; spawn?: [number, number] | null; reconnectSeconds?: number }
type Req = Record<string, unknown> & { reqId: number };

export function createCampus(deps: ServerDeps, voice: VoiceServer, o: RoomOptions) {
  const { world } = o, members = new Map<string, Member>(), muted = new Set<string>(), kicked = new Map<string, number>();
  let created = false;
  const isKicked = (u: string) => { const t = kicked.get(u); if (t === undefined) return false; if (Date.now() < t) return true; kicked.delete(u); return false; };
  const query: RoomQuery = { count: () => members.size, has: (u) => members.has(u), isMuted: (u) => muted.has(u), isKicked };
  const blocked = (a: string, b: string) => Boolean(members.get(a)?.blocked.has(b) || members.get(b)?.blocked.has(a));

  class CampusRoom extends Room<{ state: CampusS }> {
    override autoDispose = false;
    override patchRate = NET.patchMs;
    override maxClients = NET.maxClients + 8; // dư chỗ kỹ thuật cho kết nối thay thế; giới hạn thật nằm ở onAuth
    override maxMessagesPerSecond = 80;
    private bySession = new Map<string, Member>();
    private sinceAudience = 0;

    override onCreate(): void {
      if (created) throw new ServerError(4000, 'Chỉ có một campus'); // chặn client tự tạo phòng
      created = true;
      const s = new CampusS(); s.protocol = PROTOCOL_VERSION; s.serverTimeMs = Date.now(); this.state = s;
      this.setTimestep((dt: number) => this.tick(dt), NET.stepMs);
      this.onMessage('input', (c, m) => this.onInput(c, m));
      this.onMessage('voiceState', (c, m) => this.onVoiceState(c, m));
      for (const k of ['chat', 'emote', 'outfit', 'block', 'hostAction', 'interact', 'social', 'socialReply', 'leaveSocial', 'activity']) this.onMessage(k, (c, m) => this.onRequest(k, c, m));
      this.onMessage('*', (c) => this.bad(this.bySession.get(c.sessionId)));
    }

    /** Chạy trước khi giữ chỗ, nên yêu cầu không có token không chiếm được chỗ nào. */
    static override async onAuth(_token: string, options: { token?: unknown; protocol?: unknown }): Promise<Claims> {
      if (options?.protocol !== PROTOCOL_VERSION) throw new ServerError(CLOSE.PROTOCOL, 'Phiên bản đã cũ, hãy tải lại trang');
      const c = deps.verify(String(options.token ?? '')); if (!c) throw new ServerError(401, 'Phiên không hợp lệ');
      if (isKicked(c.userId)) throw new ServerError(CLOSE.KICKED, 'Bạn vừa được mời ra khỏi campus');
      if (!members.has(c.userId) && members.size >= NET.maxClients) throw new ServerError(503, 'Campus đã đầy');
      return c;
    }

    override onJoin(client: Client, _options: unknown, auth?: Claims): void {
      const c = auth!, now = Date.now(), old = members.get(c.userId); if (isKicked(c.userId)) throw new ServerError(CLOSE.KICKED, 'Bạn vừa được mời ra khỏi campus');
      let m: Member;
      if (old) { // kết nối mới thay kết nối cũ, giữ nguyên vị trí
        this.bySession.delete(old.client.sessionId); const prev = old.client, release = old.release;
        m = old; Object.assign(m, { client, held: false, queue: [], lastSeq: -1, release: null, role: c.role, wantVoice: VoiceState.Off });
        if (release) release(); else prev.leave(CLOSE.REPLACED);
      } else {
        if (members.size >= NET.maxClients) throw new ServerError(503, 'Campus đã đầy');
        const at = o.spawn ? { x: o.spawn[0], z: o.spawn[1], y: world.nav.floorAt(o.spawn[0], o.spawn[1], 0), yaw: 128 } : world.spawnFor(c.userId);
        m = { userId: c.userId, role: c.role, client, held: false, motion: { ...at, move: Move.Idle }, queue: [], lastSeq: -1, lastAt: now, inputs: new Bucket(NET.maxInputsPerSecond, NET.inputBurst, now), chat: new Window(LIMITS.chatPer10s, 10_000), emotes: new Window(LIMITS.emotePer10s, 10_000),
          other: new Window(LIMITS.otherPer10s, 10_000), voice: new Window(LIMITS.voiceStatePerSecond, 1000), bad: new Window(LIMITS.badMessagesPer10s, 10_000), speaker: { userId: c.userId, x: at.x, y: at.y, z: at.z, profile: 'normal', audience: new Set() }, blocked: new Set(), release: null, wantVoice: VoiceState.Off };
        members.set(c.userId, m);
      }
      this.bySession.set(client.sessionId, m);
      const p = this.state.players.get(c.userId) ?? new PlayerS();
      Object.assign(p, { displayName: c.name, characterId: c.characterId, outfit: c.outfit, role: c.role, emote: 0, emoteSeq: p.emoteSeq ?? 0, seatId: '', groupId: '', activityId: '', voice: VoiceState.Off, voiceProfile: 'normal', lastInput: 0, connected: true });
      this.write(p, m); if (!this.state.players.has(c.userId)) this.state.players.set(c.userId, p);
      deps.log('join', { userId: c.userId, players: members.size });
    }

    override onDrop(client: Client, code?: number): void {
      const m = this.bySession.get(client.sessionId); if (!m || (code !== undefined && Object.values(CLOSE).includes(code as never))) return; // bị thay hoặc mời ra thì không giữ chỗ
      m.held = true; m.queue = []; m.motion.move = Move.Idle;
      const p = this.state.players.get(m.userId); if (p) { p.connected = false; p.move = Move.Idle; p.voice = VoiceState.Off; }
      const hold = this.allowReconnection(client, o.reconnectSeconds ?? NET.reconnectSeconds); hold.catch(() => {}); m.release = () => hold.reject();
      deps.log('drop', { userId: m.userId });
    }
    override onReconnect(client: Client): void {
      const m = this.bySession.get(client.sessionId); if (!m) return;
      m.client = client; m.held = false; m.release = null; m.queue = []; m.lastSeq = -1;
      const p = this.state.players.get(m.userId); if (p) { p.connected = true; p.lastInput = 0; } deps.log('reconnect', { userId: m.userId });
    }
    override onLeave(client: Client): void {
      const m = this.bySession.get(client.sessionId); if (!m) return; // đã được kết nối mới thay
      this.bySession.delete(client.sessionId); members.delete(m.userId); this.state.players.delete(m.userId);
      void voice.remove(m.userId); deps.log('leave', { userId: m.userId, players: members.size });
    }
    override onBeforeShutdown(): void { this.broadcast('notice', { code: 'SERVER_RESTART', text: 'Máy chủ sắp khởi động lại, bạn sẽ được nối lại tự động' }); this.clock.setTimeout(() => void this.disconnect(CLOSE.SHUTDOWN), 300); }
    override onDispose(): void { created = false; members.clear(); }

    private write(p: PlayerS, m: Member): void {
      const { x, y, z, yaw, move } = m.motion; p.x = toCm(x); p.y = toCm(y); p.z = toCm(z); p.yaw = yaw; p.move = move; p.acousticZone = world.zoneAt(x, y, z);
    }
    private tick(dt: number): void {
      const now = Date.now(); this.state.serverTimeMs = now;
      for (const m of members.values()) {
        const p = this.state.players.get(m.userId); if (!p) { m.queue = []; continue; }
        if (!m.queue.length) { if (m.motion.move !== Move.Idle && now - m.lastAt > 300) { m.motion.move = Move.Idle; p.move = Move.Idle; } continue; } // tab bị ẩn khi đang đi thì đứng lại
        m.lastAt = now;
        for (const i of m.queue) { if (m.inputs.take(now)) m.motion = step(m.motion, i, world.nav); p.lastInput = i.seq; } // phần vượt bị bỏ nhưng vẫn báo đã nhận, client sẽ tự chỉnh
        m.queue = []; this.write(p, m);
      }
      this.sinceAudience += dt; if (this.sinceAudience >= 200) { this.sinceAudience = 0; for (const m of members.values()) this.audience(m, false); }
    }
    private audience(m: Member, force: boolean): void {
      const p = this.state.players.get(m.userId); if (!p || m.held) return;
      if (p.voice === VoiceState.Off || muted.has(m.userId)) { if (m.speaker.audience.size || force) { m.speaker.audience.clear(); m.client.send('voiceAudience', { listeners: [] }); } return; }
      Object.assign(m.speaker, { x: m.motion.x, y: m.motion.y, z: m.motion.z, profile: p.voiceProfile });
      const others = [...members.values()].filter((q) => !q.held).map((q) => ({ userId: q.userId, x: q.motion.x, y: q.motion.y, z: q.motion.z }));
      if (updateAudience(m.speaker, others, blocked) || force) m.client.send('voiceAudience', { listeners: [...m.speaker.audience] });
    }

    /** Gỡ khỏi campus NGAY, trước khi báo cho client: dù client cắt mạng hay lờ lệnh đóng thì cũng không giữ chỗ, không gửi được gì nữa. */
    private evict(m: Member, code: number, text?: string): void {
      const { client, release, held } = m; this.bySession.delete(client.sessionId); members.delete(m.userId); this.state.players.delete(m.userId); void voice.remove(m.userId); deps.log('evict', { userId: m.userId, code });
      if (held) { release?.(); return; } if (text) client.send('notice', { code: 'KICKED', text }); client.leave(code); setTimeout(() => { try { (client.ref as unknown as { terminate?(): void }).terminate?.(); } catch { /* đã đóng */ } }, 2000).unref();
    }
    private bad(m: Member | undefined): void { if (m && !m.bad.take(Date.now())) this.evict(m, CLOSE.ABUSE); }
    private onInput(client: Client, i: unknown): void {
      const m = this.bySession.get(client.sessionId); if (!m) return; if (!isInputFrame(i)) return this.bad(m);
      if (m.lastSeq >= 0 && !seqNewer(i.seq, m.lastSeq)) return; m.lastSeq = i.seq;
      if (m.queue.length < 64) m.queue.push({ seq: i.seq, dir: i.dir, moving: i.moving, run: i.run });
    }
    private onVoiceState(client: Client, v: unknown): void {
      const m = this.bySession.get(client.sessionId); if (!m) return; const { voice: s, profile } = (v ?? {}) as { voice?: unknown; profile?: unknown };
      if (!Number.isInteger(s) || (s as number) < 0 || (s as number) > 3 || typeof profile !== 'string' || !Object.hasOwn(VOICE.profiles, profile)) return this.bad(m);
      if (!m.voice.take(Date.now())) return;
      m.wantVoice = s as VoiceState; const p = this.state.players.get(m.userId)!; p.voice = muted.has(m.userId) && (s as number) > VoiceState.Off ? VoiceState.Muted : (s as VoiceState);
      p.voiceProfile = (profile === 'lecture' && m.role !== 'host' ? 'normal' : profile) as VoiceProfile; // chỉ giảng viên dùng giọng giảng bài
      this.audience(m, true);
    }
    private onRequest(kind: string, client: Client, raw: unknown): void {
      const m = this.bySession.get(client.sessionId); if (!m) return; const q = raw as Req;
      if (typeof q !== 'object' || q === null || !Number.isInteger(q.reqId)) return this.bad(m);
      const code = this.handle(kind, m, q); if (code === 'BAD_INPUT') this.bad(m);
      client.send('result', code ? { reqId: q.reqId, ok: false, code } : { reqId: q.reqId, ok: true });
    }
    private handle(kind: string, m: Member, q: Req): ErrorCode | null {
      const now = Date.now(), p = this.state.players.get(m.userId)!, gap = (o2: Member) => Math.hypot(o2.motion.x - m.motion.x, o2.motion.y - m.motion.y, o2.motion.z - m.motion.z);
      const target = (u: unknown) => (typeof u === 'string' && u !== m.userId ? members.get(u) : undefined);
      if (kind === 'chat') {
        const text = cleanText(q.text, LIMITS.chatMax), scope = q.scope; if (!text || !['campus', 'near', 'group', 'private'].includes(scope as string)) return 'BAD_INPUT';
        if (!m.chat.take(now)) return 'RATE_LIMIT'; if (muted.has(m.userId)) return 'FORBIDDEN'; if (scope === 'group') return 'NOT_FOUND';
        const to = scope === 'private' ? target(q.to) : undefined; if (scope === 'private' && !to) return 'NOT_FOUND';
        const zone = p.acousticZone, msg = { id: crypto.randomUUID(), from: m.userId, ...(to && { to: to.userId }), scope, text, atMs: now };
        for (const r of members.values()) {
          if (r.held) continue; const self = r === m; if (!self && blocked(m.userId, r.userId)) continue;
          if (scope === 'private' && !self && r !== to) continue;
          if (scope === 'near' && !self && (gap(r) > LIMITS.nearChatRange || this.state.players.get(r.userId)!.acousticZone !== zone)) continue;
          r.client.send('chat', msg);
        }
        return null;
      }
      if (kind === 'emote') {
        if (!Number.isInteger(q.emote) || !(Object.values(Emote) as number[]).includes(q.emote as number) || q.emote === Emote.None) return 'BAD_INPUT'; if (!m.emotes.take(now)) return 'RATE_LIMIT';
        if (q.to !== undefined) { const t = target(q.to); if (!t || blocked(m.userId, t.userId)) return 'NOT_FOUND'; if (gap(t) > LIMITS.socialRange) return 'TOO_FAR'; if (!t.held) t.client.send('greeted', { from: m.userId, emote: q.emote }); }
        p.emote = q.emote as Emote; p.emoteSeq = (p.emoteSeq + 1) & 255; return null;
      }
      if (!m.other.take(now)) return 'RATE_LIMIT';
      if (kind === 'outfit') { if (!Number.isInteger(q.outfit) || (q.outfit as number) < 0 || (q.outfit as number) > 0xffffffff || q.characterId !== p.characterId) return 'BAD_INPUT'; p.outfit = q.outfit as number; return null; }
      if (kind === 'block') { if (typeof q.userId !== 'string' || typeof q.blocked !== 'boolean' || q.userId === m.userId) return 'BAD_INPUT'; if (q.blocked) { if (m.blocked.size >= 200) return 'FULL'; m.blocked.add(q.userId); } else m.blocked.delete(q.userId); this.audience(m, false); const t = members.get(q.userId); if (t) this.audience(t, false); return null; }
      if (kind === 'hostAction') {
        if (m.role !== 'host') return 'FORBIDDEN'; const t = target(q.target); if (!t) return 'NOT_FOUND'; if (t.role === 'host') return 'FORBIDDEN';
        if (q.kind === 'mute') { muted.add(t.userId); const tp = this.state.players.get(t.userId)!; if (tp.voice !== VoiceState.Off) tp.voice = VoiceState.Muted; void voice.setCanPublish(t.userId, false); t.client.send('notice', { code: 'MUTED_BY_HOST', text: 'Giảng viên đã tắt tiếng bạn' }); return null; }
        if (q.kind === 'unmute') { muted.delete(t.userId); this.state.players.get(t.userId)!.voice = t.held ? VoiceState.Off : t.wantVoice; void voice.setCanPublish(t.userId, true); return null; }
        if (q.kind === 'kick') { kicked.set(t.userId, now + LIMITS.kickMinutes * 60_000); this.evict(t, CLOSE.KICKED, 'Bạn được mời ra khỏi campus'); return null; }
        return 'BAD_INPUT';
      }
      return 'NOT_FOUND'; // interact, social, activity: làm ở giai đoạn 3 và 4
    }
  }
  /** Gọi sau khi server đã nghe cổng: phòng luôn có sẵn, client chỉ vào chứ không tạo. */
  const openRoom = () => matchMaker.createRoom('campus', {});
  return { roomClass: CampusRoom, query, openRoom };
}
