/** Cấu hình từ biến môi trường. Xem .env.example. */
export interface Config { host: string; port: number; secret: string; accessCode: string; hostCode: string; origins: string[]; trustedIps: string[]; trustProxy: boolean; spawn: [number, number] | null }
export const CHARACTERS = ['nam-1', 'nu-1'];
const LOCAL = new Set(['127.0.0.1', '::1', 'localhost']);
const list = (s: string | undefined) => (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);

export function readConfig(env: Record<string, string | undefined>): Config {
  const host = env.HOST ?? '127.0.0.1', port = Number(env.PORT ?? 2567), local = LOCAL.has(host);
  let secret = env.SESSION_SECRET ?? '';
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('PORT không hợp lệ');
  if (secret.length < 32) {
    if (!local || secret) throw new Error('SESSION_SECRET phải có ít nhất 32 ký tự (chỉ được bỏ trống khi HOST là localhost)');
    secret = 'chi-dung-khi-thu-tren-may-nay-0000'; // localhost: giữ cố định để khởi động lại không mất phiên thử
  }
  if (!local && env.LIVEKIT_API_SECRET === 'secret') throw new Error('Không dùng khóa LiveKit mặc định của chế độ --dev ngoài localhost');
  const origins = list(env.ALLOWED_ORIGINS); if (!local && !origins.length) throw new Error('Thiếu ALLOWED_ORIGINS');
  const sp = env.CAMPUS_SPAWN ? env.CAMPUS_SPAWN.split(',').map(Number) : null; if (sp && (sp.length !== 2 || sp.some((v) => !Number.isFinite(v)))) throw new Error('CAMPUS_SPAWN phải có dạng x,z');
  return { host, port, secret, accessCode: env.ACCESS_CODE ?? '', hostCode: env.HOST_CODE ?? '', origins: origins.length ? origins : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:4173', 'http://127.0.0.1:4173'], trustedIps: list(env.RATE_LIMIT_TRUSTED_IPS), trustProxy: env.TRUST_PROXY === '1', spawn: sp as [number, number] | null };
}
