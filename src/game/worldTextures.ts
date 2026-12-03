import { Container, Graphics, Text, TextStyle } from 'pixi.js';
import { JAVA_ISLAND_POLYGON, JAVA_VOLCANOES, WORLD_HEIGHT, WORLD_WIDTH, geoToIso } from './isoProjection';
import type { Station } from '../sim/types';

// Provincial & regional cartographic boundaries across Pulau Jawa (clean dashed lines — ZERO cluttered roads!)
const PROVINCE_BORDERS: Array<Array<[number, number]>> = [
  // Banten / DKI – Jawa Barat
  [
    [-6.1, 106.66],
    [-6.32, 106.68],
    [-6.56, 106.45],
    [-6.95, 106.38],
  ],
  // Jawa Barat – Jawa Tengah (Sungai Citanduy / Losari)
  [
    [-6.78, 108.82],
    [-7.08, 108.79],
    [-7.35, 108.7],
    [-7.68, 108.78],
  ],
  // Jawa Tengah – DIY Yogyakarta
  [
    [-7.55, 110.42],
    [-7.74, 110.52],
    [-7.88, 110.72],
    [-8.14, 110.78],
  ],
  [
    [-7.55, 110.42],
    [-7.68, 110.16],
    [-7.92, 110.02],
  ],
  // Jawa Tengah – Jawa Timur (Ngawi / Pacitan)
  [
    [-6.72, 111.62],
    [-7.15, 111.55],
    [-7.44, 111.22],
    [-7.75, 111.18],
    [-8.22, 111.02],
  ],
];

// Iconic major rivers of Java (subtle blue cartographic accent)
const JAVA_RIVERS: Array<Array<[number, number]>> = [
  // Citarum
  [
    [-7.12, 107.68],
    [-6.95, 107.52],
    [-6.65, 107.38],
    [-6.32, 107.28],
    [-6.05, 107.02],
  ],
  // Cimanuk
  [
    [-7.25, 107.88],
    [-6.92, 108.08],
    [-6.55, 108.28],
    [-6.26, 108.34],
  ],
  // Serayu
  [
    [-7.24, 109.92],
    [-7.42, 109.52],
    [-7.55, 109.18],
    [-7.72, 109.12],
  ],
  // Bengawan Solo
  [
    [-7.95, 110.95],
    [-7.56, 110.85],
    [-7.35, 111.28],
    [-7.16, 111.62],
    [-7.14, 112.22],
    [-6.96, 112.56],
  ],
  // Brantas
  [
    [-7.85, 112.52],
    [-8.14, 112.35],
    [-7.82, 112.02],
    [-7.58, 112.14],
    [-7.46, 112.46],
    [-7.32, 112.78],
  ],
];

const URBAN_ZONES: Array<[number, number, number, number]> = [
  [-6.2, 106.86, 76, 42], // Jabodetabek
  [-6.91, 107.6, 52, 30], // Bandung Raya
  [-6.71, 108.55, 32, 20], // Cirebon
  [-6.98, 110.42, 48, 26], // Semarang
  [-7.78, 110.37, 44, 24], // Yogyakarta
  [-7.56, 110.82, 38, 22], // Solo
  [-7.28, 112.74, 66, 36], // Surabaya-Sidoarjo
  [-7.97, 112.64, 40, 22], // Malang
];

const REGION_WATERMARKS: Array<{ name: string; lat: number; lng: number }> = [
  { name: 'BANTEN', lat: -6.48, lng: 106.15 },
  { name: 'JAWA BARAT', lat: -7.12, lng: 107.18 },
  { name: 'JAWA TENGAH', lat: -7.28, lng: 109.92 },
  { name: 'JAWA TIMUR', lat: -7.82, lng: 112.02 },
  { name: 'TAPAL KUDA', lat: -8.02, lng: 113.68 },
];

/**
 * Builds an ultra-light, razor-sharp, infinite-zoom pure vector cartographic illustration of Pulau Jawa.
 * Focused strictly on coastlines, mountain ranges/volcanoes, rivers, provincial borders & regions —
 * ZERO external map tiles (never shows "Map data not available") and ZERO cluttered road networks!
 */
export function buildJavaTerrainLayer(theme: 'light' | 'dark' = 'light'): Container {
  const layer = new Container();
  const isDark = theme === 'dark';

  // 1. Serene Cartographic Ocean + subtle lat/lng graticule grid
  const sea = new Graphics();
  sea.rect(-1200, -900, WORLD_WIDTH + 2400, WORLD_HEIGHT + 1800).fill(isDark ? 0x0b1929 : 0xbcdcf2);
  for (let gx = 0; gx <= WORLD_WIDTH; gx += 260) {
    sea.moveTo(gx, -400).lineTo(gx, WORLD_HEIGHT + 400).stroke({
      color: isDark ? 0x132a42 : 0xa5cbe6,
      width: 0.9,
      alpha: 0.45,
    });
  }
  for (let gy = 0; gy <= WORLD_HEIGHT; gy += 260) {
    sea.moveTo(-400, gy).lineTo(WORLD_WIDTH + 400, gy).stroke({
      color: isDark ? 0x132a42 : 0xa5cbe6,
      width: 0.9,
      alpha: 0.45,
    });
  }
  layer.addChild(sea);

  const pts = JAVA_ISLAND_POLYGON.flatMap(([lat, lng]) => {
    const p = geoToIso(lat, lng);
    return [p.x, p.y];
  });

  // 2. Layered coastal bathymetry halo
  const coastHalo = new Graphics();
  coastHalo.poly(pts).stroke({
    color: isDark ? 0x132c47 : 0xd3e9f8,
    width: 34,
    alpha: 0.78,
    join: 'round',
  });
  coastHalo.poly(pts).stroke({
    color: isDark ? 0x193756 : 0xe4f3fc,
    width: 14,
    alpha: 0.7,
    join: 'round',
  });
  layer.addChild(coastHalo);

  // 3. Soft 2.5D island shelf edge
  const cliffPts = pts.map((v, idx) => (idx % 2 === 1 ? v + 7 : v));
  const shadow = new Graphics();
  shadow.poly(cliffPts).fill({ color: isDark ? 0x07111d : 0x7ba8c7, alpha: 0.45 });
  layer.addChild(shadow);

  // 4. Clean Warm Architectural Landmass
  const land = new Graphics();
  land.poly(pts).fill(isDark ? 0x162638 : 0xf4f2ea);
  land.poly(pts).stroke({ color: isDark ? 0x2c4a6b : 0xb8c2b4, width: 2.2, join: 'round' });
  layer.addChild(land);

  // 5. Lush Shaded Mountain Highlands & Volcanic Ridges
  const greens = new Graphics();
  const greenPatches: Array<[number, number, number, number]> = [
    [-6.78, 106.85, 110, 56],
    [-7.08, 107.75, 148, 66],
    [-7.18, 109.15, 128, 56],
    [-7.52, 110.45, 92, 46],
    [-7.65, 111.18, 82, 42],
    [-7.95, 112.92, 142, 60],
    [-8.12, 114.15, 102, 48],
  ];
  for (const [lat, lng, rx, ry] of greenPatches) {
    const p = geoToIso(lat, lng);
    greens.ellipse(p.x, p.y, rx, ry).fill({ color: isDark ? 0x16332f : 0xd6e8c8, alpha: 0.76 });
    greens.ellipse(p.x, p.y - 3, rx * 0.62, ry * 0.58).fill({
      color: isDark ? 0x1c423b : 0xc0dca9,
      alpha: 0.68,
    });
    greens.ellipse(p.x, p.y - 5, rx * 0.3, ry * 0.28).fill({
      color: isDark ? 0x245249 : 0xabcf8e,
      alpha: 0.55,
    });
  }
  layer.addChild(greens);

  // 6. Soft Urban Metropolitan Footprints
  const urban = new Graphics();
  for (const [lat, lng, rx, ry] of URBAN_ZONES) {
    const p = geoToIso(lat, lng);
    urban.ellipse(p.x, p.y, rx, ry).fill({ color: isDark ? 0x1e3247 : 0xe5e3da, alpha: 0.8 });
  }
  layer.addChild(urban);

  // 7. Gentle Blue Rivers of Java
  const rivers = new Graphics();
  for (const rPts of JAVA_RIVERS) {
    rPts.forEach(([lat, lng], idx) => {
      const p = geoToIso(lat, lng);
      if (idx === 0) rivers.moveTo(p.x, p.y);
      else rivers.lineTo(p.x, p.y);
    });
    rivers.stroke({
      color: isDark ? 0x1e4b75 : 0x8dc2e6,
      width: 2.2,
      alpha: 0.72,
      cap: 'round',
      join: 'round',
    });
  }
  layer.addChild(rivers);

  // 8. Clean Dashed Provincial / Regional Boundaries
  const borders = new Graphics();
  for (const bPts of PROVINCE_BORDERS) {
    for (let i = 0; i < bPts.length - 1; i++) {
      const a = geoToIso(bPts[i][0], bPts[i][1]);
      const b = geoToIso(bPts[i + 1][0], bPts[i + 1][1]);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(2, Math.floor(dist / 12));
      for (let s = 0; s < steps; s += 2) {
        const t0 = s / steps;
        const t1 = Math.min(1, (s + 1) / steps);
        borders
          .moveTo(a.x + (b.x - a.x) * t0, a.y + (b.y - a.y) * t0)
          .lineTo(a.x + (b.x - a.x) * t1, a.y + (b.y - a.y) * t1);
      }
    }
  }
  borders.stroke({
    color: isDark ? 0x47688a : 0x8a9488,
    width: 1.6,
    alpha: 0.72,
    cap: 'round',
  });
  layer.addChild(borders);

  // 9. Regional Cartographic Watermarks (Province Names)
  const regionStyle = new TextStyle({
    fontFamily: 'Outfit, sans-serif',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 5,
    fill: isDark ? 0x3a5a7c : 0x8a9685,
  });
  for (const reg of REGION_WATERMARKS) {
    const p = geoToIso(reg.lat, reg.lng);
    const rt = new Text({ text: reg.name, style: regionStyle, resolution: 2 });
    rt.anchor.set(0.5);
    rt.alpha = 0.6;
    rt.position.set(p.x, p.y);
    layer.addChild(rt);
  }

  // 10. Crisp 2-Tone Isometric Volcano Peaks + High-Res Labels
  const peaks = new Graphics();
  const peakStyle = new TextStyle({
    fontFamily: 'Outfit, sans-serif',
    fontSize: 10,
    fontWeight: '700',
    fill: isDark ? 0x6c8ba8 : 0x4d7c0f,
  });
  for (const v of JAVA_VOLCANOES) {
    const p = geoToIso(v.lat, v.lng);
    const r = 15 * v.scale;
    const h = 14 * v.scale;
    peaks.poly([p.x - r, p.y, p.x, p.y - h, p.x + 2, p.y + 2.5]).fill({
      color: isDark ? 0x274d42 : 0x8bb872,
      alpha: 0.85,
    });
    peaks.poly([p.x, p.y - h, p.x + r, p.y, p.x + 2, p.y + 2.5]).fill({
      color: isDark ? 0x1b3831 : 0x67944e,
      alpha: 0.85,
    });
    // Subtle sunlit summit cap
    peaks.poly([p.x - r * 0.25, p.y - h * 0.74, p.x, p.y - h, p.x + r * 0.25, p.y - h * 0.74]).fill({
      color: isDark ? 0x4b7768 : 0xeef5e6,
      alpha: 0.75,
    });
    const pt = new Text({ text: `▲ ${v.name}`, style: peakStyle, resolution: 2 });
    pt.anchor.set(0.5, 0);
    pt.alpha = 0.75;
    pt.position.set(p.x, p.y + 4);
    layer.addChild(pt);
  }
  layer.addChild(peaks);

  // 11. Clean Sea Cartographic Watermarks
  const seaLabelStyle = new TextStyle({
    fontFamily: 'Outfit, sans-serif',
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: 12,
    fill: isDark ? 0x1e3a5f : 0x5c96bd,
  });
  const northLabel = new Text({ text: 'LAUT JAWA', style: seaLabelStyle, resolution: 2 });
  northLabel.alpha = 0.45;
  northLabel.position.set(1450, 140);
  layer.addChild(northLabel);

  const southLabel = new Text({ text: 'SAMUDRA HINDIA', style: seaLabelStyle, resolution: 2 });
  southLabel.alpha = 0.45;
  southLabel.position.set(1300, 1420);
  layer.addChild(southLabel);

  return layer;
}

/**
 * Draws compact, zoom-invariant screen-space 2.5D Isometric Station Models
 * differentiated clearly by Station Class:
 * - 'besar'    : Grand 3-wing colonial heritage terminal + clock gable + depot silo
 * - 'menengah' : Medium heritage station hall + terracotta roof + platform awning
 * - 'kecil'    : Compact rural/heritage halt shelter + classic semaphore pole
 */
export function drawStationModelByClass(
  g: Graphics,
  station: Station,
  isNight: boolean
): void {
  const alpha = station.unlocked ? 1 : 0.58;
  const winColor = isNight && station.unlocked ? 0xfef08a : 0x1e293b;
  const roofColor =
    station.isHeritageInactive && !station.unlocked
      ? 0x78716c
      : station.unlocked
        ? 0xc2410c
        : 0x64748b;

  if (station.stationClass === 'besar') {
    // CLASS 1 — STASIUN BESAR (Grand Multi-Wing Heritage Terminal)
    // Ground plaza shadow
    g.roundRect(-22, -6, 44, 15, 6).fill({ color: 0x0f172a, alpha: 0.22 });
    // Arched platform canopy (back)
    g.roundRect(-20, -4, 40, 8, 2).fill({ color: station.unlocked ? 0x0f766e : 0x475569, alpha });
    // Left & right wings (cream masonry)
    g.roundRect(-18, -13, 36, 11, 2).fill({ color: 0xfef3c7, alpha });
    g.roundRect(-18, -13, 36, 11, 2).stroke({ color: 0x78716c, width: 1, alpha });
    // Side wing terracotta roofs
    g.poly([-20, -12, -13, -18, 13, -18, 20, -12]).fill({ color: roofColor, alpha });
    // Central grand hall & clock pediment
    g.roundRect(-7, -20, 14, 18, 1.5).fill({ color: 0xfffbeb, alpha });
    g.poly([-9, -19, 0, -26, 9, -19]).fill({ color: station.unlocked ? 0xd97706 : 0x475569, alpha });
    // Clock circle on pediment
    g.circle(0, -15.5, 2.2).fill({ color: 0xfef08a, alpha });
    // Arched windows
    for (const wx of [-14, -10, 8, 12]) {
      g.rect(wx, -9.5, 2.4, 4).fill({ color: winColor, alpha });
    }
    g.rect(-2, -10, 4, 6).fill({ color: winColor, alpha });
    // Depot Fuel Silo beside major hub
    if (station.hasDepot && station.unlocked) {
      g.roundRect(19, -14, 7, 11, 3).fill(0xe2e8f0);
      g.rect(19, -9.5, 7, 2.5).fill(0xf97316);
      g.roundRect(19, -14, 7, 11, 3).stroke({ color: 0x475569, width: 1 });
    }
    return;
  }

  if (station.stationClass === 'menengah') {
    // CLASS 2 — STASIUN MENENGAH (Classic Regional Heritage Building)
    g.roundRect(-15, -5, 30, 11, 5).fill({ color: 0x0f172a, alpha: 0.2 });
    // Platform awning
    g.roundRect(-14, -3, 28, 6, 1.5).fill({ color: station.unlocked ? 0x0369a1 : 0x475569, alpha });
    // Main rectangular cream walls
    g.roundRect(-11, -12, 22, 10, 1.5).fill({ color: 0xfef3c7, alpha });
    g.roundRect(-11, -12, 22, 10, 1.5).stroke({ color: 0x78716c, width: 1, alpha });
    // Pitched hipped terracotta roof
    g.poly([-13, -11, -7, -18, 7, -18, 13, -11]).fill({ color: roofColor, alpha });
    // 3 windows
    for (const wx of [-7.5, -1.5, 4.5]) {
      g.rect(wx, -8.5, 3, 4).fill({ color: winColor, alpha });
    }
    return;
  }

  // CLASS 3 — STASIUN KECIL / HERITAGE HALT (Compact Shelter + Semaphore Signal)
  g.roundRect(-10, -4, 20, 8, 4).fill({ color: 0x0f172a, alpha: 0.18 });
  // Small concrete platform
  g.roundRect(-9, -2, 18, 4.5, 1).fill({ color: 0xcbd5e1, alpha });
  // Compact cream shelter hut
  g.roundRect(-6.5, -9, 13, 7.5, 1).fill({ color: 0xfef3c7, alpha });
  g.roundRect(-6.5, -9, 13, 7.5, 1).stroke({ color: 0x78716c, width: 0.9, alpha });
  // Small gable roof
  g.poly([-8, -8.5, 0, -14, 8, -8.5]).fill({ color: roofColor, alpha });
  // Single doorway/window
  g.rect(-1.8, -6.5, 3.6, 4.2).fill({ color: winColor, alpha });
  // Classic mechanical semaphore signal mast on right side
  g.rect(8, -14, 1.3, 13).fill({ color: 0x334155, alpha });
  g.rect(8, -13.5, 4.5, 2).fill({ color: station.unlocked ? 0xef4444 : 0x94a3b8, alpha });
}
