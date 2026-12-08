import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const project = join(root, 'godot/gambir');
const models = join(root, 'public/models');
const target = join(project, 'models');
const godot = process.env.SEPUR_GODOT_BINARY || 'godot';
const pack = process.argv[2] && resolve(process.argv[2]);

function run(executable, args) {
  const result = spawnSync(executable, args, { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${executable} exited with status ${result.status}`);
}

mkdirSync(target, { recursive: true });
const rollingStock = readdirSync(join(models, 'rolling_stock')).filter((name) => name.endsWith('.glb'));
const sources = [
  join(models, 'gambir_station.glb'),
  ...rollingStock.map((name) => join(models, 'rolling_stock', name)),
];
for (const source of sources) {
  const name = basename(source);
  // Omitting the compression flag decodes the web variant while retaining runtime node names.
  run(process.execPath, [
    join(root, 'node_modules/gltfpack/cli.js'),
    '-i', source, '-o', join(target, name), '-kn', '-km', '-ke', '-noq',
  ]);
}

run(godot, ['--headless', '--path', project, '--import']);
const testSnapshot = JSON.stringify({
  version: 1,
  trains: [{ track: 2, z: 16, direction: 1, units: [{ model: 'CC206', length: 15.8 }] }],
});
run(godot, ['--headless', '--path', project, '--script', 'res://verify.gd', '--', testSnapshot]);
if (pack) {
  mkdirSync(dirname(pack), { recursive: true });
  rmSync(pack, { force: true });
  run(godot, ['--headless', '--path', project, '--export-pack', 'Gambir Pack', pack]);
}
