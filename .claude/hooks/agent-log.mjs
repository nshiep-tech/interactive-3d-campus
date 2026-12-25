#!/usr/bin/env node
// SubagentStart / SubagentStop: ghi AGENT_STATUS.json, EXECUTION_LOG.json và token đã dùng.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const { P, now, readJson, writeJson, withLock, appendLog } = await import(pathToFileURL(path.join(root, 'scripts/lib/store.mjs')).href);

function tokens(file) {
  if (!file || !fs.existsSync(file)) return null;
  const seen = new Map(); // một tin nhắn có thể nằm trên nhiều dòng, chỉ lấy dòng cuối
  for (const l of fs.readFileSync(file, 'utf8').split('\n')) { try { const m = JSON.parse(l).message; if (m?.usage) seen.set(m.id, m.usage); } catch { /* dòng dở dang */ } }
  if (!seen.size) return null;
  const s = { input: 0, cache_read: 0, output: 0 };
  for (const u of seen.values()) { s.input += (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0); s.cache_read += u.cache_read_input_tokens ?? 0; s.output += u.output_tokens ?? 0; }
  return s;
}

try {
  const i = JSON.parse(fs.readFileSync(0, 'utf8')), owners = readJson(P.ownership).agents;
  if (owners[i.agent_type]) withLock(() => {
    const st = readJson(P.agents), a = (st.agents[i.agent_type] ??= { running: [], runs: 0 });
    a.running = a.running.filter((r) => r.id !== i.agent_id);
    if (i.hook_event_name === 'SubagentStart') {
      a.running.push({ id: i.agent_id, session: i.session_id, started_at: now() }); a.last_started_at = now();
      appendLog({ type: 'agent_start', agent: i.agent_type, agent_id: i.agent_id });
    } else {
      const tk = tokens(i.agent_transcript_path); a.runs++; a.last_finished_at = now(); if (tk) a.last_tokens = tk;
      const said = String(i.last_assistant_message ?? ''), m = said.match(/STATUS:\s*\**\s*(\w+)/); a.last_result = m?.[1] ?? null;
      appendLog({ type: 'agent_stop', agent: i.agent_type, agent_id: i.agent_id, result: a.last_result, task_id: said.match(/T-\d{4}/)?.[0] ?? null, tokens: tk });
    }
    a.state = a.running.length ? 'RUNNING' : 'IDLE'; writeJson(P.agents, st);
  });
} catch (e) { process.stderr.write(`agent-log: ${e.message}`); process.exit(1); } // lỗi ghi nhật ký không được chặn công việc
