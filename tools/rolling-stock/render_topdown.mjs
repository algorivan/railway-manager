#!/usr/bin/env node
/**
 * Renders the top-down 2D map sprites (public/assets/trains/<name>-top.webp) straight from the
 * exported LOD0 GLB models, so the map silhouettes always match the 3D rolling stock.
 *
 *   node tools/rolling-stock/render_topdown.mjs            # every unit in UNITS
 *   node tools/rolling-stock/render_topdown.mjs CC203      # selected units only
 *
 * Needs Playwright with Chromium (`npm i -g playwright && npx playwright install chromium`); it is
 * a tool-only requirement, so it is deliberately not a dependency of the game.
 * The front of each unit (+Z in the GLB) faces right (+X) in the sprite.
 */
import { createReadStream, existsSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const { chromium } = createRequire(import.meta.url)('playwright');

const SPRITE_WIDTH = 512;
const UNITS = [
  ...['T8500', '203', '205', 'TM6000', 'TM7000', 'I9000', 'EA203', 'CLI', 'CLI225'].flatMap(
    (series) => [
      { spec: `KRL_${series}_TC`, file: `krl-${series.toLowerCase()}-tc-top.webp` },
      { spec: `KRL_${series}_M`, file: `krl-${series.toLowerCase()}-m-top.webp` },
    ]
  ),
  { spec: 'CC203', file: 'loco-cc203-top.webp' },
  { spec: 'BB303', file: 'loco-bb303-top.webp' },
  { spec: 'BB304', file: 'loco-bb304-top.webp' },
  { spec: 'K1_LUXURY', file: 'coach-luxury-top.webp' },
  { spec: 'M1_DINING', file: 'coach-dining-top.webp' },
  { spec: 'P_POWER', file: 'coach-power-top.webp' },
];

const PAGE = `<!doctype html><script type="importmap">{"imports":{
  "three":"/node_modules/three/build/three.module.js",
  "three/addons/":"/node_modules/three/examples/jsm/"}}</script>
<script type="module">
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const SUPERSAMPLE = 3;
const renderer = new THREE.WebGLRenderer({ alpha: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

window.renderTopDown = async (url, width) => {
  const { scene: model } = await new GLTFLoader().loadAsync(url);
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  const scene = new THREE.Scene();
  scene.environment = environment;
  scene.environmentIntensity = 0.62;
  scene.add(model);

  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Light from the upper left, matching the relief of the older hand-drawn sprites
  const sun = new THREE.DirectionalLight('#fff7ea', 1.5);
  sun.position.set(center.x + 7, box.max.y + 9, center.z - 4);
  sun.target.position.copy(center);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 0.5, far: 40 });
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  // Looking straight down with +X up puts the unit's front (+Z) on the right
  const camera = new THREE.OrthographicCamera(
    -size.z / 2, size.z / 2, size.x / 2, -size.x / 2, 0.1, size.y + 10);
  camera.position.set(center.x, box.max.y + 5, center.z);
  camera.up.set(1, 0, 0);
  camera.lookAt(center);

  const height = Math.round((width * size.x) / size.z);
  renderer.setSize(width * SUPERSAMPLE, height * SUPERSAMPLE);
  renderer.render(scene, camera);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(renderer.domElement, 0, 0, width, height);
  return canvas.toDataURL('image/webp', 0.88);
};
window.ready = true;
</script>`;

const MIME = { '.js': 'text/javascript', '.glb': 'model/gltf-binary' };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  if (path === '/') {
    res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
    return;
  }
  const file = join(ROOT, normalize(path));
  if (!file.startsWith(ROOT) || !existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
  createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(0, '127.0.0.1', done));

const wanted = new Set(process.argv.slice(2));
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction('window.ready');
  for (const { spec, file } of UNITS) {
    if (wanted.size > 0 && !wanted.has(spec)) continue;
    const dataUrl = await page.evaluate(
      ([url, width]) => window.renderTopDown(url, width),
      [`/public/models/rolling_stock/${spec}.glb`, SPRITE_WIDTH]
    );
    const bytes = Buffer.from(dataUrl.split(',')[1], 'base64');
    writeFileSync(join(ROOT, 'public/assets/trains', file), bytes);
    console.log(`${spec.padEnd(16)} ${file} ${(bytes.length / 1024).toFixed(1)} KB`);
  }
} finally {
  await browser.close();
  server.close();
}
