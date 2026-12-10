import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const srcPath = resolve(__dirname, '../../docs/ai/SEPUR_AI_HANDBOOK.md');
const dstPath = resolve(__dirname, '../src/handbook.ts');

const raw = readFileSync(srcPath, 'utf-8').trim();
const out = `// Auto-generated from docs/ai/SEPUR_AI_HANDBOOK.md — do not edit manually.\nexport const SEPUR_AI_HANDBOOK = ${JSON.stringify(raw)};\n`;
writeFileSync(dstPath, out, 'utf-8');
console.log(`[sync-handbook] Synced ${raw.length} chars to cloudflare-worker/src/handbook.ts`);
