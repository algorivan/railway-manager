import { useEffect, useRef } from 'react';

export type DioramaTheme = 'dusk' | 'morning' | 'night';

interface MainMenuDioramaCanvasProps {
  theme: DioramaTheme;
  paused?: boolean;
}

interface Palette {
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  celestialColor: string;
  celestialGlow: string;
  cloudColor: string;
  farMountain: string;
  midMountain: string;
  nearHill: string;
  citySilhouette: string;
  cityWindow: string;
  waterTop: string;
  waterBottom: string;
  bridgeSteel: string;
  bridgeDark: string;
  viaductConcrete: string;
  ballast: string;
  railSheen: string;
  canopyTop: string;
  canopyGlow: string;
  catenaryColor: string;
  headlightAlpha: number;
  windowGlowAlpha: number;
  starAlpha: number;
}

const PALETTES: Record<DioramaTheme, Palette> = {
  dusk: {
    skyTop: '#0b1e3d',
    skyMid: '#1f3f72',
    skyHorizon: '#f2994a',
    celestialColor: '#ffe8b6',
    celestialGlow: 'rgba(255, 179, 71, 0.45)',
    cloudColor: 'rgba(255, 214, 170, 0.18)',
    farMountain: '#24345a',
    midMountain: '#1b2b4a',
    nearHill: '#13223b',
    citySilhouette: '#0f1d34',
    cityWindow: 'rgba(255, 210, 125, 0.72)',
    waterTop: '#1d3257',
    waterBottom: '#0d192f',
    bridgeSteel: '#334c70',
    bridgeDark: '#1c2b44',
    viaductConcrete: '#2a3952',
    ballast: '#363b47',
    railSheen: '#d6e3f5',
    canopyTop: '#1c3357',
    canopyGlow: 'rgba(255, 198, 108, 0.42)',
    catenaryColor: 'rgba(186, 206, 232, 0.34)',
    headlightAlpha: 0.42,
    windowGlowAlpha: 0.92,
    starAlpha: 0.32,
  },
  morning: {
    skyTop: '#0d4e8c',
    skyMid: '#3b88c9',
    skyHorizon: '#fde3ba',
    celestialColor: '#fff7d6',
    celestialGlow: 'rgba(255, 240, 196, 0.55)',
    cloudColor: 'rgba(255, 255, 255, 0.44)',
    farMountain: '#4d739e',
    midMountain: '#365c85',
    nearHill: '#254a67',
    citySilhouette: '#26435e',
    cityWindow: 'rgba(255, 248, 224, 0.35)',
    waterTop: '#4c88bc',
    waterBottom: '#23517d',
    bridgeSteel: '#476582',
    bridgeDark: '#2a4159',
    viaductConcrete: '#6b7d90',
    ballast: '#565d68',
    railSheen: '#f1f5f9',
    canopyTop: '#244b73',
    canopyGlow: 'rgba(255, 232, 178, 0.2)',
    catenaryColor: 'rgba(30, 58, 95, 0.32)',
    headlightAlpha: 0.16,
    windowGlowAlpha: 0.32,
    starAlpha: 0,
  },
  night: {
    skyTop: '#040915',
    skyMid: '#0b1730',
    skyHorizon: '#162b4d',
    celestialColor: '#e2ecff',
    celestialGlow: 'rgba(147, 197, 253, 0.28)',
    cloudColor: 'rgba(148, 163, 184, 0.08)',
    farMountain: '#0d1a33',
    midMountain: '#091429',
    nearHill: '#070f20',
    citySilhouette: '#050c19',
    cityWindow: 'rgba(251, 191, 36, 0.85)',
    waterTop: '#0b1830',
    waterBottom: '#040915',
    bridgeSteel: '#243652',
    bridgeDark: '#121d30',
    viaductConcrete: '#1a2538',
    ballast: '#1e2430',
    railSheen: '#93c5fd',
    canopyTop: '#101d34',
    canopyGlow: 'rgba(251, 191, 36, 0.56)',
    catenaryColor: 'rgba(148, 163, 184, 0.24)',
    headlightAlpha: 0.62,
    windowGlowAlpha: 0.98,
    starAlpha: 0.85,
  },
};

const STARS = Array.from({ length: 48 }, (_, i) => ({
  x: ((i * 73.13) % 100) / 100,
  y: ((i * 29.71) % 44) / 100,
  r: 0.7 + (i % 3) * 0.45,
  phase: i * 1.17,
}));

const CLOUDS = [
  { x: 0.12, y: 0.16, w: 0.18, h: 0.026, speed: 0.0045 },
  { x: 0.48, y: 0.11, w: 0.22, h: 0.032, speed: 0.0032 },
  { x: 0.78, y: 0.21, w: 0.16, h: 0.022, speed: 0.0055 },
  { x: 0.3, y: 0.26, w: 0.14, h: 0.019, speed: 0.0038 },
];

const CITY_BUILDINGS = Array.from({ length: 24 }, (_, i) => ({
  xFrac: 0.28 + i * 0.031,
  wFrac: 0.014 + ((i * 19) % 14) * 0.001,
  hFrac: 0.045 + ((i * 37) % 19) * 0.006,
  seed: i * 17 + 5,
}));

export function MainMenuDioramaCanvas({ theme, paused = false }: MainMenuDioramaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef<DioramaTheme>(theme);
  themeRef.current = theme;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let lastTs = performance.now();
    let elapsedSec = 6.5; // Start with both trains gracefully visible in frame!
    let width = 1280;
    let height = 720;

    const resize = () => {
      const parent = canvas.parentElement;
      const w = parent ? parent.clientWidth : window.innerWidth;
      const h = parent ? parent.clientHeight : window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(320, w);
      height = Math.max(240, h);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const drawMountainLayer = (
      baseY: number,
      peaks: Array<[number, number]>,
      fill: string
    ) => {
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(0, baseY);
      for (let i = 0; i < peaks.length; i++) {
        const [px, py] = peaks[i];
        const prev = i === 0 ? [0, baseY] : peaks[i - 1];
        const cx = ((prev[0] + px) * 0.5) * width;
        const cy = (prev[1] + py) * 0.5;
        ctx.quadraticCurveTo(prev[0] * width, prev[1], cx, cy);
      }
      const last = peaks[peaks.length - 1];
      ctx.lineTo(last[0] * width, last[1]);
      ctx.lineTo(width, baseY + 12);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };

    const drawSignalMast = (
      sx: number,
      trackY: number,
      aspect: 'green' | 'yellow' | 'red',
      scale: number
    ) => {
      const mastH = 34 * scale;
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      ctx.beginPath();
      ctx.moveTo(sx, trackY + 2);
      ctx.lineTo(sx, trackY - mastH);
      ctx.stroke();

      // Signal head housing
      const headW = 7 * scale;
      const headH = 16 * scale;
      const hx = sx - headW * 0.5;
      const hy = trackY - mastH - headH * 0.4;
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(hx, hy, headW, headH, 3 * scale);
      ctx.fill();
      ctx.stroke();

      const lampColor =
        aspect === 'red' ? '#ef4444' : aspect === 'yellow' ? '#f59e0b' : '#22c55e';
      const lampY =
        aspect === 'red'
          ? hy + headH * 0.24
          : aspect === 'yellow'
            ? hy + headH * 0.52
            : hy + headH * 0.78;

      // Soft glow
      const glow = ctx.createRadialGradient(sx, lampY, 0.5, sx, lampY, 13 * scale);
      glow.addColorStop(0, lampColor);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, lampY, 13 * scale, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, lampY, 1.8 * scale, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawKajjConsist = (
      headX: number,
      railY: number,
      scale: number,
      pal: Palette
    ) => {
      const locoW = 64 * scale;
      const locoH = 21 * scale;
      const carW = 68 * scale;
      const carH = 20 * scale;
      const gap = 4 * scale;
      const bodyBottom = railY - 4 * scale;

      // Headlight beam (moving right -> +X)
      if (pal.headlightAlpha > 0.05) {
        const beamLen = 145 * scale;
        const beamGrad = ctx.createLinearGradient(headX, bodyBottom - 8 * scale, headX + beamLen, bodyBottom - 4 * scale);
        beamGrad.addColorStop(0, `rgba(255, 246, 210, ${pal.headlightAlpha})`);
        beamGrad.addColorStop(1, 'rgba(255, 246, 210, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(headX - 2 * scale, bodyBottom - 11 * scale);
        ctx.lineTo(headX + beamLen, bodyBottom - 26 * scale);
        ctx.lineTo(headX + beamLen, bodyBottom + 10 * scale);
        ctx.lineTo(headX - 2 * scale, bodyBottom - 6 * scale);
        ctx.closePath();
        ctx.fill();
      }

      // 5 Executive K1 / Dining carriages trailing behind CC206
      for (let i = 0; i < 5; i++) {
        const cx = headX - locoW - gap - i * (carW + gap) - carW;
        if (cx + carW < -40 || cx > width + 40) continue;

        // Underframe & bogies
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx + 6 * scale, bodyBottom - 1, carW - 12 * scale, 4 * scale);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(cx + 8 * scale, bodyBottom + 1 * scale, 14 * scale, 3.5 * scale);
        ctx.fillRect(cx + carW - 22 * scale, bodyBottom + 1 * scale, 14 * scale, 3.5 * scale);

        // Stainless / White KAI executive shell
        const isDining = i === 2;
        ctx.fillStyle = '#f1f5f9';
        ctx.beginPath();
        ctx.roundRect(cx, bodyBottom - carH, carW, carH, [4 * scale, 4 * scale, 1, 1]);
        ctx.fill();

        // Roof + AC pods
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx + 3 * scale, bodyBottom - carH - 2 * scale, carW - 6 * scale, 2.5 * scale);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(cx + carW * 0.25, bodyBottom - carH - 4 * scale, 14 * scale, 2.2 * scale);
        ctx.fillRect(cx + carW * 0.62, bodyBottom - carH - 4 * scale, 12 * scale, 2.2 * scale);

        // Signature KAI blue & orange lower livery stripes
        ctx.fillStyle = '#005a9c';
        ctx.fillRect(cx, bodyBottom - 5.5 * scale, carW, 3.2 * scale);
        ctx.fillStyle = isDining ? '#dc2626' : '#ec7d00';
        ctx.fillRect(cx, bodyBottom - 7.6 * scale, carW, 2.1 * scale);

        // Illuminated panoramic windows
        const winCount = 7;
        const winW = 6.2 * scale;
        const winH = 6.2 * scale;
        const winStart = cx + 6 * scale;
        const winStep = (carW - 12 * scale) / winCount;
        for (let w = 0; w < winCount; w++) {
          ctx.fillStyle =
            pal.windowGlowAlpha > 0.5
              ? `rgba(255, 224, 148, ${pal.windowGlowAlpha})`
              : '#1e3a5f';
          ctx.fillRect(winStart + w * winStep, bodyBottom - carH + 4.5 * scale, winW, winH);
        }

        // Gangway bellows
        ctx.fillStyle = '#334155';
        ctx.fillRect(cx + carW, bodyBottom - carH + 3 * scale, gap + 0.5, carH - 5 * scale);
      }

      // Lead Locomotive CC 206 (sloped twin-cab silhouette)
      const lx = headX - locoW;
      if (lx + locoW >= -60 && lx <= width + 60) {
        // Underframe & 2x Co-Co bogies
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(lx + 4 * scale, bodyBottom - 1, locoW - 8 * scale, 4.5 * scale);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(lx + 7 * scale, bodyBottom + 1 * scale, 18 * scale, 4 * scale);
        ctx.fillRect(lx + locoW - 25 * scale, bodyBottom + 1 * scale, 18 * scale, 4 * scale);

        // Body shell with angled CC206 nose
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.moveTo(lx + 2 * scale, bodyBottom);
        ctx.lineTo(lx + 2 * scale, bodyBottom - locoH + 3 * scale);
        ctx.lineTo(lx + 6 * scale, bodyBottom - locoH);
        ctx.lineTo(lx + locoW - 10 * scale, bodyBottom - locoH);
        ctx.lineTo(lx + locoW - 2 * scale, bodyBottom - locoH + 7 * scale);
        ctx.lineTo(lx + locoW, bodyBottom);
        ctx.closePath();
        ctx.fill();

        // Orange & cobalt diagonal KAI stripes
        ctx.fillStyle = '#005a9c';
        ctx.fillRect(lx + 2 * scale, bodyBottom - 6 * scale, locoW - 2 * scale, 3.6 * scale);
        ctx.fillStyle = '#ec7d00';
        ctx.beginPath();
        ctx.moveTo(lx + 2 * scale, bodyBottom - 8.5 * scale);
        ctx.lineTo(lx + locoW - 14 * scale, bodyBottom - 8.5 * scale);
        ctx.lineTo(lx + locoW - 4 * scale, bodyBottom - 12 * scale);
        ctx.lineTo(lx + locoW - 2 * scale, bodyBottom - 6 * scale);
        ctx.lineTo(lx + 2 * scale, bodyBottom - 6 * scale);
        ctx.closePath();
        ctx.fill();

        // Cab windshield
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(lx + locoW - 16 * scale, bodyBottom - locoH + 2.5 * scale);
        ctx.lineTo(lx + locoW - 9 * scale, bodyBottom - locoH + 2.5 * scale);
        ctx.lineTo(lx + locoW - 4 * scale, bodyBottom - locoH + 8.5 * scale);
        ctx.lineTo(lx + locoW - 16 * scale, bodyBottom - locoH + 8.5 * scale);
        ctx.closePath();
        ctx.fill();

        // Headlight lens
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(lx + locoW - 2.5 * scale, bodyBottom - 9.2 * scale, 2.2 * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawKrlConsist = (
      headX: number,
      railY: number,
      scale: number,
      pal: Palette,
      timeSec: number
    ) => {
      // Moving LEFT (-X) on upper/background track
      const carW = 54 * scale;
      const carH = 16.5 * scale;
      const gap = 3 * scale;
      const bodyBottom = railY - 3 * scale;

      if (pal.headlightAlpha > 0.05) {
        const beamLen = 96 * scale;
        const beamGrad = ctx.createLinearGradient(headX, bodyBottom - 6 * scale, headX - beamLen, bodyBottom - 4 * scale);
        beamGrad.addColorStop(0, `rgba(224, 242, 254, ${pal.headlightAlpha * 0.85})`);
        beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(headX, bodyBottom - 9 * scale);
        ctx.lineTo(headX - beamLen, bodyBottom - 20 * scale);
        ctx.lineTo(headX - beamLen, bodyBottom + 6 * scale);
        ctx.lineTo(headX, bodyBottom - 5 * scale);
        ctx.closePath();
        ctx.fill();
      }

      for (let i = 0; i < 6; i++) {
        const cx = headX + i * (carW + gap);
        if (cx + carW < -40 || cx > width + 40) continue;

        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx + 4 * scale, bodyBottom - 1, carW - 8 * scale, 3 * scale);

        // Silver Commuter Line body
        ctx.fillStyle = '#e2e8f0';
        ctx.beginPath();
        ctx.roundRect(cx, bodyBottom - carH, carW, carH, [3 * scale, 3 * scale, 1, 1]);
        ctx.fill();

        // Red & yellow Commuter Line stripe
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(cx, bodyBottom - 5.2 * scale, carW, 2.6 * scale);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(cx, bodyBottom - 6.6 * scale, carW, 1.4 * scale);

        // Front red face on lead cab
        if (i === 0) {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(cx, bodyBottom - carH + 1, 5 * scale, carH - 2);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(cx + 0.5, bodyBottom - 7.5 * scale, 2.2 * scale, 2.2 * scale);
        }

        // Windows
        for (let w = 0; w < 5; w++) {
          ctx.fillStyle =
            pal.windowGlowAlpha > 0.5
              ? `rgba(224, 242, 254, ${pal.windowGlowAlpha * 0.85})`
              : '#334155';
          ctx.fillRect(cx + 7 * scale + w * 8.6 * scale, bodyBottom - carH + 3.5 * scale, 6.2 * scale, 5.2 * scale);
        }

        // Pantograph on cars 1 and 4 touching overhead wire
        if (i === 1 || i === 4) {
          const px = cx + carW * 0.5;
          const py = bodyBottom - carH;
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px - 5 * scale, py);
          ctx.lineTo(px + 3 * scale, py - 7 * scale);
          ctx.lineTo(px - 2 * scale, py - 13 * scale);
          ctx.stroke();

          // Occasional tiny electric pantograph arc
          if (pal.starAlpha > 0.2 && Math.sin(timeSec * 19 + i * 7) > 0.96) {
            ctx.fillStyle = '#7dd3fc';
            ctx.beginPath();
            ctx.arc(px - 2 * scale, py - 13 * scale, 3.2 * scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    };

    const render = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTs) / 1000));
      lastTs = now;
      if (!paused && !prefersReducedMotion && !document.hidden) {
        elapsedSec += dt;
      }

      const pal = PALETTES[themeRef.current];
      const isCompact = width < 820;
      const scale = isCompact ? Math.max(0.68, width / 920) : Math.min(1.18, Math.max(0.86, width / 1280));
      const horizonY = height * (isCompact ? 0.56 : 0.62);

      // 1. Sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY);
      skyGrad.addColorStop(0, pal.skyTop);
      skyGrad.addColorStop(0.58, pal.skyMid);
      skyGrad.addColorStop(1, pal.skyHorizon);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // 2. Stars (dusk & night)
      if (pal.starAlpha > 0) {
        for (const st of STARS) {
          const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 1.6 + st.phase);
          ctx.fillStyle = `rgba(241, 245, 249, ${pal.starAlpha * twinkle})`;
          ctx.beginPath();
          ctx.arc(st.x * width, st.y * height, st.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 3. Sun / Moon disc on right-upper focus zone
      const sunX = width * (isCompact ? 0.74 : 0.76);
      const sunY = height * (isCompact ? 0.22 : 0.28);
      const sunGlowR = 135 * scale;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 8 * scale, sunX, sunY, sunGlowR);
      sunGlow.addColorStop(0, pal.celestialGlow);
      sunGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, sunGlowR, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.celestialColor;
      ctx.beginPath();
      ctx.arc(sunX, sunY, (themeRef.current === 'night' ? 18 : 26) * scale, 0, Math.PI * 2);
      ctx.fill();

      // 4. Slow drifting atmospheric clouds
      ctx.fillStyle = pal.cloudColor;
      for (const cl of CLOUDS) {
        const cx = (((cl.x + elapsedSec * cl.speed) % 1.3) - 0.15) * width;
        const cy = cl.y * height;
        const cw = cl.w * width;
        const ch = cl.h * height;
        ctx.beginPath();
        ctx.roundRect(cx, cy, cw, ch, ch);
        ctx.fill();
      }

      // 5. Layered Javanese Volcanoes & Parahyangan Hills
      drawMountainLayer(
        horizonY - 12 * scale,
        [
          [0.08, horizonY - 52 * scale],
          [0.24, horizonY - 28 * scale],
          [0.44, horizonY - 96 * scale],
          [0.62, horizonY - 46 * scale],
          [0.80, horizonY - 126 * scale],
          [0.94, horizonY - 62 * scale],
        ],
        pal.farMountain
      );
      drawMountainLayer(
        horizonY + 4 * scale,
        [
          [0.14, horizonY - 38 * scale],
          [0.36, horizonY - 62 * scale],
          [0.54, horizonY - 24 * scale],
          [0.72, horizonY - 76 * scale],
          [0.90, horizonY - 34 * scale],
        ],
        pal.midMountain
      );

      // 6. Distant city skyline & warm lit windows
      ctx.fillStyle = pal.citySilhouette;
      for (const b of CITY_BUILDINGS) {
        const bx = b.xFrac * width;
        const bw = b.wFrac * width;
        const bh = b.hFrac * height;
        const by = horizonY + 8 * scale - bh;
        ctx.fillRect(bx, by, bw, bh + 20);
        // Subtle lit building windows
        ctx.fillStyle = pal.cityWindow;
        for (let wy = by + 5; wy < horizonY - 2; wy += 6) {
          for (let wx = bx + 3; wx < bx + bw - 3; wx += 5) {
            if (((Math.floor(wx + wy + b.seed) * 13) % 7) < 3) {
              ctx.fillRect(wx, wy, 2, 2.5);
            }
          }
        }
        ctx.fillStyle = pal.citySilhouette;
      }

      // 7. River / Valley Water Plane below horizon
      const waterGrad = ctx.createLinearGradient(0, horizonY, 0, height);
      waterGrad.addColorStop(0, pal.waterTop);
      waterGrad.addColorStop(1, pal.waterBottom);
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, horizonY + 8 * scale, width, height - horizonY);

      // Shimmering sun/moon reflection ripples on the river
      ctx.fillStyle = pal.celestialGlow;
      for (let r = 0; r < 9; r++) {
        const ry = horizonY + 18 * scale + r * 14 * scale;
        const rw = (72 - r * 5) * scale + Math.sin(elapsedSec * 2 + r) * 8;
        ctx.globalAlpha = Math.max(0.06, 0.28 - r * 0.025);
        ctx.fillRect(sunX - rw * 0.5, ry, rw, 2.2 * scale);
      }
      ctx.globalAlpha = 1;

      // 8. Elevated Indonesian Railway Station Canopy Silhouette (Right-Midground)
      const bgTrackY = height * (isCompact ? 0.66 : 0.70);
      const fgTrackY = height * (isCompact ? 0.77 : 0.81);

      const stX = width * (isCompact ? 0.54 : 0.63);
      const stW = width * (isCompact ? 0.42 : 0.31);
      const canopyY = bgTrackY - 40 * scale;

      // Platform warm glow beneath canopy
      const canopyGlow = ctx.createRadialGradient(
        stX + stW * 0.5,
        bgTrackY - 12 * scale,
        8,
        stX + stW * 0.5,
        bgTrackY - 12 * scale,
        stW * 0.65
      );
      canopyGlow.addColorStop(0, pal.canopyGlow);
      canopyGlow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = canopyGlow;
      ctx.fillRect(stX - 24, canopyY - 12, stW + 48, 70 * scale);

      // Arched Stasiun Besar canopy roof
      ctx.fillStyle = pal.canopyTop;
      ctx.beginPath();
      ctx.moveTo(stX, canopyY + 12 * scale);
      ctx.quadraticCurveTo(stX + stW * 0.5, canopyY - 14 * scale, stX + stW, canopyY + 12 * scale);
      ctx.lineTo(stX + stW - 6 * scale, canopyY + 17 * scale);
      ctx.lineTo(stX + 6 * scale, canopyY + 17 * scale);
      ctx.closePath();
      ctx.fill();

      // Canopy accent strip (KAI orange) + support columns + warm platform lamps
      ctx.fillStyle = '#ec7d00';
      ctx.fillRect(stX + 8 * scale, canopyY + 14 * scale, stW - 16 * scale, 2.5 * scale);
      const colCount = 5;
      for (let c = 0; c <= colCount; c++) {
        const px = stX + 14 * scale + (c / colCount) * (stW - 28 * scale);
        ctx.fillStyle = pal.bridgeDark;
        ctx.fillRect(px - 1.5, canopyY + 16 * scale, 3 * scale, bgTrackY - canopyY - 14 * scale);
        if (c < colCount) {
          const lx = px + (stW - 28 * scale) / (colCount * 2);
          ctx.fillStyle = '#fde68a';
          ctx.beginPath();
          ctx.arc(lx, canopyY + 20 * scale, 2.4 * scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 9. Background Track (KRL Commuter Viaduct + LAA Catenary)
      ctx.fillStyle = pal.viaductConcrete;
      ctx.fillRect(0, bgTrackY, width, 11 * scale);
      // Viaduct piers
      const bgPierStep = 96 * scale;
      for (let px = 30; px < width; px += bgPierStep) {
        ctx.fillStyle = pal.bridgeDark;
        ctx.fillRect(px, bgTrackY + 10 * scale, 11 * scale, height - bgTrackY);
      }

      // LAA overhead catenary poles & sagging wire
      ctx.strokeStyle = pal.catenaryColor;
      ctx.lineWidth = 1.1;
      const poleStep = 130 * scale;
      ctx.beginPath();
      for (let px = -20; px < width + poleStep; px += poleStep) {
        // Pole
        ctx.moveTo(px, bgTrackY);
        ctx.lineTo(px, bgTrackY - 34 * scale);
        ctx.lineTo(px + 10 * scale, bgTrackY - 30 * scale);
        // Catenary wire span
        ctx.moveTo(px, bgTrackY - 30 * scale);
        ctx.quadraticCurveTo(px + poleStep * 0.5, bgTrackY - 24 * scale, px + poleStep, bgTrackY - 30 * scale);
      }
      ctx.stroke();

      // Animate KRL Commuter (Right -> Left)
      const krlCycleW = width + 520 * scale;
      const krlHeadX = width + 180 * scale - ((elapsedSec * 72 * scale) % krlCycleW);
      drawKrlConsist(krlHeadX, bgTrackY, scale, pal, elapsedSec);

      // 10. Foreground Iconic Steel Arch Truss Bridge (Cikubang/Parahyangan vibe) + Viaduct Deck
      const bridgeStart = width * 0.36;
      const bridgeSpan = width * 0.28;
      const bridgeTopY = fgTrackY - 46 * scale;

      ctx.strokeStyle = pal.bridgeSteel;
      ctx.lineWidth = Math.max(2, 2.8 * scale);
      // Top chord arch
      ctx.beginPath();
      ctx.moveTo(bridgeStart, fgTrackY);
      ctx.lineTo(bridgeStart + bridgeSpan * 0.14, bridgeTopY);
      ctx.lineTo(bridgeStart + bridgeSpan * 0.86, bridgeTopY);
      ctx.lineTo(bridgeStart + bridgeSpan, fgTrackY);
      ctx.stroke();

      // Warren truss diagonals
      const trussBays = 6;
      ctx.lineWidth = Math.max(1.2, 1.8 * scale);
      ctx.beginPath();
      for (let b = 0; b < trussBays; b++) {
        const x0 = bridgeStart + (b / trussBays) * bridgeSpan;
        const x1 = bridgeStart + ((b + 1) / trussBays) * bridgeSpan;
        const xm = (x0 + x1) * 0.5;
        const yTop = b === 0 || b === trussBays - 1 ? bridgeTopY + 8 * scale : bridgeTopY;
        ctx.moveTo(x0, fgTrackY);
        ctx.lineTo(xm, yTop);
        ctx.lineTo(x1, fgTrackY);
      }
      ctx.stroke();

      // Foreground Deck, Ballast, Sleepers & Gleaming Rails
      ctx.fillStyle = pal.viaductConcrete;
      ctx.fillRect(0, fgTrackY + 2 * scale, width, 16 * scale);
      ctx.fillStyle = pal.ballast;
      ctx.fillRect(0, fgTrackY - 1.5 * scale, width, 5 * scale);
      ctx.fillStyle = pal.railSheen;
      ctx.fillRect(0, fgTrackY - 2.5 * scale, width, 1.8 * scale);

      // Foreground bridge stone/concrete piers
      const fgPierStep = 148 * scale;
      for (let px = 48; px < width; px += fgPierStep) {
        ctx.fillStyle = pal.bridgeDark;
        ctx.fillRect(px, fgTrackY + 17 * scale, 18 * scale, height - fgTrackY);
        ctx.fillStyle = pal.bridgeSteel;
        ctx.fillRect(px - 3 * scale, fgTrackY + 15 * scale, 24 * scale, 5 * scale);
      }

      // Animate KA Argo Eksekutif CC 206 (Left -> Right)
      const kajjCycleW = width + 660 * scale;
      const kajjHeadX = ((elapsedSec * 96 * scale + 380 * scale) % kajjCycleW) - 120 * scale;
      const kajjTailX = kajjHeadX - 440 * scale;

      // Dynamic PPKA 3-Aspect Signal at Right Approach (turns Red -> Yellow -> Green automatically!)
      const sigX = width * (isCompact ? 0.84 : 0.74);
      let sigAspect: 'green' | 'yellow' | 'red' = 'green';
      if (kajjHeadX >= sigX && kajjTailX <= sigX + 90 * scale) {
        sigAspect = 'red';
      } else if (kajjTailX > sigX + 90 * scale && kajjTailX <= sigX + 260 * scale) {
        sigAspect = 'yellow';
      }
      drawSignalMast(sigX, fgTrackY - 1, sigAspect, scale);

      drawKajjConsist(kajjHeadX, fgTrackY - 1, scale, pal);

      // Foreground dark embankment strip at very bottom for grounding
      const groundGrad = ctx.createLinearGradient(0, fgTrackY + 38 * scale, 0, height);
      groundGrad.addColorStop(0, 'rgba(6, 13, 27, 0)');
      groundGrad.addColorStop(1, 'rgba(6, 13, 27, 0.72)');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, fgTrackY + 38 * scale, width, height - fgTrackY);

      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [paused]);

  return (
    <canvas
      ref={canvasRef}
      className="mm-diorama-canvas"
      aria-hidden="true"
    />
  );
}
