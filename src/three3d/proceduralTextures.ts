import * as THREE from 'three';
import type { LiveryStyle } from '../sim/types';
import type { StationScheduledEvent } from '../sim/engine';
import { AssetRegistry3D } from './assetRegistry';

/**
 * Generates crisp procedural CanvasTextures for ballast gravel, terrazzo platform tiles,
 * safety markings, digital PIDS departure boards, and detailed KAI locomotive/carriage liveries.
 */

export function createBallastTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:ballast-gravel', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#686e77';
    ctx.fillRect(0, 0, w, h);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const tones = ['#525862', '#7b828d', '#8c939e', '#464b54', '#9aa0a8'];
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = tones[Math.floor(rand() * tones.length)];
      const x = rand() * w;
      const y = rand() * h;
      const r = 1.5 + rand() * 3.4;
      ctx.fillRect(x, y, r, r * (0.7 + rand() * 0.6));
    }
  });
}

export function createPlatformTileTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:platform-terrazzo', 256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#ddd9d0';
    ctx.fillRect(0, 0, w, h);
    const step = 32;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
    ctx.lineWidth = 1.5;
    for (let x = 0; x <= w; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Subtle terrazzo speckles
    let s = 4242;
    const r = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = r() > 0.5 ? 'rgba(148,163,184,0.22)' : 'rgba(255,255,255,0.35)';
      ctx.fillRect(r() * w, r() * h, 2, 2);
    }
  });
}

export function createSafetyLineTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:safety-tactile', 128, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eab308';
    ctx.fillRect(0, 0, w, h);
    // Tactile dome bumps
    ctx.fillStyle = '#ca8a04';
    for (let y = 10; y < h; y += 22) {
      for (let x = 14; x < w; x += 24) {
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Subtle black warning border line
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, 8, h);
    ctx.fillRect(w - 8, 0, 8, h);
  });
}

export function createGambirSignboardTexture(
  registry: AssetRegistry3D,
  code: string,
  name: string,
  elevationLabel: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`tex:gambir-sign:${code}`, 512, 128, (ctx, w, h) => {
    // Deep KAI navy-blue gradient background
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#003e73');
    grad.addColorStop(1, '#005a9c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // KAI orange bottom bar
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, h - 14, w, 14);

    // Rounded-square code badge
    const rx = 18;
    const ry = 18;
    const rw = 108;
    const rh = 78;
    const rad = 16;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(rx + rad, ry);
    ctx.lineTo(rx + rw - rad, ry);
    ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + rad);
    ctx.lineTo(rx + rw, ry + rh - rad);
    ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - rad, ry + rh);
    ctx.lineTo(rx + rad, ry + rh);
    ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - rad);
    ctx.lineTo(rx, ry + rad);
    ctx.quadraticCurveTo(rx, ry, rx + rad, ry);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#004376';
    ctx.font = '900 36px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, rx + rw / 2, ry + rh / 2 + 2);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = '900 34px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(name.toUpperCase(), 146, 48, w - 164);

    ctx.fillStyle = '#fde68a';
    ctx.font = '700 18px "JetBrains Mono", monospace';
    ctx.fillText(elevationLabel, 146, 86, w - 164);
  });
}

export function createPeronMarkerTexture(
  registry: AssetRegistry3D,
  trackNo: number,
  directionHint: string
): THREE.CanvasTexture | null {
  return registry.getSignTexture(`tex:peron-marker:${trackNo}`, 256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0c2340';
    ctx.fillRect(0, 0, w, h);

    // KAI blue header strip
    ctx.fillStyle = '#005a9c';
    ctx.fillRect(0, 0, w, 36);
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, 36, w, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('PERON LAYANG', w / 2, 18);

    // Rounded-square big track badge on left
    const bx = 20;
    const by = 56;
    const bw = 84;
    const bh = 84;
    ctx.fillStyle = '#ec7d00';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 54px "JetBrains Mono", monospace';
    ctx.fillText(String(trackNo), bx + bw / 2, by + bh / 2 + 3);

    // Track info on right
    ctx.textAlign = 'left';
    ctx.fillStyle = '#93c5fd';
    ctx.font = '800 18px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(`JALUR ${trackNo}`, 120, 78);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(directionHint, 120, 114, w - 130);
  });
}

/**
 * Draws a live digital KAI PIDS (Passenger Information Display System) schedule screen onto a canvas.
 */
export function drawPidsBoardCanvas(
  canvas: HTMLCanvasElement,
  stationName: string,
  clockHHMM: string,
  events: StationScheduledEvent[]
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  // Dark LED screen body
  ctx.fillStyle = '#071526';
  ctx.fillRect(0, 0, w, h);

  // Header bar
  const hdr = ctx.createLinearGradient(0, 0, w, 0);
  hdr.addColorStop(0, '#005a9c');
  hdr.addColorStop(1, '#003e73');
  ctx.fillStyle = hdr;
  ctx.fillRect(0, 0, w, 46);
  ctx.fillStyle = '#ec7d00';
  ctx.fillRect(0, 46, w, 5);

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`KEBERANGKATAN KA · ${stationName.toUpperCase()}`, 14, 23, w - 130);

  ctx.fillStyle = '#fde68a';
  ctx.font = '900 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  ctx.fillText(clockHHMM, w - 14, 24);

  // Column labels
  ctx.fillStyle = '#112947';
  ctx.fillRect(0, 51, w, 28);
  ctx.fillStyle = '#93c5fd';
  ctx.font = '800 13px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('WAKTU', 14, 65);
  ctx.fillText('KERETA API', 96, 65);
  ctx.fillText('TUJUAN', 292, 65);
  ctx.fillText('JLR', 402, 65);
  ctx.textAlign = 'right';
  ctx.fillText('STATUS', w - 14, 65);

  const rows = events.slice(0, 4);
  if (rows.length === 0) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BELUM ADA JADWAL KEBERANGKATAN AKTIF', w / 2, 165);
    return;
  }

  rows.forEach((ev, idx) => {
    const y = 80 + idx * 43;
    ctx.fillStyle = idx % 2 === 0 ? '#0c2038' : '#09182b';
    ctx.fillRect(0, y, w, 41);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fde68a';
    ctx.font = '800 18px "JetBrains Mono", monospace';
    ctx.fillText(ev.departureHHMM.slice(0, 5), 14, y + 21);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 16px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(ev.routeName, 96, y + 21, 186);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(ev.destName, 292, y + 21, 102);

    // Track badge
    const trackText = ev.platformTrack ? `J${ev.platformTrack}` : '--';
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(398, y + 8, 36, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = '800 14px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(trackText, 416, y + 21);

    // Status pill
    const statusText =
      ev.scheduleStatus === 'canceled'
        ? 'BATAL'
        : ev.scheduleStatus === 'delay'
          ? `+${ev.delayMin}m`
          : 'TEPAT';
    const statusBg =
      ev.scheduleStatus === 'canceled'
        ? '#991b1b'
        : ev.scheduleStatus === 'delay'
          ? '#b45309'
          : '#15803d';
    ctx.fillStyle = statusBg;
    ctx.fillRect(w - 78, y + 8, 66, 24);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.fillText(statusText, w - 45, y + 21);
  });
}

/**
 * Generates high-detail KAI exterior side livery CanvasTexture for locomotives & carriages
 * including authentic stripes, brushed stainless grain, and serial number plates.
 */
export function createCoachSideLiveryTexture(
  registry: AssetRegistry3D,
  params: {
    specId: string;
    code: string;
    livery: LiveryStyle;
    isStainless: boolean;
    isLuxury: boolean;
    isDining: boolean;
    isPower: boolean;
  }
): THREE.CanvasTexture | null {
  const key = `tex:coach:${params.specId}:${params.livery}`;
  return registry.getSignTexture(key, 512, 128, (ctx, w, h) => {
    // Base metallic or painted body
    if (params.isLuxury) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1e293b');
      g.addColorStop(0.5, '#334155');
      g.addColorStop(1, '#0f172a');
      ctx.fillStyle = g;
    } else if (params.isStainless || params.livery === 'stainless') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#e2e8f0');
      g.addColorStop(0.45, '#cbd5e1');
      g.addColorStop(0.75, '#dce3eb');
      g.addColorStop(1, '#94a3b8');
      ctx.fillStyle = g;
    } else if (params.livery === 'vintage') {
      ctx.fillStyle = '#f5eedc';
    } else if (params.isPower) {
      ctx.fillStyle = '#cbd5e1';
    } else {
      ctx.fillStyle = '#f8fafc';
    }
    ctx.fillRect(0, 0, w, h);

    // Subtle brushed stainless horizontal fluting lines
    if (params.isStainless || params.livery === 'stainless') {
      ctx.fillStyle = 'rgba(71, 85, 105, 0.14)';
      for (let y = 78; y < h - 8; y += 6) {
        ctx.fillRect(0, y, w, 2);
      }
    }

    // Authentic KAI swooshes & livery bands
    if (params.isLuxury) {
      ctx.fillStyle = '#d4a13c';
      ctx.fillRect(0, 82, w, 12);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 96, w, 4);
    } else if (params.isDining) {
      ctx.fillStyle = '#ec7d00';
      ctx.fillRect(0, 80, w, 18);
      ctx.fillStyle = '#005a9c';
      ctx.fillRect(0, 100, w, 10);
    } else if (params.livery === 'vintage') {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(0, 80, w, 16);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(0, 98, w, 10);
    } else {
      // Modern KAI Ocean Blue + Orange dynamic band
      ctx.fillStyle = '#005a9c';
      ctx.fillRect(0, 82, w, 16);
      ctx.fillStyle = '#ec7d00';
      ctx.fillRect(0, 100, w, 9);
      // Angled KAI swoosh accent near vestibule ends
      ctx.fillStyle = '#ec7d00';
      ctx.beginPath();
      ctx.moveTo(26, 82);
      ctx.lineTo(54, 82);
      ctx.lineTo(42, 109);
      ctx.lineTo(14, 109);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(w - 54, 82);
      ctx.lineTo(w - 26, 82);
      ctx.lineTo(w - 14, 109);
      ctx.lineTo(w - 42, 109);
      ctx.closePath();
      ctx.fill();
    }

    // Crisp KAI serial number stencil (e.g. "K1 0 24 01" / "K3 0 18 04")
    ctx.fillStyle = params.isLuxury ? '#fde68a' : '#0f172a';
    ctx.font = '800 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${params.code} · 0 24 01`, 64, 118);

    ctx.textAlign = 'right';
    ctx.fillStyle = params.isLuxury ? '#e5be67' : '#005a9c';
    ctx.font = '900 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('KAI NUSANTARA', w - 64, 118);

    // Subtle panel seam lines
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
    ctx.lineWidth = 1.5;
    for (const sx of [44, w - 44]) {
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, h);
      ctx.stroke();
    }
  });
}

/**
 * Adds accurate 3-part Vignoles I-beam steel rails (foot, web, metallic head),
 * trapezoidal prestressed concrete sleepers, Pandrol rail fastening clips,
 * optional guard rails (for elevated viaducts), and textured gravel ballast.
 */
export function addAccurateTrackAssembly(
  root: THREE.Group,
  registry: AssetRegistry3D,
  trackXPositions: number[],
  options: {
    corridorLen: number;
    elevationY: number;
    isElevatedViaduct: boolean;
  }
): void {
  const { corridorLen, elevationY, isElevatedViaduct } = options;
  const railGauge = 1.067; // 1067 mm Cape Gauge

  // Ballast bed (textured gravel on ground stations, concrete plinth/slab ballast trough on Gambir viaduct)
  const ballastTex = createBallastTexture(registry);
  if (ballastTex) {
    ballastTex.wrapS = THREE.RepeatWrapping;
    ballastTex.wrapT = THREE.RepeatWrapping;
    ballastTex.repeat.set(2, Math.round(corridorLen / 4));
  }
  const ballastMat = registry.getStdMaterial(
    isElevatedViaduct ? 'st:ballast-viaduct' : 'st:ballast-tex',
    {
      color: isElevatedViaduct ? '#7c828c' : '#808791',
      ...(ballastTex ? { map: ballastTex } : {}),
      roughness: 0.94,
      metalness: 0.04,
    }
  );

  // Prestressed concrete sleeper (trapezoidal tapered cross-section for visual authenticity)
  const sleeperGeo = registry.getGeometry('st:sleeper-trap', () => {
    const g = new THREE.BoxGeometry(2.26, 0.14, 0.25);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setZ(i, pos.getZ(i) * 0.78);
        pos.setX(i, pos.getX(i) * 0.96);
      }
    }
    g.computeVertexNormals();
    return g;
  });
  const sleeperMat = registry.getStdMaterial('st:sleeper-concrete', {
    color: '#b0b7c0',
    roughness: 0.88,
    metalness: 0.06,
  });

  // Pandrol fastening clip / tie plate
  const clipGeo = registry.getBox(0.24, 0.055, 0.27);
  const clipMat = registry.getStdMaterial('st:pandrol-clip', {
    color: '#3f3b38',
    roughness: 0.65,
    metalness: 0.6,
  });

  // 3-part Vignoles Rail Profile (Foot + Web + Polished Running Head)
  const railFootMat = registry.getStdMaterial('st:rail-foot', {
    color: '#5b4c42', // oxidized iron web/foot
    roughness: 0.68,
    metalness: 0.65,
  });
  const railHeadMat = registry.getStdMaterial('st:rail-head', {
    color: '#e2e8f0', // polished bright running surface
    roughness: 0.2,
    metalness: 0.92,
  });

  const ballastGeo = registry.getBox(3.5, 0.18, corridorLen);
  const footGeo = registry.getBox(0.13, 0.035, corridorLen);
  const webGeo = registry.getBox(0.045, 0.085, corridorLen);
  const headGeo = registry.getBox(0.075, 0.042, corridorLen);
  const guardRailGeo = registry.getBox(0.055, 0.09, corridorLen * 0.85);

  for (const tx of trackXPositions) {
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.position.set(tx, elevationY + 0.06, 0);
    ballast.receiveShadow = true;
    root.add(ballast);

    for (const side of [-1, 1]) {
      const rx = tx + side * (railGauge / 2);

      const foot = new THREE.Mesh(footGeo, railFootMat);
      foot.position.set(rx, elevationY + 0.195, 0);
      root.add(foot);

      const web = new THREE.Mesh(webGeo, railFootMat);
      web.position.set(rx, elevationY + 0.24, 0);
      root.add(web);

      const head = new THREE.Mesh(headGeo, railHeadMat);
      head.position.set(rx, elevationY + 0.295, 0);
      root.add(head);

      // Inner safety guard rail (rel paksa) on elevated Gambir viaduct!
      if (isElevatedViaduct) {
        const guard = new THREE.Mesh(guardRailGeo, railFootMat);
        guard.position.set(tx + side * (railGauge / 2 - 0.17), elevationY + 0.25, 0);
        root.add(guard);
      }
    }
  }

  // Instanced sleepers + Pandrol rail clips across all tracks (2 draw calls total!)
  const sleeperSpacing = isElevatedViaduct ? 0.68 : 0.85;
  const sleepersPerTrack = Math.floor(corridorLen / sleeperSpacing);
  const totalSleepers = sleepersPerTrack * trackXPositions.length;

  const instSleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, totalSleepers);
  instSleepers.receiveShadow = true;
  const instClips = new THREE.InstancedMesh(clipGeo, clipMat, totalSleepers * 2);

  const dummy = new THREE.Object3D();
  let sIdx = 0;
  let cIdx = 0;
  for (const tx of trackXPositions) {
    for (let i = 0; i < sleepersPerTrack; i++) {
      const z = -corridorLen / 2 + i * sleeperSpacing + 0.35;
      dummy.position.set(tx, elevationY + 0.135, z);
      dummy.updateMatrix();
      instSleepers.setMatrixAt(sIdx++, dummy.matrix);

      for (const side of [-1, 1]) {
        dummy.position.set(tx + side * (railGauge / 2), elevationY + 0.205, z);
        dummy.updateMatrix();
        instClips.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
  }
  instSleepers.instanceMatrix.needsUpdate = true;
  instClips.instanceMatrix.needsUpdate = true;
  root.add(instSleepers);
  root.add(instClips);
}
