import type { Graphics } from 'pixi.js';
import { geoToIso, type IsoPoint } from './isoProjection';

/**
 * Major rivers of Java as simplified [lat, lng] courses. Bridges are derived from where the rail
 * network crosses these map lines, so they are illustrative rather than surveyed positions.
 */
export const JAVA_RIVERS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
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

export const RIVER_WIDTH_WORLD = 2.2;

/** Extra deck on both banks, and the cap that keeps near-parallel crossings from growing endless. */
const BANK_OVERLAP_WORLD = 1.5;
const MAX_SPAN_WORLD = 9;

export interface RiverCrossing {
  x: number;
  y: number;
  /** Direction of the rail line at the crossing, in radians. */
  angle: number;
  /** Deck length in world pixels needed to reach both banks. */
  span: number;
}

let projectedRivers: IsoPoint[][] | null = null;

function getProjectedRivers(): IsoPoint[][] {
  projectedRivers ??= JAVA_RIVERS.map((river) => river.map(([lat, lng]) => geoToIso(lat, lng)));
  return projectedRivers;
}

/** Intersections of a rail polyline with river polylines, all in world coordinates. */
export function findRiverCrossings(
  rail: ReadonlyArray<IsoPoint>,
  rivers: ReadonlyArray<ReadonlyArray<IsoPoint>> = getProjectedRivers()
): RiverCrossing[] {
  const crossings: RiverCrossing[] = [];
  for (let i = 0; i < rail.length - 1; i++) {
    const a = rail[i];
    const rx = rail[i + 1].x - a.x;
    const ry = rail[i + 1].y - a.y;
    const railLength = Math.hypot(rx, ry);
    if (railLength === 0) continue;
    for (const river of rivers) {
      for (let j = 0; j < river.length - 1; j++) {
        const c = river[j];
        const sx = river[j + 1].x - c.x;
        const sy = river[j + 1].y - c.y;
        const cross = rx * sy - ry * sx;
        if (cross === 0) continue;
        const t = ((c.x - a.x) * sy - (c.y - a.y) * sx) / cross;
        const u = ((c.x - a.x) * ry - (c.y - a.y) * rx) / cross;
        // Half-open ranges count a crossing on a shared vertex once
        if (t < 0 || t >= 1 || u < 0 || u >= 1) continue;
        const sinAngle = Math.abs(cross) / (railLength * Math.hypot(sx, sy));
        crossings.push({
          x: a.x + rx * t,
          y: a.y + ry * t,
          angle: Math.atan2(ry, rx),
          span: Math.min(MAX_SPAN_WORLD, RIVER_WIDTH_WORLD / sinAngle + BANK_OVERLAP_WORLD * 2),
        });
      }
    }
  }
  return crossings;
}

const crossingCache = new WeakMap<ReadonlyArray<IsoPoint>, RiverCrossing[]>();

/** `findRiverCrossings` against Java's rivers, cached for as long as the rail polyline lives. */
export function getRiverCrossings(rail: ReadonlyArray<IsoPoint>): RiverCrossing[] {
  let crossings = crossingCache.get(rail);
  if (!crossings) {
    crossings = findRiverCrossings(rail);
    crossingCache.set(rail, crossings);
  }
  return crossings;
}

/** Draws a steel truss bridge seen from above; the track itself is drawn on top afterwards. */
export function drawRiverBridge(
  g: Graphics,
  crossing: RiverCrossing,
  trackWidth: number,
  invScale: number,
  isDark: boolean
): void {
  const length = Math.max(crossing.span, 13 * invScale);
  const halfLength = length / 2;
  const halfWidth = trackWidth * 0.95 + 0.9 * invScale;
  const cos = Math.cos(crossing.angle);
  const sin = Math.sin(crossing.angle);
  const px = (along: number, across: number) => crossing.x + along * cos - across * sin;
  const py = (along: number, across: number) => crossing.y + along * sin + across * cos;
  const quad = (from: number, to: number, half: number, dropY = 0) => [
    px(from, -half), py(from, -half) + dropY,
    px(to, -half), py(to, -half) + dropY,
    px(to, half), py(to, half) + dropY,
    px(from, half), py(from, half) + dropY,
  ];

  // Shadow on the water, then abutments, deck, side trusses with cross bracing
  g.poly(quad(-halfLength, halfLength, halfWidth, halfWidth * 0.55)).fill({
    color: 0x0b1622,
    alpha: isDark ? 0.45 : 0.24,
  });
  const abutment = length * 0.09;
  for (const side of [-1, 1]) {
    const edge = side * halfLength;
    g.poly(quad(edge - abutment, edge + abutment, halfWidth * 1.3)).fill(
      isDark ? 0x64748b : 0xa8a29e
    );
  }
  g.poly(quad(-halfLength, halfLength, halfWidth)).fill(isDark ? 0x334155 : 0xcbd5e1);

  const steel = isDark ? 0x94a3b8 : 0x475569;
  const chordWidth = Math.max(0.9 * invScale, halfWidth * 0.16);
  const panels = 4;
  for (const side of [-1, 1]) {
    g.moveTo(px(-halfLength, side * halfWidth), py(-halfLength, side * halfWidth))
      .lineTo(px(halfLength, side * halfWidth), py(halfLength, side * halfWidth));
  }
  g.stroke({ color: steel, width: chordWidth, cap: 'round' });
  for (let p = 0; p <= panels; p++) {
    const along = -halfLength + (length * p) / panels;
    g.moveTo(px(along, -halfWidth), py(along, -halfWidth))
      .lineTo(px(along, halfWidth), py(along, halfWidth));
  }
  g.stroke({ color: steel, width: chordWidth * 0.6, alpha: 0.8 });
}
