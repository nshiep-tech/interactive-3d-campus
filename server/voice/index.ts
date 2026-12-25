/** V01: cấp token LiveKit, tắt tiếng, gỡ người, và cho biết LiveKit còn sống không. Không bao giờ ném lỗi ra ngoài. */
import { AccessToken, RoomServiceClient, TrackSource } from 'livekit-server-sdk';
import type { RoomQuery, ServerDeps, VoiceServer } from '../../shared/app-contract.ts';

const ROOM = 'campus', TOKEN_SECONDS = 60, SWEEP_MS = 3000, STATUS_MS = 10_000;

/** guard: 3 giây một lần, gỡ người không còn ở campus và bỏ quyền phát của người đang bị tắt tiếng. Cần vì token đã cấp vẫn dùng được tới khi hết hạn. */
export interface GuardedVoice extends VoiceServer { guard(room: RoomQuery): () => void }
export const createVoiceServer = ({ env, log }: Pick<ServerDeps, 'env' | 'log'>): GuardedVoice => {
  const url = env.LIVEKIT_URL, key = env.LIVEKIT_API_KEY, secret = env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) { log('voice_disabled'); return { status: () => 'down', issue: async () => null, setCanPublish: async () => false, remove: async () => false, guard: () => () => {} }; }
  const api = new RoomServiceClient(env.LIVEKIT_API_URL ?? url.replace(/^ws/, 'http'), key, secret, { requestTimeout: 3 } as never);
  let up: 'up' | 'down' = 'down', checked = 0, busy = false;
  const probe = async () => {
    if (busy) return; busy = true;
    try { await api.listRooms([ROOM]); if (up === 'down') log('voice_up'); up = 'up'; } catch (e) { if (up === 'up' || !checked) log('voice_down', { reason: (e as Error).message }); up = 'down'; } finally { checked = Date.now(); busy = false; }
  };
  void probe();
  const safe = async (name: string, f: () => Promise<unknown>) => { try { await f(); return true; } catch (e) { log('voice_error', { name, reason: (e as Error).message }); return false; } };
  return {
    guard(room) {
      let running = false, empty = false; const t = setInterval(async () => {
        if (running || up === 'down' || (empty && !room.count())) return; empty = !room.count(); running = true; // không có ai thì chỉ quét thêm một lần rồi nghỉ
        try { for (const p of await api.listParticipants(ROOM)) { if (!room.has(p.identity)) await api.removeParticipant(ROOM, p.identity); else if (room.isMuted(p.identity) && p.permission?.canPublish) await api.updateParticipant(ROOM, p.identity, undefined, { canSubscribe: true, canPublish: false, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] }); } } catch { /* chưa có phòng voice hoặc LiveKit vừa tắt: lần sau kiểm lại */ } finally { running = false; }
      }, SWEEP_MS); t.unref(); return () => clearInterval(t);
    },
    status() { if (Date.now() - checked > STATUS_MS) void probe(); return up; },
    async issue(userId, canPublish) {
      const t = new AccessToken(key, secret, { identity: userId, ttl: TOKEN_SECONDS });
      t.addGrant({ room: ROOM, roomJoin: true, canSubscribe: true, canPublish, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE], canUpdateOwnMetadata: false });
      return { url, token: await t.toJwt(), expiresAtMs: Date.now() + TOKEN_SECONDS * 1000 };
    },
    setCanPublish: (userId, can) => safe('setCanPublish', () => api.updateParticipant(ROOM, userId, undefined, { canSubscribe: true, canPublish: can, canPublishData: false, canPublishSources: [TrackSource.MICROPHONE] })),
    remove: (userId) => safe('remove', () => api.removeParticipant(ROOM, userId)),
  };
};
