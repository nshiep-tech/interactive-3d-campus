/** JWT HS256 cho phiên khách. Chỉ nhận đúng một thuật toán nên không bị đổi alg. */
import crypto from 'node:crypto';
import type { Claims } from '../../shared/app-contract.ts';

const HEAD = Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url');
export const SESSION_SECONDS = 12 * 3600, KEEP_ID_SECONDS = 30 * 86400;
const mac = (data: string, secret: string) => crypto.createHmac('sha256', secret).update(data).digest();

export function sign(c: Claims, secret: string, nowMs = Date.now()): { token: string; expiresAtMs: number } {
  const iat = Math.floor(nowMs / 1000), exp = iat + SESSION_SECONDS;
  const body = `${HEAD}.${Buffer.from(JSON.stringify({ sub: c.userId, role: c.role, name: c.name, characterId: c.characterId, outfit: c.outfit, kind: 'guest', iat, exp })).toString('base64url')}`;
  return { token: `${body}.${mac(body, secret).toString('base64url')}`, expiresAtMs: exp * 1000 };
}

function open(token: unknown, secret: string): (Record<string, unknown> & { iat: number; exp: number }) | null {
  if (typeof token !== 'string' || token.length > 2000) return null;
  const p = token.split('.'); if (p.length !== 3 || p[0] !== HEAD) return null;
  const want = mac(`${p[0]}.${p[1]}`, secret), got = Buffer.from(p[2]!, 'base64url');
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  try { const d = JSON.parse(Buffer.from(p[1]!, 'base64url').toString('utf8')); return typeof d.iat === 'number' && typeof d.exp === 'number' ? d : null; } catch { return null; }
}

export function verify(token: unknown, secret: string, nowMs = Date.now()): Claims | null {
  const d = open(token, secret); if (!d || d.exp * 1000 <= nowMs) return null;
  return { userId: String(d.sub), role: d.role === 'host' ? 'host' : 'guest', name: String(d.name), characterId: String(d.characterId), outfit: Number(d.outfit) >>> 0 };
}
/** Token cũ, kể cả đã hết hạn, còn dưới 30 ngày thì giữ được userId. */
export function previousUserId(token: unknown, secret: string, nowMs = Date.now()): string | null {
  const d = open(token, secret); return d && nowMs / 1000 - d.iat < KEEP_ID_SECONDS && typeof d.sub === 'string' ? d.sub : null;
}
