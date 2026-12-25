/** Tìm Chromium có sẵn cho kiểm thử: biến CHROMIUM, rồi bản cài trong /opt/pw-browsers, cuối cùng là bản của Playwright. */
import fs from 'node:fs';
import path from 'node:path';
export function chromiumPath() {
  if (process.env.CHROMIUM) return process.env.CHROMIUM; const base = '/opt/pw-browsers'; if (!fs.existsSync(base)) return undefined;
  for (const d of fs.readdirSync(base).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) for (const s of ['chrome-linux64/chrome', 'chrome-linux/chrome']) { const f = path.join(base, d, s); if (fs.existsSync(f)) return f; }
  return undefined;
}
