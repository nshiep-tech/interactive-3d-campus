#!/usr/bin/env node
// npm test: chạy mọi file *.test.ts, *.test.mjs trong shared, server, src và bộ kiểm thử điều phối.
import { spawnSync } from 'node:child_process';
import { walk } from './lib/validate.mjs';
const files = ['shared', 'server', 'src', 'scripts'].flatMap((d) => walk(d)).filter((f) => /\.test\.(ts|mjs)$/.test(f));
const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', ...files], { stdio: 'inherit' });
process.exit(r.status ?? 1);
