/** Phục vụ bản build trong dist, để một máy chạy được cả trang web lẫn server ở cùng một địa chỉ. Chỉ đọc file nằm trong dist. */
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
export function createStatic(root: string) {
  const base = path.resolve(root) + path.sep;
  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next(); let p: string; try { p = decodeURIComponent((req.url ?? '/').split('?')[0]!); } catch { return next(); }
    const f = path.resolve(base, `.${path.posix.normalize(p.endsWith('/') ? `${p}index.html` : p)}`), type = TYPES[path.extname(f)]; if (!type || !f.startsWith(base) || p.includes('\0')) return next();
    fs.stat(f, (e, s) => { if (e || !s.isFile()) return next(); res.setHeader('content-type', type); res.setHeader('content-length', s.size); res.setHeader('x-content-type-options', 'nosniff'); res.setHeader('cache-control', p.includes('/assets/index-') ? 'public, max-age=31536000, immutable' : 'no-cache'); if (req.method === 'HEAD') { res.end(); return; } pipeline(fs.createReadStream(f), res, () => {}); /* đóng file cả khi người dùng hủy tải */ });
  };
}
