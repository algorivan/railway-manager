import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
/** Real operator names that must never ship in game copy, identifiers or 3D assets. */
const OPERATOR_BRANDS = [
  /\bKAI\b/,
  /--kai-|\bkai[-_]/,
  /\bkai(?=[A-Z])|Kai(?=[A-Z])/,
  /Kereta Api Indonesia/i,
  /\bReska\b/,
  /\bRailink\b/i,
];

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

function findBrand(text: string): string | null {
  for (const re of OPERATOR_BRANDS) {
    const hit = re.exec(text);
    if (hit) return text.slice(Math.max(0, hit.index - 30), hit.index + 40);
  }
  return null;
}

describe('Brand neutrality', () => {
  it('keeps real operator names out of shipped source', () => {
    const files = [
      ...listFiles(resolve(ROOT, 'src')).filter(
        (f) => /\.(ts|tsx|css|json)$/.test(f) && !/\.test\.tsx?$/.test(f)
      ),
      resolve(ROOT, 'index.html'),
      resolve(ROOT, 'docs/ai/SEPUR_AI_HANDBOOK.md'),
    ];
    const hits = files
      .map((f) => ({ file: f.slice(ROOT.length + 1), hit: findBrand(readFileSync(f, 'utf-8')) }))
      .filter((r) => r.hit);
    expect(hits).toEqual([]);
  });

  it('keeps real operator names out of GLB node and material names', () => {
    const hits = listFiles(resolve(ROOT, 'public/models'))
      .filter((f) => f.endsWith('.glb'))
      .map((f) => {
        const buf = readFileSync(f);
        const json = buf.subarray(20, 20 + buf.readUInt32LE(12)).toString('utf-8');
        return { file: f.slice(ROOT.length + 1), hit: findBrand(json) };
      })
      .filter((r) => r.hit);
    expect(hits).toEqual([]);
  });
});
