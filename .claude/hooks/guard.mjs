#!/usr/bin/env node
// PreToolUse: rào chắn quyền. Trả "deny", "ask" hoặc không nói gì (để Claude Code xử lý như thường).
// Đây là lớp chống nhầm lẫn, không phải hộp cát bảo mật: script tự viết vẫn có thể ghi file.
// Lớp thứ hai là lệnh submit, nơi phát hiện file đổi ngoài phạm vi.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const root = path.resolve(process.env.CLAUDE_PROJECT_DIR ?? process.cwd());
const lib = await import(pathToFileURL(path.join(root, 'scripts/lib/store.mjs')).href);
const { globMatch, readJson, P, toPosix } = lib;

const STATE = /^MASTER\/(TASK_BOARD|AGENT_STATUS|ASSET_REGISTRY|APPROVAL_QUEUE|EXECUTION_LOG)\.json$|^MASTER\/evidence\//;
const PROTECTED = /^(DOCS\/|campus\/(campus-map|ownership)\.json$|\.claude\/|CLAUDE\.md$|scripts\/)/;

export function relative(file, cwd) {
  const f = path.resolve(cwd ?? root, file);
  let r = toPosix(path.relative(root, f));
  const wt = r.match(/^\.claude\/worktrees\/[^/]+\/(.*)$/); if (wt) r = wt[1];
  return r;
}
const outside = (r) => r.startsWith('../') || r === '..' || path.isAbsolute(r) || /^[A-Za-z]:/.test(r);

function branch(cwd) {
  const r = spawnSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: cwd && fs.existsSync(cwd) ? cwd : root, encoding: 'utf8' });
  return (r.stdout ?? '').trim();
}

// Task của chính e02-qa do m00-architect nghiệm thu, để không ai tự chấm bài mình.
const reviewer = (t) => (t.assigned_agent === 'e02-qa' ? 'm00-architect' : 'e02-qa');

export function decide(i, { board, owners, stop, getBranch = branch }) {
  const sub = Boolean(i.agent_id), who = i.agent_type, t = i.tool_input ?? {}, deny = (m) => ['deny', m], ask = (m) => ['ask', m];

  if (i.tool_name === 'Agent' || i.tool_name === 'Task') {
    const a = t.subagent_type; if (!owners[a]) return null;
    if (stop) return deny('Hệ thống đang dừng (MASTER/STOP). Chỉ chạy "node scripts/campus.mjs resume" khi người dùng đồng ý.');
    const ok = board.tasks.some((x) => String(t.prompt ?? '').includes(x.task_id) && ((x.status === 'IN_PROGRESS' && x.assigned_agent === a) || (x.status === 'REVIEW' && reviewer(x) === a)));
    return ok ? null : deny(`Chưa có task đang chạy hoặc chờ nghiệm thu nào cho ${a} được nêu trong prompt. Hãy "campus.mjs add" rồi "start", và đưa nội dung "campus.mjs brief T-xxxx" vào prompt.`);
  }

  if (['Edit', 'Write', 'NotebookEdit'].includes(i.tool_name)) {
    const r = relative(t.file_path ?? t.notebook_path ?? '', i.cwd);
    if (outside(r)) return sub ? deny(`Agent con không được ghi ngoài repository: ${r}`) : ask(`Ghi file ngoài repository: ${r}`);
    if (STATE.test(r)) return deny(`${r} chỉ được đổi qua node scripts/campus.mjs, để luật và nhật ký được giữ đúng.`);
    if (sub && owners[who]) {
      if (board.tasks.some((x) => x.status === 'REVIEW' && reviewer(x) === who && r.startsWith(`MASTER/reviews/${x.task_id}.`))) return null;
      const ok = board.tasks.some((x) => x.assigned_agent === who && x.status === 'IN_PROGRESS' && x.output_files.some((g) => globMatch(g, r)));
      return ok ? null : deny(`${who} không có task đang chạy cho phép ghi ${r}. Nếu thực sự cần, hãy dừng và báo MASTER.`);
    }
    if (PROTECTED.test(r) && fs.existsSync(path.join(root, r))) return ask(`Sửa file kiến trúc hoặc cấu hình đã có: ${r}`);
    return null;
  }

  if (['Bash', 'PowerShell'].includes(i.tool_name)) {
    const raw = String(t.command ?? ''), c = raw.replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, '""');
    const at = (re) => new RegExp(`(?:^|[;&|\\n(])\\s*(?:sudo\\s+)?(?:${re})`, 'i').test(c), git = (re) => at(`git\\s+(?:-[Cc]\\s+\\S+\\s+)*(?:${re})`);
    const stop2 = sub ? (m) => deny(`${m}. Việc này thuộc MASTER, hãy báo lại.`) : ask;
    if (git('push\\b.*(--force|-f\\b|--mirror|--delete)')) return deny('Không cho phép đẩy đè hoặc xóa nhánh trên máy chủ.');
    if (git('push\\b') || at('gh\\s+(release|repo|pr\\s+merge|workflow)') || at('npm\\s+publish')) return stop2('Đưa ra ngoài repository hoặc publish');
    if (git('reset\\b.*--(hard|merge|keep)|clean\\b|checkout\\b.*\\s(--|\\.)(\\s|$)|restore\\b(?!.*--staged)|stash\\s+(drop|clear)|branch\\b.*\\s-D|worktree\\s+remove\\b.*(--force|-f\\b)|update-ref|filter-')) return stop2('Lệnh git này có thể làm mất thay đổi chưa lưu');
    if (at('rm\\s|rmdir\\s|del\\s|rd\\s|Remove-Item|unlink\\s|find\\b.*-delete')) return stop2('Xóa file');
    if (at('(npm|pnpm|yarn)\\s+(i|install|ci|add|update|uninstall)\\b|npx\\s|(pip3?|winget|choco|apt(-get)?|brew)\\s+install')) return stop2('Cài phần mềm hoặc gói mới');
    if (git('(checkout|switch)\\s+(-\\S+\\s+)*main\\b')) return stop2('Chuyển sang nhánh main');
    if (git('(merge|commit|rebase|cherry-pick|revert|pull)\\b')) {
      if (sub && !/\.claude[\\/]worktrees[\\/]/.test(i.cwd ?? '')) return deny('Agent con chỉ được commit trong worktree của mình.');
      if (!sub && getBranch(i.cwd) === 'main') return ask('Thay đổi nhánh main (phiên bản ổn định)');
    }
    if (/campus\.mjs["']?\s+(add|amend|drop|start|submit|review|block|integrate|ask|resolve|stop|resume)\b/.test(raw)) {
      if (sub) return deny('Chỉ MASTER được đổi Task Board. Hãy trả kết quả cho MASTER.');
      if (/campus\.mjs["']?\s+(resolve|resume)\b/.test(raw)) return ask('Ghi nhận quyết định của người dùng');
    }
    if (/>>?\s*["']?(\.\/)?MASTER\/(TASK_BOARD|AGENT_STATUS|ASSET_REGISTRY|APPROVAL_QUEUE|EXECUTION_LOG)\.json/.test(raw)) return deny('Không ghi thẳng vào file trạng thái, hãy dùng campus.mjs.');
    if (at('(ba|z)?sh\\s+-c|eval\\s|powershell(\\.exe)?\\s+-(c|e)|cmd(\\.exe)?\\s+/c')) return stop2('Lệnh lồng trong shell khác, cần xem trước');
  }
  return null;
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  let out;
  try {
    const input = JSON.parse(fs.readFileSync(0, 'utf8'));
    out = decide(input, { board: readJson(P.board), owners: readJson(P.ownership).agents, stop: fs.existsSync(path.join(root, 'MASTER/STOP')) });
  } catch (e) { out = ['ask', `Hook guard gặp lỗi nên cần người dùng xem: ${e.message}`]; }
  if (out) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: out[0], permissionDecisionReason: out[1] } }));
}
