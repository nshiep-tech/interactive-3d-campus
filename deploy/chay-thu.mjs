#!/usr/bin/env node
/**
 * Chạy thử campus trên MỘT máy: LiveKit (voice), server và trang web ở cùng địa chỉ http://localhost:2567.
 *   node deploy/chay-thu.mjs                 chạy
 *   node deploy/chay-thu.mjs --tai-livekit   tải LiveKit 1.14.1 từ GitHub về .local/lk (có đối chiếu SHA-256) rồi chạy
 * Chỉ nghe trên máy này. Khóa LiveKit sinh mới mỗi lần chạy.
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const ROOT = path.resolve(import.meta.dirname, '..');
const V = '1.14.1', WIN = process.platform === 'win32', DIR = path.join(ROOT, '.local/lk'), BIN = path.join(DIR, WIN ? 'livekit-server.exe' : 'livekit-server');
export const livekitBin = () => [process.env.LIVEKIT_BIN, BIN].find((f) => f && fs.existsSync(f)) ?? null;

export async function downloadLiveKit() {
  const os = { win32: 'windows', linux: 'linux' }[process.platform], arch = { x64: 'amd64', arm64: 'arm64' }[process.arch]; if (!os || !arch) throw new Error('LiveKit không phát hành bản cho máy này. Trên macOS dùng: brew install livekit, rồi đặt LIVEKIT_BIN');
  const name = `livekit_${V}_${os}_${arch}.${WIN ? 'zip' : 'tar.gz'}`, base = `https://github.com/livekit/livekit/releases/download/v${V}/`; console.log(`Tải ${name}...`);
  const get = async (f) => { const r = await fetch(base + f); if (!r.ok) throw new Error(`Không tải được ${f} (${r.status})`); return Buffer.from(await r.arrayBuffer()); }, [data, sums] = [await get(name), (await get('checksums.txt')).toString()], want = sums.split('\n').find((l) => l.trim().endsWith(name))?.trim().split(/\s+/)[0], got = crypto.createHash('sha256').update(data).digest('hex');
  if (!want || want !== got) throw new Error('Mã SHA-256 không khớp, đã dừng'); fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(path.join(DIR, name), data); const r = spawnSync('tar', ['-xf', name], { cwd: DIR, stdio: 'inherit' }); if (r.status !== 0) throw new Error('Không giải nén được'); console.log('Đã có LiveKit.');
}
export async function startLiveKit({ port = 7880, key = 'campus', secret = crypto.randomBytes(32).toString('hex') } = {}) {
  const bin = livekitBin(); if (!bin) return null; const args = ['--dev', '--bind', '127.0.0.1', '--node-ip', '127.0.0.1', '--port', String(port), '--keys', `${key}: ${secret}`]; let p = null;
  const boot = async () => { p = spawn(bin, args, { stdio: 'ignore' }); p.on('error', (e) => console.error('LiveKit:', e.message)); for (let i = 0; i < 80; i++) { try { await fetch(`http://127.0.0.1:${port}`); return; } catch { await new Promise((r) => setTimeout(r, 100)); } } throw new Error('LiveKit không khởi động được'); };
  if (await fetch(`http://127.0.0.1:${port}`).then(() => true, () => false)) throw new Error(`Cổng ${port} đang có chương trình khác dùng, có thể là LiveKit của lần chạy trước chưa tắt. Hãy tắt nó rồi chạy lại`);
  await boot(); return { env: { LIVEKIT_URL: `ws://127.0.0.1:${port}`, LIVEKIT_API_KEY: key, LIVEKIT_API_SECRET: secret }, boot, kill: () => new Promise((r) => { if (!p || p.exitCode !== null || p.signalCode) return r(); p.once('exit', r); p.kill('SIGKILL'); }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [a, b] = process.versions.node.split('.').map(Number); if (a < 22 || (a === 22 && b < 18)) { console.error(`Cần Node.js 22.18 trở lên, máy đang có ${process.versions.node}`); process.exit(1); }
  if (process.argv.includes('--tai-livekit') && !livekitBin()) await downloadLiveKit().catch((e) => { console.error(e.message); process.exit(1); });
  if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.log('Dựng trang web lần đầu...'); const r = spawnSync(process.execPath, [path.join(ROOT, 'node_modules/vite/bin/vite.js'), 'build', '--logLevel', 'error'], { cwd: ROOT, stdio: 'inherit' }); if (r.status !== 0) process.exit(1); }
  const lk = await startLiveKit().catch((e) => { console.error(e.message); process.exit(1); }); if (!lk) console.log('Chưa có LiveKit nên campus chạy KHÔNG có voice. Muốn có: node deploy/chay-thu.mjs --tai-livekit');
  const { start } = await import('../server/index.ts'), s = await start({ ...process.env, ...lk?.env, HOST: '127.0.0.1' }).catch(async (e) => { console.error(`Không khởi động được: ${e.message}`); await lk?.kill(); process.exit(1); });
  console.log(`\nMở http://localhost:${s.port} trong hai cửa sổ để thấy nhau. Nhấn Ctrl+C để dừng.`);
  let off = false; for (const g of ['SIGINT', 'SIGTERM']) process.on(g, async () => { if (off) return; off = true; setTimeout(() => process.exit(0), 3000).unref(); await s.stop().catch(() => {}); await lk?.kill(); process.exit(0); });
}
