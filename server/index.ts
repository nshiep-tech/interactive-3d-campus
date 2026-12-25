/** S01: ghép HTTP, phòng campus và voice thành một tiến trình. Chạy: node server/index.ts */
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import type { ServerDeps } from '../shared/app-contract.ts';
import { readConfig } from './app/config.ts';
import { createHttpApp } from './app/index.ts';
import { createStatic } from './app/static.ts';
import { verify } from './app/token.ts';
import { createCampus } from './rooms/index.ts';
import { createVoiceServer } from './voice/index.ts';
import { loadWorld } from './rooms/world-data.ts';

export async function start(env: Record<string, string | undefined>, quiet = false) {
  const cfg = readConfig(env), stamp = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 19).replace('T', ' '); // giờ Việt Nam
  const deps: ServerDeps = { env, log: (e, d) => { if (!quiet) console.log(`${stamp()} ${e}${d ? ` ${JSON.stringify(d)}` : ''}`); }, verify: (t) => verify(t, cfg.secret) };
  const voice = createVoiceServer(deps), campus = createCampus(deps, voice, { world: loadWorld(), spawn: cfg.spawn });
  const web = http.createServer(), mount = createHttpApp(cfg)(deps, campus.query, voice);
  const game = new Server({ greet: false, gracefullyShutdown: false, transport: new WebSocketTransport({ server: web, maxPayload: 8192, pingInterval: 3000, pingMaxRetries: 3, verifyClient: ({ origin }: { origin?: string }) => !origin || cfg.origins.includes(origin) }), express: (app) => { app.disable('x-powered-by'); mount(app); app.use(createStatic(path.resolve(import.meta.dirname, '../dist'))); } });
  game.define('campus', campus.roomClass as never);
  await new Promise<void>((ok, no) => { const probe = net.createServer(); probe.once('error', (e: NodeJS.ErrnoException) => no(new Error(e.code === 'EADDRINUSE' ? `cổng ${cfg.port} đang có chương trình khác dùng. Tắt chương trình đó hoặc đặt PORT khác` : e.message))); probe.listen(cfg.port, cfg.host, () => probe.close(() => ok())); });
  await game.listen(cfg.port, cfg.host); await campus.openRoom(); const unguard = voice.guard(campus.query);
  const port = (web.address() as { port: number }).port; deps.log('ready', { host: cfg.host, port, voice: voice.status() });
  return { port, query: campus.query, stop: () => { unguard(); return game.gracefullyShutdown(false); } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const s = await start(process.env).catch((e: Error) => { console.error(`Không khởi động được: ${e.message}`); process.exit(1); });
  let stopping = false; for (const sig of ['SIGTERM', 'SIGINT'] as const) process.on(sig, () => { if (stopping) return; stopping = true; void s.stop().finally(() => process.exit(0)); setTimeout(() => process.exit(0), 3000).unref(); });
}
