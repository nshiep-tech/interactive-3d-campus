/** S01: /health, /api/session, /api/voice-token. Không phụ thuộc phòng hay LiveKit cụ thể, chỉ hỏi qua RoomQuery và VoiceServer. */
import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { RoomQuery, ServerDeps, VoiceServer } from '../../shared/app-contract.ts';
import { LIMITS, NET, PROTOCOL_VERSION, cleanText } from '../../shared/protocol.ts';
import { CHARACTERS, type Config } from './config.ts';
import { previousUserId, sign, verify } from './token.ts';

type Handler = (req: IncomingMessage, res: ServerResponse, next: () => void) => void;

/** Cửa sổ trượt một phút. */
export class PerMinute {
  private hits = new Map<string, number[]>();
  private max: number;
  constructor(max: number) { this.max = max; }
  take(key: string, now = Date.now()): boolean {
    const a = (this.hits.get(key) ?? []).filter((t) => now - t < 60_000); if (a.length >= this.max) { this.hits.set(key, a); return false; }
    a.push(now); this.hits.set(key, a);
    if (this.hits.size > 5000) for (const [k, v] of this.hits) if (now - v.at(-1)! >= 60_000) this.hits.delete(k);
    return true;
  }
}
const same = (a: string, b: string) => { const h = (s: string) => crypto.createHash('sha256').update(s).digest(); return crypto.timingSafeEqual(h(a), h(b)); };

async function readBody(req: IncomingMessage): Promise<unknown> {
  // Có thể đã được tầng trên phân tích sẵn.
  const parsed = (req as { body?: unknown }).body; if (parsed !== undefined) return parsed;
  let n = 0; const parts: Buffer[] = []; for await (const c of req) { n += (c as Buffer).length; if (n > 8192) throw new Error('too large'); parts.push(c as Buffer); }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
}

export function createHandler(cfg: Config, deps: ServerDeps, room: RoomQuery, voice: VoiceServer): Handler {
  const sessions = new PerMinute(LIMITS.sessionsPerMinutePerIp), tokens = new PerMinute(LIMITS.voiceTokensPerMinute);
  const ipOf = (req: IncomingMessage) => ((cfg.trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim()) || req.socket.remoteAddress || '?').replace(/^::ffff:/, '');
  return (req, res, next) => {
    const path = (req.url ?? '').split('?')[0];
    if (path !== '/health' && !path!.startsWith('/api/')) return next();
    const origin = req.headers.origin, okOrigin = !origin || cfg.origins.includes(origin);
    const send = (code: number, body: object) => { if (res.headersSent) return; res.statusCode = code; res.setHeader('content-type', 'application/json; charset=utf-8'); res.setHeader('cache-control', 'no-store'); res.end(JSON.stringify(body)); };
    const fail = (code: number, error: string, text: string) => send(code, { error, text });
    if (origin && okOrigin) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'Origin'); }
    if (!okOrigin) return fail(403, 'ORIGIN', 'Trang này không được phép gọi máy chủ campus');
    if (req.method === 'OPTIONS') { res.setHeader('access-control-allow-methods', 'GET, POST'); res.setHeader('access-control-allow-headers', 'content-type, authorization'); res.setHeader('access-control-max-age', '600'); res.statusCode = 204; res.end(); return; }

    if (path === '/health' && req.method === 'GET') return send(200, { ok: true, protocol: PROTOCOL_VERSION, players: room.count(), voice: voice.status() });
    if (req.method !== 'POST') return fail(405, 'METHOD', 'Phương thức không hỗ trợ');

    void (async () => {
      if (path === '/api/session') {
        const ip = ipOf(req); if (!cfg.trustedIps.includes(ip) && !sessions.take(ip)) return fail(429, 'RATE_LIMIT', 'Vào quá nhiều lần, thử lại sau một phút');
        let b: Record<string, unknown>; try { b = (await readBody(req)) as never; if (typeof b !== 'object' || b === null) throw 0; } catch { return fail(400, 'BAD_INPUT', 'Dữ liệu không đọc được'); }
        const name = cleanText(b.displayName, LIMITS.nameMax), outfit = b.outfit;
        if (!name || [...name].length < LIMITS.nameMin) return fail(400, 'NAME', `Tên cần từ ${LIMITS.nameMin} đến ${LIMITS.nameMax} ký tự`);
        if (!CHARACTERS.includes(b.characterId as string)) return fail(400, 'CHARACTER', 'Nhân vật không có trong danh sách');
        if (!Number.isInteger(outfit) || (outfit as number) < 0 || (outfit as number) > 0xffffffff) return fail(400, 'OUTFIT', 'Màu trang phục không hợp lệ');
        let role: 'guest' | 'host' = 'guest';
        if (b.hostCode) { if (!cfg.hostCode || !same(String(b.hostCode), cfg.hostCode)) return fail(403, 'HOST_CODE', 'Mã giảng viên không đúng'); role = 'host'; }
        else if (cfg.accessCode && !same(String(b.accessCode ?? ''), cfg.accessCode)) return fail(403, 'ACCESS_CODE', 'Mã vào campus không đúng');
        const old = previousUserId(b.previousToken, cfg.secret), userId = old ?? `u_${crypto.randomBytes(9).toString('base64url')}`;
        if (old && room.isKicked(old)) return fail(403, 'KICKED', 'Bạn vừa được mời ra khỏi campus, thử lại sau ít phút');
        if (room.count() >= NET.maxClients && !(old && room.has(old))) return fail(503, 'FULL', 'Campus đã đầy, thử lại sau');
        const s = sign({ userId, role, name, characterId: b.characterId as string, outfit: outfit as number }, cfg.secret);
        deps.log('session', { userId, role }); return send(200, { userId, role, ...s, protocol: PROTOCOL_VERSION });
      }
      if (path === '/api/voice-token') {
        const c = verify((req.headers.authorization ?? '').replace(/^Bearer /, ''), cfg.secret); if (!c) return fail(401, 'SESSION', 'Phiên không hợp lệ hoặc đã hết hạn');
        if (!tokens.take(c.userId)) return fail(429, 'RATE_LIMIT', 'Xin kết nối voice quá nhanh');
        if (!room.has(c.userId)) return fail(409, 'NOT_IN_CAMPUS', 'Cần vào campus trước');
        const v = voice.status() === 'up' ? await voice.issue(c.userId, !room.isMuted(c.userId)) : null; if (!v) return fail(503, 'VOICE_DOWN', 'Voice đang tạm ngừng');
        return send(200, v);
      }
      return fail(404, 'NOT_FOUND', 'Không có đường dẫn này');
    })().catch((e: Error) => { deps.log('http_error', { path, reason: e.message }); fail(500, 'SERVER', 'Máy chủ gặp lỗi'); });
  };
}
export const createHttpApp = (cfg: Config) => (deps: ServerDeps, room: RoomQuery, voice: VoiceServer) => { const h = createHandler(cfg, deps, room, voice); return (app: unknown) => { (app as { use(h: Handler): void }).use(h); }; };
