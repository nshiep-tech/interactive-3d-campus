/** Chụp bộ ảnh nghiệm thu nhân vật: node tools/nhan-vat/run.mjs <thư mục ra> [id]. Đặt CHROMIUM nếu muốn dùng trình duyệt có sẵn. */
import fs from 'node:fs'; import path from 'node:path'; import { createServer } from 'vite'; import { chromium } from 'playwright';
const root = path.resolve(import.meta.dirname, '../..'), out = path.resolve(process.argv[2] ?? 'tests/results/nhan-vat'), id = process.argv[3] ?? 'nu-2'; fs.mkdirSync(out, { recursive: true });
const full = { y: 0.82, span: 1.85 }, head = { y: 1.42, span: 0.56 };
const views = [['Truoc', 0], ['3/4 trai', 45], ['3/4 phai', -45], ['Nghieng trai', 90], ['Nghieng phai', -90], ['Sau', 180]];
const sheets = {
  'goc-dau': [views.map(([label, yaw]) => ({ label, yaw, ...head })), 3, 500, 500],
  'toan-than': [[0, 45, 90, 180].map((yaw) => ({ yaw, ...full })), 4, 400, 800],
  'bieu-cam': [['binhThuong', 'vui', 'ngacNhien', 'buon', 'ngaiNgung', 'phaCach'].map((face) => ({ face, label: face, yaw: 0, y: 1.43, span: 0.4 })), 3, 400, 400],
  'chuyen-dong': [[['Idle', 1], ['Walk', 0.3], ['Run', 0.25], ['TurnL', 0.2], ['TurnR', 0.2], ['Look', 1.5], ['Bow', 1.2], ['Wave', 2], ['Talk', 2.5], ['Listen', 2], ['SitDown', 1.6], ['SitDown', 2.4], ['SitDown', 3.2], ['StandUp', 0.8], ['StandUp', 1.6], ['Nod', 0.6], ['Laugh', 2], ['Think', 3]].map(([clip, at]) => ({ clip, at, label: clip, yaw: 35, ...full })), 6, 300, 560],
  'ngoi': [[{ move: 3, clip: 'Sit', at: 3, yaw: 0, ...full }, { move: 3, clip: 'Sit', at: 3, yaw: 50, ...full }, { move: 3, clip: 'Sit', at: 3, yaw: 90, ...full }, { move: 3, clip: 'Sit', at: 3, yaw: 180, ...full }], 4, 400, 700],
  'lod': [[0, 1, 2].map((lod) => ({ lod, label: `LOD${lod}`, yaw: 25, ...full })), 3, 400, 800],
};
if (id === 'nu-3') {
  sheets['bieu-cam'][0].splice(5); sheets['bieu-cam'][1] = 5; sheets['bieu-cam'][0].forEach((s) => { s.y = 1.40; });
  sheets['can-canh'] = [[{ label: 'Kinh va mat', yaw: 0, y: 1.43, span: 0.2 }, { label: 'Kinh 3/4', yaw: 40, y: 1.43, span: 0.24 }, { label: 'Bim toc va no', yaw: 20, x: 0.07, y: 1.14, span: 0.42 }, { label: 'Cardigan, so mi, ca vat', yaw: 0, y: 1.12, span: 0.46 }], 4, 480, 480];
  sheets['sach'] = [[['ReadStand', 2, 0], ['ReadStand', 5, 40], ['Read', 3, 0], ['Read', 3, 50], ['HoldBook', 1, 0], ['HoldBook', 1, 40], ['HoldBookSide', 1, 30], ['Write', 2.4, 0], ['Write', 2.4, -40], ['AdjustGlasses', 1.4, 0], ['AdjustGlasses', 1.4, -40], ['LookAround', 1.4, 0]].map(([clip, at, yaw]) => ({ clip, at, yaw, label: clip, move: clip === 'Read' ? 3 : 0, ...full })), 6, 330, 620];
}
const server = await createServer({ root, logLevel: 'error', server: { port: 5199, strictPort: true } }); await server.listen();
const browser = await chromium.launch({ ...(process.env.CHROMIUM && { executablePath: process.env.CHROMIUM }), args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => m.type() === 'error' && !m.location().url.endsWith('favicon.ico') && errors.push(m.text()));
await page.goto(`http://127.0.0.1:5199/tools/nhan-vat/index.html?id=${id}`); await page.waitForFunction('window.shoot', null, { timeout: 120000 });
for (const [name, args] of Object.entries(sheets)) { const only = process.env.ONLY; if (only && !only.split(',').includes(name)) continue; const data = await page.evaluate((a) => window.shoot(...a), args); fs.writeFileSync(path.join(out, `${name}.png`), Buffer.from(data.split(',')[1], 'base64')); console.log('đã chụp', name); }
await browser.close(); await server.close(); if (errors.length) { console.log('LỖI', errors); process.exit(1); }
