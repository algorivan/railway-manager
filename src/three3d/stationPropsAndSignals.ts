import * as THREE from 'three';
import { labelFont, signFont } from './canvasFonts';
import { AssetRegistry3D } from './assetRegistry';
import type { TrackLayoutSlot } from './types';

export interface SignalVisualGroup {
  greenMat: THREE.MeshBasicMaterial;
  amberMat: THREE.MeshBasicMaterial;
  redMat: THREE.MeshBasicMaterial;
  greenHalos: THREE.Sprite[];
  amberHalos: THREE.Sprite[];
  redHalos: THREE.Sprite[];
}

function createSignalHaloTexture(registry: AssetRegistry3D, key: string, colorHex: string): THREE.CanvasTexture | null {
  return registry.getSignTexture(`sig:halo:${key}`, 64, 64, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const g = ctx.createRadialGradient(cx, cy, 2, cx, cy, cx);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.28, colorHex);
    g.addColorStop(0.62, `${colorHex}55`);
    g.addColorStop(1, `${colorHex}00`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

function createStationClockTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('prop:rail-clock', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#0f2540';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#005a9c';
    ctx.lineWidth = 6;
    ctx.stroke();
    // Hour ticks
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(w / 2 + Math.cos(a) * 40, h / 2 + Math.sin(a) * 40);
      ctx.lineTo(w / 2 + Math.cos(a) * 48, h / 2 + Math.sin(a) * 48);
      ctx.stroke();
    }
    // Clock hands
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 + 22, h / 2 - 20);
    ctx.stroke();
    ctx.strokeStyle = '#ec7d00';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w / 2, h / 2);
    ctx.lineTo(w / 2 - 14, h / 2 - 30);
    ctx.stroke();
  });
}

function createKioskScreenTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('prop:kiosk-screen', 128, 160, (ctx, w, h) => {
    ctx.fillStyle = '#005a9c';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, 0, w, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(12);
    ctx.textAlign = 'center';
    ctx.fillText('CHECK-IN KA', w / 2, 16);
    ctx.fillStyle = '#e0f2fe';
    ctx.fillRect(14, 38, w - 28, 52);
    ctx.fillStyle = '#0284c7';
    ctx.fillRect(22, 104, w - 44, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = labelFont(11);
    ctx.fillText('CETAK TIKET', w / 2, 120);
  });
}

/**
 * Populates station platforms with lively, realistic station accessories using
 * InstancedMesh batching (~10 draw calls total for 120+ props!):
 * - Check-in boarding pass kiosks, 3-color sorted waste bins, luggage trolleys & suitcases,
 *   potted ornamental palms, vending machines, PPKA dispatch booth, and hanging station clocks.
 */
export function addLivelyPlatformProps(
  root: THREE.Group,
  registry: AssetRegistry3D,
  platforms: Array<{ x: number; width: number }>,
  options: {
    elevationY: number;
    platformHeight: number;
    platformLengthM: number;
    canopyHeight: number;
    densityScale: number; // 0.55 on Android low, 1.0 on Desktop High/Ultra
    /** Puts the clocks on posts where no canopy carries them */
    standingClocks?: boolean;
    /** Z ranges that belong to stairs or escalators */
    keepClearZ?: ReadonlyArray<readonly [number, number]>;
  }
): void {
  const { elevationY, platformHeight, platformLengthM, canopyHeight, densityScale, keepClearZ = [] } = options;
  const isClear = (from: number, to: number) => keepClearZ.every(([a, b]) => to <= a || from >= b);
  const floorY = elevationY + platformHeight;
  const maxZ = Math.min(72, platformLengthM * 0.36);
  const stepZ = densityScale < 0.7 ? 24 : 16;

  const kioskCoords: Array<[number, number]> = [];
  const binCoords: Array<[number, number]> = [];
  const planterCoords: Array<[number, number]> = [];
  const luggageCoords: Array<[number, number, number]> = [];
  const vendingCoords: Array<[number, number]> = [];
  const clockCoords: Array<[number, number]> = [];

  platforms.forEach((plat, pIdx) => {
    const usableHalfW = Math.max(0.8, plat.width * 0.5 - 1.65);
    const sideOff = Math.min(1.35, usableHalfW);

    for (let z = -maxZ; z <= maxZ; z += stepZ) {
      if (Math.abs(z) < 6) continue;
      // The props of a bay stand between 3.6 m before and 6.9 m behind z
      if (!isClear(z - 4.5, z + 7.5)) continue;
      // Sorted recycling bins near every second bay
      binCoords.push([plat.x + (z > 0 ? sideOff * 0.65 : -sideOff * 0.65), z + 2.2]);

      // Ornamental planters alternating sides
      planterCoords.push([plat.x - sideOff * 0.55, z - 3.6]);

      // Passenger luggage bags / trolleys grouped near waiting zones
      luggageCoords.push([plat.x + sideOff * 0.45, z + 6.4, (pIdx + z) * 0.7]);
      if (densityScale >= 0.8) {
        luggageCoords.push([plat.x + sideOff * 0.45 + 0.65, z + 6.9, (pIdx + z) * 1.1]);
      }
    }

    // Check-in kiosks & vending machines near central concourse zone
    kioskCoords.push([plat.x - sideOff * 0.4, -10]);
    if (isClear(9, 11)) kioskCoords.push([plat.x + sideOff * 0.4, 10]);
    if (isClear(-25, -23)) vendingCoords.push([plat.x - sideOff * 0.5, -24]);
    if (pIdx === 0 && isClear(23, 25)) {
      vendingCoords.push([plat.x + sideOff * 0.5, 24]);
    }
    for (const z of [-28, 28]) if (isClear(z - 1, z + 1)) clockCoords.push([plat.x, z]);
  });

  const dummy = new THREE.Object3D();

  // 1. 3-Bin Sorted Recycling Stations (Green Organik + Yellow Anorganik + Red B3)
  if (binCoords.length > 0) {
    const binGeo = registry.getBox(0.36, 0.82, 0.36);
    const greenBinMat = registry.getStdMaterial('prop:bin-green', { color: '#16a34a', roughness: 0.48 });
    const yellowBinMat = registry.getStdMaterial('prop:bin-yellow', { color: '#eab308', roughness: 0.48 });
    const redBinMat = registry.getStdMaterial('prop:bin-red', { color: '#dc2626', roughness: 0.48 });

    const instG = new THREE.InstancedMesh(binGeo, greenBinMat, binCoords.length);
    const instY = new THREE.InstancedMesh(binGeo, yellowBinMat, binCoords.length);
    const instR = new THREE.InstancedMesh(binGeo, redBinMat, binCoords.length);
    binCoords.forEach(([bx, bz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(bx, floorY + 0.41, bz - 0.42);
      dummy.updateMatrix();
      instG.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, floorY + 0.41, bz);
      dummy.updateMatrix();
      instY.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx, floorY + 0.41, bz + 0.42);
      dummy.updateMatrix();
      instR.setMatrixAt(i, dummy.matrix);
    });
    instG.instanceMatrix.needsUpdate = true;
    instY.instanceMatrix.needsUpdate = true;
    instR.instanceMatrix.needsUpdate = true;
    root.add(instG, instY, instR);
  }

  // 2. Ornamental Potted Palm Planters
  if (planterCoords.length > 0) {
    const potGeo = registry.getBox(0.88, 0.62, 0.88);
    const potMat = registry.getStdMaterial('prop:planter-pot', { color: '#475569', roughness: 0.78 });
    const bushGeo = registry.getGeometry('prop:palm-bush', () => new THREE.DodecahedronGeometry(0.62, 0));
    const bushMat = registry.getStdMaterial('prop:palm-leaf', { color: '#15803d', roughness: 0.75 });

    const pots = new THREE.InstancedMesh(potGeo, potMat, planterCoords.length);
    const bushes = new THREE.InstancedMesh(bushGeo, bushMat, planterCoords.length);
    planterCoords.forEach(([px, pz], i) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(px, floorY + 0.31, pz);
      dummy.updateMatrix();
      pots.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, floorY + 1.05, pz);
      dummy.scale.set(1.0, 1.25, 1.0);
      dummy.updateMatrix();
      bushes.setMatrixAt(i, dummy.matrix);
    });
    pots.instanceMatrix.needsUpdate = true;
    bushes.instanceMatrix.needsUpdate = true;
    root.add(pots, bushes);
  }

  // 3. Passenger Luggage Suitcases & Baggage Trolleys
  if (luggageCoords.length > 0) {
    const bagGeo = registry.getBox(0.46, 0.68, 0.28);
    const bagMat = registry.getStdMaterial('prop:luggage', {
      color: '#1e40af',
      roughness: 0.44,
      metalness: 0.15,
    });
    const instBags = new THREE.InstancedMesh(bagGeo, bagMat, luggageCoords.length);
    const palette = [
      new THREE.Color('#1d4ed8'),
      new THREE.Color('#b91c1c'),
      new THREE.Color('#334155'),
      new THREE.Color('#d97706'),
      new THREE.Color('#0f766e'),
    ];
    luggageCoords.forEach(([lx, lz, rotY], i) => {
      dummy.position.set(lx, floorY + 0.34, lz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 0.85 + (i % 3) * 0.16, 1);
      dummy.updateMatrix();
      instBags.setMatrixAt(i, dummy.matrix);
      instBags.setColorAt(i, palette[i % palette.length]);
    });
    instBags.instanceMatrix.needsUpdate = true;
    if (instBags.instanceColor) instBags.instanceColor.needsUpdate = true;
    root.add(instBags);
  }

  // 4. Self-Check-In Boarding Pass Kiosks & Snack Vending Machines
  const kioskBodyMat = registry.getStdMaterial('prop:kiosk-body', {
    color: '#005a9c',
    roughness: 0.36,
    metalness: 0.22,
  });
  const screenTex = createKioskScreenTexture(registry);
  const kioskScreenMat = registry.getBasicMaterial('prop:kiosk-scr', {
    ...(screenTex ? { map: screenTex } : { color: '#38bdf8' }),
  });
  const kioskGeo = registry.getBox(0.68, 1.72, 0.56);
  const screenGeo = registry.getBox(0.56, 0.72, 0.04);

  for (const [kx, kz] of kioskCoords) {
    const body = new THREE.Mesh(kioskGeo, kioskBodyMat);
    body.position.set(kx, floorY + 0.86, kz);
    root.add(body);
    const scr = new THREE.Mesh(screenGeo, kioskScreenMat);
    scr.position.set(kx, floorY + 1.18, kz + 0.29);
    root.add(scr);
  }

  const vendMat = registry.getStdMaterial('prop:vending', {
    color: '#ec7d00',
    roughness: 0.38,
    metalness: 0.2,
  });
  const vendGlassMat = registry.getBasicMaterial('prop:vend-glass', { color: '#fef3c7' });
  const vendGeo = registry.getBox(1.05, 1.98, 0.82);
  const vendWinGeo = registry.getBox(0.84, 1.15, 0.05);
  for (const [vx, vz] of vendingCoords) {
    const v = new THREE.Mesh(vendGeo, vendMat);
    v.position.set(vx, floorY + 0.99, vz);
    root.add(v);
    const vw = new THREE.Mesh(vendWinGeo, vendGlassMat);
    vw.position.set(vx, floorY + 1.16, vz + 0.42);
    root.add(vw);
  }

  // 5. PPKA (Pengatur Perjalanan KA) Glass Dispatch Control Booth on Platform 1
  if (platforms.length > 0) {
    const p0 = platforms[0];
    const boothWallMat = registry.getStdMaterial('prop:ppka-wall', {
      color: '#f8fafc',
      roughness: 0.6,
    });
    const boothRoofMat = registry.getStdMaterial('prop:ppka-roof', {
      color: '#005a9c',
      roughness: 0.42,
    });
    const boothGlassMat = registry.getStdMaterial('prop:ppka-glass', {
      color: '#bae6fd',
      transparent: true,
      opacity: 0.58,
      emissive: new THREE.Color('#fef08a'),
      emissiveIntensity: 0.28,
      roughness: 0.12,
    });
    const bx = p0.x;
    const bz = -44;
    const base = new THREE.Mesh(registry.getBox(2.4, 1.0, 3.6), boothWallMat);
    base.position.set(bx, floorY + 0.5, bz);
    root.add(base);
    const glass = new THREE.Mesh(registry.getBox(2.34, 1.45, 3.54), boothGlassMat);
    glass.position.set(bx, floorY + 1.72, bz);
    root.add(glass);
    const roof = new THREE.Mesh(registry.getBox(2.7, 0.28, 3.9), boothRoofMat);
    roof.position.set(bx, floorY + 2.55, bz);
    root.add(roof);
  }

  // 6. Hanging Illuminated Station Clocks
  const clockTex = createStationClockTexture(registry);
  if (clockTex) {
    const clockMat = registry.getBasicMaterial('prop:clock-face', { map: clockTex });
    const clockGeo = registry.getBox(0.95, 0.95, 0.22);
    for (const [cx, cz] of clockCoords) {
      const clk = new THREE.Mesh(clockGeo, clockMat);
      clk.position.set(cx, elevationY + canopyHeight - 1.35, cz);
      root.add(clk);
      if (options.standingClocks) {
        const postHeight = canopyHeight - 1.35 - platformHeight;
        const post = new THREE.Mesh(
          registry.getBox(0.12, postHeight, 0.12),
          registry.getStdMaterial('prop:clock-post', { color: '#334155', roughness: 0.5, metalness: 0.4 })
        );
        post.position.set(cx, floorY + postHeight / 2 - 0.3, cz);
        root.add(post);
      }
    }
  }
}

/**
 * Builds crisp, unmistakable Indonesian 3-Aspect Color-Light Signals (Semboyan 5/6/7)
 * with white/red striped masts, black sun-visors, bright emissive lenses, additive glow halos,
 * and low trackside dwarf shunt signals (Sinyal Langsir) near Depo sidings.
 */
export function addClearRailSignals(
  root: THREE.Group,
  registry: AssetRegistry3D,
  trackSlots: Map<number, TrackLayoutSlot>,
  options: { elevationY: number; platformLengthM: number; isTerminus?: boolean }
): {
  signalMap: Map<number, SignalVisualGroup>;
  updateSignals: (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => void;
} {
  const { elevationY, platformLengthM } = options;
  const signalMap = new Map<number, SignalVisualGroup>();

  const mastWhiteMat = registry.getStdMaterial('sig:mast-white', { color: '#f1f5f9', roughness: 0.45 });
  const mastRedMat = registry.getStdMaterial('sig:mast-red', { color: '#dc2626', roughness: 0.45 });
  const headMat = registry.getStdMaterial('sig:head-black', { color: '#0b1120', roughness: 0.48, metalness: 0.4 });
  const visorMat = registry.getStdMaterial('sig:visor', { color: '#1e293b', roughness: 0.55 });

  const gHaloTex = createSignalHaloTexture(registry, 'green', '#22c55e');
  const aHaloTex = createSignalHaloTexture(registry, 'amber', '#f59e0b');
  const rHaloTex = createSignalHaloTexture(registry, 'red', '#ef4444');

  const sigZ = Math.min(126, platformLengthM / 2 + 10);

  for (const [trackIdx, slot] of trackSlots.entries()) {
    if (slot.isDepotSiding) {
      // Dwarf Shunt Signal (Sinyal Langsir) beside Depo siding
      const dwarfBody = new THREE.Mesh(registry.getBox(0.45, 0.72, 0.36), headMat);
      dwarfBody.position.set(slot.x + 1.85, elevationY + 0.46, 36);
      root.add(dwarfBody);
      const whiteLamp = new THREE.Mesh(
        registry.getCylinder(0.10, 0.10, 0.08, 8),
        registry.getBasicMaterial('sig:shunt-white', { color: '#f8fafc' })
      );
      whiteLamp.rotation.x = Math.PI / 2;
      whiteLamp.position.set(slot.x + 1.85, elevationY + 0.62, 35.8);
      root.add(whiteLamp);
      continue;
    }

    const greenMat = new THREE.MeshBasicMaterial({ color: '#22c55e' });
    const amberMat = new THREE.MeshBasicMaterial({ color: '#422006' });
    const redMat = new THREE.MeshBasicMaterial({ color: '#450a0a' });
    const greenHalos: THREE.Sprite[] = [];
    const amberHalos: THREE.Sprite[] = [];
    const redHalos: THREE.Sprite[] = [];

    for (const end of [-1, 1]) {
      if (end === -1 && options.isTerminus) continue;
      const sx = slot.x + 1.92;
      const sz = end * sigZ;

      // Striped white-red Sinyal Utama mast
      const mast = new THREE.Mesh(registry.getCylinder(0.11, 0.13, 5.6, 8), mastWhiteMat);
      mast.position.set(sx, elevationY + 2.8, sz);
      root.add(mast);

      for (const bandY of [1.2, 2.4, 3.6]) {
        const band = new THREE.Mesh(registry.getCylinder(0.125, 0.125, 0.45, 8), mastRedMat);
        band.position.set(sx, elevationY + bandY, sz);
        root.add(band);
      }

      // 3-aspect black signal head + sun hood visors
      const head = new THREE.Mesh(registry.getBox(0.56, 1.62, 0.40), headMat);
      head.position.set(sx, elevationY + 5.15, sz);
      root.add(head);

      const faceOffset = -end * 0.21;
      const aspects: Array<{
        y: number;
        mat: THREE.MeshBasicMaterial;
        haloTex: THREE.CanvasTexture | null;
        halos: THREE.Sprite[];
        defaultVis: boolean;
      }> = [
        { y: 5.60, mat: greenMat, haloTex: gHaloTex, halos: greenHalos, defaultVis: true },
        { y: 5.15, mat: amberMat, haloTex: aHaloTex, halos: amberHalos, defaultVis: false },
        { y: 4.70, mat: redMat, haloTex: rHaloTex, halos: redHalos, defaultVis: false },
      ];

      for (const asp of aspects) {
        const lens = new THREE.Mesh(registry.getCylinder(0.15, 0.15, 0.09, 10), asp.mat);
        lens.rotation.x = Math.PI / 2;
        lens.position.set(sx, elevationY + asp.y, sz + faceOffset);
        root.add(lens);

        // Sun-hood visor over each lens for crisp readability
        const visor = new THREE.Mesh(registry.getBox(0.38, 0.08, 0.34), visorMat);
        visor.position.set(sx, elevationY + asp.y + 0.17, sz + faceOffset * 1.45);
        root.add(visor);

        if (asp.haloTex) {
          const spMat = new THREE.SpriteMaterial({
            map: asp.haloTex,
            color: new THREE.Color(1.9, 1.9, 1.9),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          const halo = new THREE.Sprite(spMat);
          halo.position.set(sx, elevationY + asp.y, sz + faceOffset * 1.4);
          halo.scale.set(1.75, 1.75, 1);
          halo.visible = asp.defaultVis;
          root.add(halo);
          asp.halos.push(halo);
        }
      }
    }

    signalMap.set(trackIdx, {
      greenMat,
      amberMat,
      redMat,
      greenHalos,
      amberHalos,
      redHalos,
    });
  }

  const updateSignals = (occupiedTracks: Set<number>, approachingTracks?: Set<number>) => {
    for (const [trackIdx, group] of signalMap.entries()) {
      const isOccupied = occupiedTracks.has(trackIdx);
      const isApproaching = !isOccupied && Boolean(approachingTracks?.has(trackIdx));
      const isClear = !isOccupied && !isApproaching;

      group.greenMat.color.set(isClear ? '#22c55e' : '#0b2e19');
      group.amberMat.color.set(isApproaching ? '#fbbf24' : '#3a2204');
      group.redMat.color.set(isOccupied ? '#ef4444' : '#3d0c0c');

      for (const h of group.greenHalos) h.visible = isClear;
      for (const h of group.amberHalos) h.visible = isApproaching;
      for (const h of group.redHalos) h.visible = isOccupied;
    }
  };

  return { signalMap, updateSignals };
}
