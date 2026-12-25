#!/usr/bin/env node
/** Chạy trang thử voice trên máy này: node src/voice/spike/run.mjs. Cần LiveKit server (biến LIVEKIT_BIN hoặc .local/lk/livekit-server). Khóa devkey/secret là khóa công khai của chế độ --dev, chỉ dùng ở localhost. */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { AccessToken, TrackSource } from 'livekit-server-sdk';
import { createServer } from 'vite';

export const ROOT = path.resolve(import.meta.dirname, '../../..');
export async function startSpike({ port = 5180, livekit = true } = {}) {
  let lk = null; const boot = async () => { lk = spawn(process.env.LIVEKIT_BIN ?? path.join(ROOT, '.local/lk/livekit-server'), ['--dev', '--bind', '127.0.0.1', '--node-ip', '127.0.0.1'], { stdio: 'ignore' }); lk.on('error', (e) => console.error('Không chạy được LiveKit:', e.message)); for (let i = 0; i < 50; i++) { try { await fetch('http://127.0.0.1:7880'); return; } catch { await new Promise((r) => setTimeout(r, 100)); } } };
  if (livekit) await boot();
  const vite = await createServer({ root: ROOT, logLevel: 'silent', server: { port, strictPort: true, hmr: false }, plugins: [{ name: 'spike-token', configureServer(s) { s.middlewares.use('/spike-token', async (req, res) => { const who = new URL(req.url, 'http://x').searchParams.get('who'); if (!['A', 'B', 'C'].includes(who)) { res.statusCode = 400; return res.end(); } const t = new AccessToken('devkey', 'secret', { identity: who, ttl: 600 }); t.addGrant({ room: 'spike', roomJoin: true, canSubscribe: true, canPublish: true, canPublishSources: [TrackSource.MICROPHONE] }); res.setHeader('content-type', 'application/json'); res.end(JSON.stringify({ url: 'ws://127.0.0.1:7880', token: await t.toJwt() })); }); } }] });
  await vite.listen();
  const kill = () => new Promise((r) => { if (!lk || lk.exitCode !== null || lk.signalCode) return r(); lk.once('exit', r); lk.kill('SIGKILL'); });
  return { url: `http://127.0.0.1:${port}/src/voice/spike/index.html`, killLiveKit: kill, bootLiveKit: boot, stop: async () => { await kill(); await vite.close(); } };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) { const s = await startSpike(); console.log(`Mở hai cửa sổ: ${s.url}?who=A và ${s.url}?who=B`); for (const g of ['SIGINT', 'SIGTERM']) process.on(g, () => s.stop().then(() => process.exit(0))); }
