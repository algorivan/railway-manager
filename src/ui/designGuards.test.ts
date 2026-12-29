import { readdirSync, readFileSync, statSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Rules of design.md that are easy to break by accident and easy to check on the source */
const ROOT = process.cwd();

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = resolve(dir, name);
    return statSync(path).isDirectory() ? listFiles(path) : [path];
  });
}

const sources = listFiles(resolve(ROOT, 'src'))
  .filter((path) => /\.(tsx?|css)$/.test(path) && !/\.test\.tsx?$/.test(path))
  .map((path) => ({
    file: relative(ROOT, path),
    // Comments are not shown to the player
    code: readFileSync(path, 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, ''),
  }));

describe('design.md guards', () => {
  it('uses no backdrop blur anywhere', () => {
    expect(sources.filter(({ code }) => /backdrop-?filter/i.test(code)).map(({ file }) => file)).toEqual([]);
  });

  it('uses lucide icons instead of decorative emoji', () => {
    // Chat messages of the netizen and dialogue characters may contain emoji, as real ones do
    const isInterface = (file: string) => /^src\/(ui|three3d|game|store)\//.test(file);
    const emoji = /[⚠🚨⚡🔒🔧🏭⛽★☆✓✔✗✕]/u;
    expect(sources.filter(({ file, code }) => isInterface(file) && emoji.test(code)).map(({ file }) => file)).toEqual([]);
  });

  it('imports every shared CSS module exactly once', () => {
    const index = readFileSync(resolve(ROOT, 'src/styles/index.css'), 'utf-8');
    const imported = [...index.matchAll(/@import '\.\/([\w-]+\.css)'/g)].map((match) => match[1]);
    // commuter.css is loaded together with its own page
    const modules = readdirSync(resolve(ROOT, 'src/styles')).filter((name) => name !== 'index.css' && name !== 'commuter.css');
    expect([...imported].sort()).toEqual(modules.sort());
  });

  it('uses only utility classes that exist', () => {
    const css = readFileSync(resolve(ROOT, 'src/styles/utilities.css'), 'utf-8');
    const known = new Set([...css.matchAll(/^\.(u-[\w-]+) \{/gm)].map((match) => match[1]));
    const used = sources
      .filter(({ file }) => file.endsWith('.tsx'))
      .flatMap(({ file, code }) => [...code.matchAll(/(?<=["'`\s])u-[a-z][\w-]*/g)].map((match) => ({ file, name: match[0] })));
    expect(used.length).toBeGreaterThan(0);
    expect(used.filter(({ name }) => !known.has(name))).toEqual([]);
  });
});
