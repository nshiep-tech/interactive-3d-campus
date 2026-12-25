// Đọc/ghi trạng thái dự án: ghi nguyên tử, có khóa, giờ Việt Nam.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.CAMPUS_ROOT
  ? path.resolve(process.env.CAMPUS_ROOT)
  : path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const P = {
  board: 'MASTER/TASK_BOARD.json',
  agents: 'MASTER/AGENT_STATUS.json',
  assets: 'MASTER/ASSET_REGISTRY.json',
  approvals: 'MASTER/APPROVAL_QUEUE.json',
  log: 'MASTER/EXECUTION_LOG.json',
  ownership: 'campus/ownership.json',
  map: 'campus/campus-map.json',
};
export const LOG_LIMIT = 500;

export const abs = (p, root = ROOT) => path.resolve(root, p);

// 2026-12-25T12:00:00+07:00
export function now(d = new Date()) {
  return new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 19) + '+07:00';
}

export function readJson(p, root = ROOT) {
  const f = abs(p, root);
  let text;
  try { text = fs.readFileSync(f, 'utf8'); } catch { throw new Error(`Không đọc được ${p}`); }
  try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch (e) { throw new Error(`${p} không phải JSON hợp lệ: ${e.message}`); }
}

export function writeJson(p, data) {
  const f = abs(p);
  fs.mkdirSync(path.dirname(f), { recursive: true }); // Git không giữ thư mục rỗng
  const tmp = `${f}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n');
  // Windows có thể tạm khóa file đích (trình diệt virus, trình soạn thảo).
  for (let i = 0; ; i++) {
    try { fs.renameSync(tmp, f); return; } catch (e) {
      if (i >= 20) { fs.rmSync(tmp, { force: true }); throw e; }
      sleep(25);
    }
  }
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// mkdir là thao tác nguyên tử trên cả Windows và Linux nên dùng làm khóa.
export function withLock(fn) {
  const dir = abs('MASTER/.lock');
  const t0 = Date.now();
  for (;;) {
    try { fs.mkdirSync(dir); break; } catch (e) {
      if (!['EEXIST', 'EPERM', 'EACCES'].includes(e.code)) throw e;
      let age = 0;
      try { age = Date.now() - fs.statSync(dir).mtimeMs; } catch { continue; }
      if (age > 30000) { fs.rmSync(dir, { recursive: true, force: true }); continue; }
      if (Date.now() - t0 > 10000) throw new Error('Không lấy được khóa MASTER/.lock sau 10 giây');
      sleep(25);
    }
  }
  try { return fn(); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// Gọi khi ĐANG giữ khóa. Khi quá LOG_LIMIT sự kiện, phần cũ được chuyển sang file lưu trữ.
export function appendLog(event) {
  const log = readJson(P.log);
  log.events.push({ at: now(), ...event });
  if (log.events.length > LOG_LIMIT) {
    const old = log.events.splice(0, log.events.length - LOG_LIMIT / 2);
    fs.appendFileSync(abs('MASTER/EXECUTION_LOG.archive.jsonl'), old.map((e) => JSON.stringify(e)).join('\n') + '\n');
  }
  writeJson(P.log, log);
}

export const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');

export const toPosix = (p) => p.split(path.sep).join('/').replace(/\\/g, '/');

// Glob tối giản: ** qua nhiều cấp, * trong một cấp.
export function globMatch(glob, p) {
  const re = glob.split(/(\*\*\/?|\*)/).map((s) =>
    s === '**/' ? '(?:.*/)?' : s === '**' ? '.*' : s === '*' ? '[^/]*' : s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('');
  return new RegExp(`^${re}$`).test(p);
}

// Hai khai báo đầu ra (có thể là glob) có khả năng chạm cùng một file không?
export function globsOverlap(a, b) {
  if (a === b || globMatch(a, b) || globMatch(b, a)) return true;
  if (!a.includes('*') && !b.includes('*')) return false;
  const fixed = (g) => g.split('*')[0];
  const [x, y] = [fixed(a), fixed(b)];
  return x.startsWith(y) || y.startsWith(x);
}
