#!/usr/bin/env node
// SessionStart: đưa tình trạng ngắn vào ngữ cảnh, dọn trạng thái RUNNING còn sót từ phiên trước.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
try {
  const { P, readJson, writeJson, withLock } = await import(pathToFileURL(path.join(root, 'scripts/lib/store.mjs')).href);
  const i = JSON.parse(fs.readFileSync(0, 'utf8'));
  if (i.source === 'startup' && Object.values(readJson(P.agents).agents).some((a) => a.running.length)) withLock(() => {
    const st = readJson(P.agents); for (const a of Object.values(st.agents)) { a.running = []; a.state = 'IDLE'; } writeJson(P.agents, st);
  });
  const run = (c, a) => (spawnSync(c, a, { cwd: root, encoding: 'utf8' }).stdout ?? '').trim();
  const dirty = run('git', ['status', '--porcelain']).split('\n').filter(Boolean).length;
  console.log(`${run(process.execPath, ['scripts/campus.mjs', 'status', '--brief'])}\nGit: nhánh ${run('git', ['rev-parse', '--abbrev-ref', 'HEAD']) || '(chưa có)'}, ${dirty} file chưa commit`);
} catch (e) { console.log(`Không đọc được trạng thái dự án: ${e.message}. Chạy "node scripts/check.mjs".`); }
