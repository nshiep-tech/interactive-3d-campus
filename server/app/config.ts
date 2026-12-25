/** Cấu hình từ biến môi trường. Xem .env.example. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { LIMITS } from '../../shared/protocol.ts';
/** Khi thử trên máy này: khóa ngẫu nhiên riêng của máy, lưu trong .local (không vào Git) để khởi động lại không mất phiên. */
function localSecret(): string {
  const f = path.resolve(import.meta.dirname, '../../.local/session-secret'); try { const s = fs.readFileSync(f, 'utf8').trim(); if (s.length >= 32) return s; } catch { /* chưa có */ }
  const s = crypto.randomBytes(32).toString('hex'); try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s, { mode: 0o600 }); } catch { /* thư mục chỉ đọc: dùng tạm cho lần chạy này */ } return s;
}
export interface Config { host: string; port: number; secret: string; accessCode: string; hostCode: string; origins: string[]; trustedIps: string[]; trustProxy: boolean; spawn: [number, number] | null; sessionsPerMinute: number }
export const CHARACTERS = ['nam-1', 'nu-1', 'nu-2', 'nu-3'];
const LOCAL = new Set(['127.0.0.1', '::1', 'localhost']);
const list = (s: string | undefined) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function readConfig(env: Record<string, string | undefined>): Config {
  const host = env.HOST ?? '127.0.0.1', port = Number(env.PORT ?? 2567), local = LOCAL.has(host);
  let secret = env.SESSION_SECRET ?? '';
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT không hợp lệ');
  if (secret.length < 32) {
    if (!local || secret || env.TRUST_PROXY === '1') throw new Error('SESSION_SECRET phải có ít nhất 32 ký tự (chỉ được bỏ trống khi HOST là localhost và không đứng sau proxy)');
    secret = localSecret();
  }
  if (!local && env.LIVEKIT_API_SECRET === 'secret') throw new Error('Không dùng khóa LiveKit mặc định của chế độ --dev ngoài localhost');
  const origins = [...list(env.ALLOWED_ORIGINS), ...list(env.RENDER_EXTERNAL_URL)].map((o) => o.replace(/\/+$/, '')); // Render tự điền địa chỉ của chính nó
  const perMinute = Number(env.SESSIONS_PER_MINUTE || LIMITS.sessionsPerMinutePerIp); if (!Number.isInteger(perMinute) || perMinute < 1) throw new Error('SESSIONS_PER_MINUTE không hợp lệ');
  if (!local && !origins.length) throw new Error('Thiếu ALLOWED_ORIGINS');
  const sp = env.CAMPUS_SPAWN ? env.CAMPUS_SPAWN.split(',').map(Number) : null; if (sp && (sp.length !== 2 || sp.some((v) => !Number.isFinite(v)))) throw new Error('CAMPUS_SPAWN phải có dạng x,z');
  return { host, port, secret, accessCode: env.ACCESS_CODE ?? '', hostCode: env.HOST_CODE ?? '', origins: origins.length ? origins : ['localhost', '127.0.0.1'].flatMap((h) => [port, 5173, 4173].map((p) => `http://${h}:${p}`)), trustedIps: list(env.RATE_LIMIT_TRUSTED_IPS), trustProxy: env.TRUST_PROXY === '1', spawn: sp as [number, number] | null, sessionsPerMinute: perMinute };
}
