import * as THREE from 'three';
import { fillTabularText, labelFont, signFont } from './canvasFonts';
import type { LiveryStyle } from '../sim/types';
import type { StationScheduledEvent } from '../sim/engine';
import { AssetRegistry3D } from './assetRegistry';
import { createBallastPbrMaps, createConcreteSleeperPbrMaps } from './proceduralNoise';
import { createAnisotropicRailShaderMaterial } from './shaders3D';

/**
 * Generates crisp procedural CanvasTextures for ballast gravel, terrazzo platform tiles,
 * safety markings, digital PIDS departure boards, and detailed locomotive/carriage liveries.
 */

export function createBallastTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:ballast-gravel-v2', 512, 512, (ctx, w, h) => {
    // 1. Base cross-track tonal gradient: darker diesel/brake-dust weathered center
    //    between rails transitioning smoothly to lighter clean crushed andesite shoulders
    const crossGrad = ctx.createLinearGradient(0, 0, w, 0);
    crossGrad.addColorStop(0.0, '#7c8085');
    crossGrad.addColorStop(0.16, '#75797f');
    crossGrad.addColorStop(0.36, '#5c6067');
    crossGrad.addColorStop(0.5, '#52555c');
    crossGrad.addColorStop(0.64, '#5c6067');
    crossGrad.addColorStop(0.84, '#75797f');
    crossGrad.addColorStop(1.0, '#7c8085');
    ctx.fillStyle = crossGrad;
    ctx.fillRect(0, 0, w, h);

    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Helper to draw an irregular angular crushed andesite stone (wrapped seamlessly vertically)
    const drawCrushedStone = (cx: number, cy: number, rx: number, ry: number, rot: number, fill: string) => {
      ctx.fillStyle = fill;
      for (const dy of [-h, 0, h]) {
        const y = cy + dy;
        if (y < -ry * 2 || y > h + ry * 2) continue;
        ctx.save();
        ctx.translate(cx, y);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.moveTo(-rx, -ry * 0.35);
        ctx.lineTo(-rx * 0.25, -ry);
        ctx.lineTo(rx * 0.78, -ry * 0.65);
        ctx.lineTo(rx, ry * 0.25);
        ctx.lineTo(rx * 0.3, ry);
        ctx.lineTo(-rx * 0.72, ry * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    };

    // 2. Deep crevice shadow layer (cohesive muted basalt tones — prevents harsh 1px moiré shimmer)
    const shadowTones = ['#42464d', '#4b4f57', '#535458'];
    for (let i = 0; i < 1100; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 3.2 + rand() * 5.2;
      drawCrushedStone(cx, cy, r, r * (0.62 + rand() * 0.45), rand() * Math.PI, shadowTones[i % shadowTones.length]);
    }

    // 3. Mid crushed andesite & warm Javanese volcanic gravel stones
    const midTones = ['#676b72', '#73777e', '#7d7f84', '#6d6964', '#85888e'];
    for (let i = 0; i < 1500; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 2.6 + rand() * 4.4;
      drawCrushedStone(cx, cy, r, r * (0.58 + rand() * 0.48), rand() * Math.PI, midTones[i % midTones.length]);
    }

    // 4. Sunlit top angular facets (soft highlight without sparkling contrast spikes)
    const lightTones = ['#94989f', '#9ea1a6', '#8d8b86'];
    for (let i = 0; i < 620; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const r = 1.9 + rand() * 3.0;
      drawCrushedStone(cx, cy, r, r * (0.55 + rand() * 0.4), rand() * Math.PI, lightTones[i % lightTones.length]);
    }

    // 5. Smooth translucent weathering overlay (iron-oxide dust along rail lines + central oil band)
    const wearGrad = ctx.createLinearGradient(0, 0, w, 0);
    wearGrad.addColorStop(0.0, 'rgba(130, 122, 108, 0.22)');
    wearGrad.addColorStop(0.2, 'rgba(65, 62, 58, 0.08)');
    wearGrad.addColorStop(0.32, 'rgba(92, 62, 46, 0.26)'); // Left rail iron-oxide dust
    wearGrad.addColorStop(0.5, 'rgba(34, 36, 42, 0.30)');  // Center diesel/grease band
    wearGrad.addColorStop(0.68, 'rgba(92, 62, 46, 0.26)'); // Right rail iron-oxide dust
    wearGrad.addColorStop(0.8, 'rgba(65, 62, 58, 0.08)');
    wearGrad.addColorStop(1.0, 'rgba(130, 122, 108, 0.22)');
    ctx.fillStyle = wearGrad;
    ctx.fillRect(0, 0, w, h);
  });
}

export function createBallastBumpTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:ballast-bump-v2', 512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#555555';
    ctx.fillRect(0, 0, w, h);
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    // Soft stone height domes aligned with ballast stone scale (smooth gradients reduce bump aliasing)
    for (let i = 0; i < 1400; i++) {
      const cx = rand() * w;
      const cy = rand() * h;
      const rad = 3.0 + rand() * 5.2;
      const lum = Math.round(135 + rand() * 95);
      const g = ctx.createRadialGradient(cx, cy, 0.4, cx, cy, rad);
      g.addColorStop(0, `rgb(${lum},${lum},${lum})`);
      g.addColorStop(1, 'rgba(68,68,68,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

export function createConcreteSleeperTexture(registry: AssetRegistry3D): THREE.CanvasTexture | null {
  return registry.getSignTexture('tex:sleeper-concrete-v2', 256, 64, (ctx, w, h) => {
    // Authentic Indonesian prestressed concrete sleeper (bantalan beton prategang)
    const baseGrad = ctx.createLinearGradient(0, 0, w, 0);
    baseGrad.addColorStop(0.0, '#adb3bc');
    baseGrad.addColorStop(0.18, '#bcc2cb');
    baseGrad.addColorStop(0.5, '#b2b8c0');
    baseGrad.addColorStop(0.82, '#bcc2cb');
    baseGrad.addColorStop(1.0, '#adb3bc');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical bevel shading along front & back concrete edges
    const edgeGrad = ctx.createLinearGradient(0, 0, 0, h);
    edgeGrad.addColorStop(0.0, 'rgba(60, 68, 78, 0.24)');
    edgeGrad.addColorStop(0.16, 'rgba(255, 255, 255, 0.14)');
    edgeGrad.addColorStop(0.84, 'rgba(255, 255, 255, 0.08)');
    edgeGrad.addColorStop(1.0, 'rgba(55, 62, 72, 0.28)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, w, h);

    // Precast concrete pores & fine aggregate speckles
    let s = 9001;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = 0; i < 420; i++) {
      const shade = rand() > 0.45 ? 'rgba(82, 88, 98, 0.16)' : 'rgba(235, 240, 245, 0.18)';
      ctx.fillStyle = shade;
      ctx.fillRect(rand() * w, rand() * h, 1.5 + rand() * 3.2, 1.2 + rand() * 2.4);
    }

    // Authentic rust/iron-oxide rail-seat weathering directly beneath Left & Right rails (1067 mm gauge on 2260 mm sleeper -> 26.4% & 73.6%)
    for (const rx of [w * 0.264, w * 0.736]) {
      const rust = ctx.createRadialGradient(rx, h / 2, 4, rx, h / 2, 26);
      rust.addColorStop(0, 'rgba(116, 74, 48, 0.50)');
      rust.addColorStop(0.55, 'rgba(104, 70, 50, 0.22)');
      rust.addColorStop(1, 'rgba(104, 70, 50, 0)');
      ctx.fillStyle = rust;
      ctx.fillRect(rx - 28, 0, 56, h);

      // Subtle molded Pandrol shoulder recess outline
      ctx.strokeStyle = 'rgba(58, 62, 68, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(rx - 14, 10, 28, h - 20);
    }

    // Faint diesel/brake dust darkening across center span
    const centerWear = ctx.createLinearGradient(w * 0.35, 0, w * 0.65, 0);
    centerWear.addColorStop(0, 'rgba(42, 46, 52, 0)');
    centerWear.addColorStop(0.5, 'rgba(42, 46, 52, 0.16)');
    centerWear.addColorStop(1, 'rgba(42, 46, 52, 0)');
    ctx.fillStyle = centerWear;
    ctx.fillRect(w * 0.35, 0, w * 0.3, h);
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
    // Deep navy-blue gradient background
    const grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#003e73');
    grad.addColorStop(1, '#005a9c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // orange bottom bar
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
    ctx.font = signFont(36);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(code, rx + rw / 2, ry + rh / 2 + 2);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.font = signFont(34);
    ctx.fillText(name.toUpperCase(), 146, 48, w - 164);

    ctx.fillStyle = '#fde68a';
    ctx.font = labelFont(18);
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

    // blue header strip
    ctx.fillStyle = '#005a9c';
    ctx.fillRect(0, 0, w, 36);
    ctx.fillStyle = '#ec7d00';
    ctx.fillRect(0, 36, w, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(18);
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
    ctx.font = signFont(54);
    ctx.fillText(String(trackNo), bx + bw / 2, by + bh / 2 + 3);

    // Track info on right
    ctx.textAlign = 'left';
    ctx.fillStyle = '#93c5fd';
    ctx.font = signFont(18);
    ctx.fillText(`JALUR ${trackNo}`, 120, 78);

    ctx.fillStyle = '#f8fafc';
    ctx.font = labelFont(16);
    ctx.fillText(directionHint, 120, 114, w - 130);
  });
}

/**
 * Draws a live digital PIDS (Passenger Information Display System) schedule screen onto a canvas.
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
  ctx.font = signFont(20);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`KEBERANGKATAN KA · ${stationName.toUpperCase()}`, 14, 23, w - 130);

  ctx.fillStyle = '#fde68a';
  ctx.font = signFont(22);
  ctx.textAlign = 'right';
  fillTabularText(ctx, clockHHMM, w - 14, 24);

  // Column labels
  ctx.fillStyle = '#112947';
  ctx.fillRect(0, 51, w, 28);
  ctx.fillStyle = '#93c5fd';
  ctx.font = labelFont(13);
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
    ctx.font = labelFont(18);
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
    ctx.font = signFont(18);
    fillTabularText(ctx, ev.departureHHMM.slice(0, 5), 14, y + 21);

    ctx.fillStyle = '#ffffff';
    ctx.font = signFont(16);
    ctx.fillText(ev.routeName, 96, y + 21, 186);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = labelFont(15);
    ctx.fillText(ev.destName, 292, y + 21, 102);

    // Track badge
    const trackText = ev.platformTrack ? `J${ev.platformTrack}` : '--';
    ctx.fillStyle = '#1e3a5f';
    ctx.fillRect(398, y + 8, 36, 24);
    ctx.fillStyle = '#f8fafc';
    ctx.font = signFont(14);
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
    ctx.font = signFont(13);
    fillTabularText(ctx, statusText, w - 45, y + 21);
  });
}

/**
 * Generates reference-accurate Indonesian railway exterior side livery CanvasTexture
 * for procedural fallback coaches (zero operator trademark text!).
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
    const isNewGenExec = params.specId === 'K1_EXEC';
    const isNewGenEcon = params.specId === 'K3_NEWGEN';
    const isGen2SS = params.specId === 'K1_GEN2' || params.specId === 'K3_PREM';
    const isK3Std = params.specId === 'K3_STD';

    // Base metallic or painted body matched to exact generation references
    if (params.isLuxury) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#cfd6df');
      g.addColorStop(0.5, '#bfc7d1');
      g.addColorStop(1, '#9ca6b3');
      ctx.fillStyle = g;
    } else if (isGen2SS) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#808790');
      g.addColorStop(0.5, '#6d737c');
      g.addColorStop(1, '#585e67');
      ctx.fillStyle = g;
    } else if (isNewGenExec || isNewGenEcon || params.isStainless || params.livery === 'stainless') {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#d9dfe6');
      g.addColorStop(0.45, '#c6cdd6');
      g.addColorStop(0.75, '#d1d8e0');
      g.addColorStop(1, '#a9b3be');
      ctx.fillStyle = g;
    } else if (isK3Std || params.livery === 'vintage') {
      ctx.fillStyle = '#f2efe6';
    } else if (params.isPower) {
      ctx.fillStyle = '#e5e9ef';
    } else {
      ctx.fillStyle = '#f5f2ea';
    }
    ctx.fillRect(0, 0, w, h);

    // Subtle brushed stainless horizontal fluting lines
    if (isGen2SS || isNewGenExec || isNewGenEcon || params.isLuxury || params.isStainless || params.livery === 'stainless') {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.12)';
      for (let y = 84; y < h - 6; y += 6) {
        ctx.fillRect(0, y, w, 1.5);
      }
    }

    // Reference-matched livery bands & doors
    if (isNewGenExec || isNewGenEcon) {
      const accent = isNewGenExec ? '#4a86d8' : '#9b1c63';
      const doorDark = isNewGenExec ? '#2d66b8' : '#731148';
      ctx.fillStyle = accent;
      ctx.fillRect(42, 22, w - 84, 8);
      ctx.fillRect(42, 74, w - 84, 12);
      ctx.fillStyle = doorDark;
      ctx.fillRect(10, 12, 28, h - 22);
      ctx.fillRect(w - 38, 12, 28, h - 22);
    } else if (isGen2SS) {
      // Sweeping twin silver + orange wave ribbons
      ctx.strokeStyle = '#b4bcc6';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(40, 96);
      ctx.bezierCurveTo(180, 74, 340, 108, w - 30, 78);
      ctx.stroke();

      ctx.strokeStyle = '#f37021';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(44, 106);
      ctx.bezierCurveTo(210, 114, 340, 82, w - 26, 88);
      ctx.stroke();
    } else if (params.isLuxury) {
      ctx.strokeStyle = '#c8a23c';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(42, 98);
      ctx.bezierCurveTo(170, 78, 320, 110, w - 42, 86);
      ctx.stroke();
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(120, 94);
      ctx.bezierCurveTo(240, 108, 350, 78, w - 50, 90);
      ctx.stroke();
    } else if (isK3Std || params.isPower) {
      ctx.fillStyle = '#e86420';
      ctx.fillRect(52, 92, w - 104, 12);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(36, 92, 16, 12);
      ctx.fillRect(w - 52, 92, 16, 12);
      // Bright orange end boarding door(s)
      ctx.fillStyle = '#e86420';
      ctx.fillRect(10, 14, 24, h - 24);
      if (isK3Std) ctx.fillRect(w - 34, 14, 24, h - 24);
    } else if (params.isDining) {
      ctx.fillStyle = '#ec7d00';
      ctx.fillRect(42, 84, w - 84, 15);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(42, 78, w - 84, 4);
    } else if (params.livery === 'vintage') {
      ctx.fillStyle = '#1e3a8a';
      ctx.fillRect(42, 82, w - 84, 14);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(42, 98, w - 84, 10);
    } else {
      ctx.fillStyle = '#005a9c';
      ctx.fillRect(42, 82, w - 84, 15);
      ctx.fillStyle = '#ec7d00';
      ctx.fillRect(42, 99, w - 84, 9);
    }

    // Crisp technical serial number stencil (no operator brand text!)
    ctx.fillStyle = isGen2SS ? '#f8fafc' : '#0f172a';
    ctx.font = signFont(12);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${params.code} · 0 24 01`, 64, 118);

    ctx.textAlign = 'right';
    ctx.fillStyle = isGen2SS ? '#e2e8f0' : isNewGenEcon ? '#9b1c63' : '#334155';
    ctx.font = labelFont(11);
    ctx.fillText('NUSANTARA RAIL', w - 64, 118);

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

/** Ballast, sleeper and rail looks that straight and curved tracks of a station share. */
export function getTrackMaterials(registry: AssetRegistry3D, corridorLen: number, isElevatedViaduct: boolean) {
  // Ballast bed: trapezoidal sloped crushed-andesite prism with diffuse + procedural tangent normal + packed ORM (AO/Roughness)
  const ballastTex = createBallastTexture(registry);
  const repeatZ = Math.max(1, Math.round(corridorLen / 3.6));
  const ballastPbr = createBallastPbrMaps(registry, repeatZ);
  if (ballastTex) {
    ballastTex.wrapS = THREE.ClampToEdgeWrapping;
    ballastTex.wrapT = THREE.RepeatWrapping;
    ballastTex.repeat.set(1, repeatZ);
  }
  const ballastMat = registry.getStdMaterial(
    isElevatedViaduct ? 'st:ballast-viaduct-v3' : 'st:ballast-tex-v3',
    {
      color: isElevatedViaduct ? '#cfd4dc' : '#d6dae0',
      ...(ballastTex ? { map: ballastTex } : {}),
      normalMap: ballastPbr.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: ballastPbr.ormMap,
      aoMap: ballastPbr.ormMap,
      aoMapIntensity: 0.92,
      roughness: 1.0,
      metalness: 0.04,
    }
  );
  ballastMat.userData.__wetSurface = true;
  ballastMat.userData.__baseRoughness = 1.0;

  // Prestressed concrete sleeper (trapezoidal tapered cross-section + weathered concrete PBR texture set)
  const sleeperGeo = registry.getGeometry('st:sleeper-trap', () => {
    const g = new THREE.BoxGeometry(2.26, 0.145, 0.26);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setZ(i, pos.getZ(i) * 0.76);
        pos.setX(i, pos.getX(i) * 0.95);
      }
    }
    g.computeVertexNormals();
    return g;
  });
  const sleeperTex = createConcreteSleeperTexture(registry);
  const sleeperPbr = createConcreteSleeperPbrMaps(registry);
  const sleeperMat = registry.getStdMaterial('st:sleeper-concrete-v3', {
    ...(sleeperTex ? { color: '#ffffff', map: sleeperTex } : { color: '#b4bbc4' }),
    normalMap: sleeperPbr.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: sleeperPbr.ormMap,
    aoMap: sleeperPbr.ormMap,
    aoMapIntensity: 0.82,
    roughness: 1.0,
    metalness: 0.06,
  });

  // 3-part Vignoles Rail Profile (Foot + Web + GLSL Anisotropic Polished Running Head)
  const railFootMat = registry.getStdMaterial('st:rail-foot', {
    color: '#5b4c42', // oxidized iron web/foot
    roughness: 0.68,
    metalness: 0.65,
  });
  const railHeadMat = registry.getMaterial('st:rail-head-glsl', () =>
    createAnisotropicRailShaderMaterial()
  );
  return { ballastMat, sleeperGeo, sleeperMat, railFootMat, railHeadMat };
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
    zCenter?: number;
    shaderMaterials?: THREE.ShaderMaterial[];
  }
): void {
  const { corridorLen, elevationY, isElevatedViaduct, zCenter = 0, shaderMaterials } = options;
  if (trackXPositions.length === 0) return;
  const railGauge = 1.067; // 1067 mm Cape Gauge

  const { ballastMat, sleeperGeo, sleeperMat, railFootMat, railHeadMat } = getTrackMaterials(
    registry,
    corridorLen,
    isElevatedViaduct
  );

  // Pandrol fastening clip / tie plate
  const clipGeo = registry.getBox(0.24, 0.055, 0.27);
  const clipMat = registry.getStdMaterial('st:pandrol-clip', {
    color: '#3f3b38',
    roughness: 0.65,
    metalness: 0.6,
  });

  if (shaderMaterials && !shaderMaterials.includes(railHeadMat)) {
    shaderMaterials.push(railHeadMat);
  }

  // Beveled trapezoidal ballast embankment profile (wider sloped shoulder base -> clean flat crown)
  const ballastGeo = registry.getGeometry(`st:ballast-prism:${corridorLen}`, () => {
    const g = new THREE.BoxGeometry(3.85, 0.2, corridorLen);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      if (pos.getY(i) > 0) {
        pos.setX(i, pos.getX(i) * 0.74); // Top crown ~2.85m, bottom sloped shoulder 3.85m
      }
    }
    g.computeVertexNormals();
    return g;
  });
  const footGeo = registry.getBox(0.13, 0.035, corridorLen);
  const webGeo = registry.getBox(0.045, 0.085, corridorLen);
  const headGeo = registry.getBox(0.075, 0.042, corridorLen);
  const guardRailGeo = registry.getBox(0.055, 0.09, corridorLen * 0.85);

  for (const tx of trackXPositions) {
    const ballast = new THREE.Mesh(ballastGeo, ballastMat);
    ballast.position.set(tx, elevationY + 0.06, zCenter);
    ballast.receiveShadow = true;
    root.add(ballast);

    for (const side of [-1, 1]) {
      const rx = tx + side * (railGauge / 2);

      const foot = new THREE.Mesh(footGeo, railFootMat);
      foot.position.set(rx, elevationY + 0.195, zCenter);
      root.add(foot);

      const web = new THREE.Mesh(webGeo, railFootMat);
      web.position.set(rx, elevationY + 0.24, zCenter);
      root.add(web);

      const head = new THREE.Mesh(headGeo, railHeadMat);
      head.position.set(rx, elevationY + 0.295, zCenter);
      root.add(head);

      // Inner safety guard rail (rel paksa) on elevated Gambir viaduct!
      if (isElevatedViaduct) {
        const guard = new THREE.Mesh(guardRailGeo, railFootMat);
        guard.position.set(tx + side * (railGauge / 2 - 0.17), elevationY + 0.25, zCenter);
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

  const sleeperTones = [
    new THREE.Color('#f7f8fa'), // Fresh precast concrete
    new THREE.Color('#eceef0'), // Normal aged concrete
    new THREE.Color('#e4e1da'), // Warm dust-weathered concrete
    new THREE.Color('#dfe4ea'), // Cool damp concrete
  ];
  const dummy = new THREE.Object3D();
  let sIdx = 0;
  let cIdx = 0;
  for (const tx of trackXPositions) {
    for (let i = 0; i < sleepersPerTrack; i++) {
      const z = zCenter - corridorLen / 2 + i * sleeperSpacing + 0.35;
      dummy.position.set(tx, elevationY + 0.138, z);
      dummy.updateMatrix();
      instSleepers.setMatrixAt(sIdx, dummy.matrix);
      instSleepers.setColorAt(sIdx, sleeperTones[(i * 7 + Math.abs(Math.round(tx * 3))) % sleeperTones.length]);
      sIdx++;

      for (const side of [-1, 1]) {
        dummy.position.set(tx + side * (railGauge / 2), elevationY + 0.205, z);
        dummy.updateMatrix();
        instClips.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
  }
  instSleepers.instanceMatrix.needsUpdate = true;
  if (instSleepers.instanceColor) instSleepers.instanceColor.needsUpdate = true;
  instClips.instanceMatrix.needsUpdate = true;
  root.add(instSleepers);
  root.add(instClips);
}
