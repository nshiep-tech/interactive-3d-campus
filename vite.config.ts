import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

// Dữ liệu campus nằm ngoài src: /data/world.json, /data/map.json, /data/registry.json, /data/assets/...
const FIXED: Record<string, string> = { 'world.json': 'campus/world.json', 'map.json': 'campus/campus-map.json', 'registry.json': 'MASTER/ASSET_REGISTRY.json' };
const TYPES: Record<string, string> = { '.json': 'application/json', '.glb': 'model/gltf-binary', '.txt': 'text/plain; charset=utf-8' };

function campusData(): Plugin {
  const root = import.meta.dirname;
  const resolve = (p: string): string | null => {
    if (Object.hasOwn(FIXED, p)) return path.join(root, FIXED[p]!);
    const f = path.normalize(path.join(root, p));
    return f.startsWith(path.join(root, 'assets') + path.sep) && TYPES[path.extname(f)] ? f : null;
  };
  return {
    name: 'campus-data',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        let p = ''; try { p = decodeURIComponent((req.url ?? '').split('?')[0]!); } catch { res.statusCode = 400; res.end(); return; }
        const i = p.indexOf('/data/');
        const f = i >= 0 ? resolve(p.slice(i + 6)) : null;
        if (!f || !fs.existsSync(f)) return next();
        res.setHeader('content-type', TYPES[path.extname(f)]!); res.setHeader('cache-control', 'no-cache'); fs.createReadStream(f).pipe(res);
      });
    },
    generateBundle() {
      const emit = (name: string, f: string) => this.emitFile({ type: 'asset', fileName: `data/${name}`, source: fs.readFileSync(f) });
      for (const [k, f] of Object.entries(FIXED)) emit(k, path.join(root, f));
      for (const e of fs.readdirSync(path.join(root, 'assets'), { recursive: true, withFileTypes: true })) {
        if (e.isFile() && TYPES[path.extname(e.name)]) { const f = path.join(e.parentPath, e.name); emit(path.relative(root, f).split(path.sep).join('/'), f); }
      }
    },
  };
}

export default defineConfig({
  base: './', // chạy được dưới đường dẫn con của GitHub Pages
  plugins: [campusData()],
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, rolldownOptions: { input: { main: path.join(import.meta.dirname, 'index.html'), nhanVat: path.join(import.meta.dirname, 'nhan-vat/index.html') } } },
  server: { host: '127.0.0.1', port: 5173, strictPort: true },
});
