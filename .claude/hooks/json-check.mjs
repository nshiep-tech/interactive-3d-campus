#!/usr/bin/env node
// PostToolUse (Edit, Write): báo ngay khi file JSON vừa ghi bị sai cú pháp.
import fs from 'node:fs';
import path from 'node:path';

try {
  const i = JSON.parse(fs.readFileSync(0, 'utf8')), f = i.tool_input?.file_path;
  if (f?.endsWith('.json') && !/tsconfig/.test(f)) {
    const p = path.resolve(i.cwd ?? '.', f);
    try { JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '')); } catch (e) { process.stderr.write(`${f} không phải JSON hợp lệ: ${e.message}. Hãy sửa ngay.`); process.exit(2); }
  }
} catch { /* đầu vào lạ thì bỏ qua */ }
