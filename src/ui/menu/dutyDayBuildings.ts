import { DUTY_PALETTES, type DioramaTheme } from './dutyDayPalettes';

/**
 * The depot, the front of Malang station and the footbridge hall of Bandung station.
 *
 * Each one is painted once onto its own transparent canvas in metres (x to the right, y down,
 * 0 at rail level) and then only copied every frame. `back` goes behind the train, `front`
 * covers it, so the train really disappears into the building.
 */
export type BuildingId = 'depotBack' | 'depotFront' | 'malangFront' | 'bandungBack' | 'bandungFront';

type Ctx = CanvasRenderingContext2D;
type Pt = readonly [number, number];

interface BuildingSpec {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Daylight colours. The theme tint is laid over this afterwards. */
  body: (ctx: Ctx) => void;
  /** Lamps, lit windows and lettering that must stay bright at night. `glow` is 0..1. */
  lights: (ctx: Ctx, glow: number) => void;
}

export interface BuildingImage {
  image: HTMLCanvasElement;
  left: number;
  top: number;
  width: number;
  height: number;
}

const FONT = "Outfit, 'DM Sans', system-ui, sans-serif";

function poly(ctx: Ctx, points: readonly Pt[], fill?: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
}

function box(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, fill: string) {
  ctx.fillStyle = fill;
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
}

function line(ctx: Ctx, points: readonly Pt[], width: number, stroke: string) {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function label(ctx: Ctx, text: string, x: number, y: number, size: number, fill: string) {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function lampGlow(ctx: Ctx, x: number, y: number, r: number, alpha: number, rgb = '255, 214, 140') {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Timber battens: the skin of the new Malang station */
function battens(ctx: Ctx, points: readonly Pt[], x0: number, x1: number) {
  ctx.save();
  poly(ctx, points);
  ctx.clip();
  box(ctx, x0, -30, x1, 0, '#94604b');
  for (let x = x0, i = 0; x < x1; x += 0.42, i++) {
    box(ctx, x, -30, x + 0.17, 0, i % 3 ? '#7b4b3a' : '#6c4032');
  }
  ctx.restore();
}

/** One folded roof bay: grey roof on top, orange soffit on the side that faces us */
function foldedGable(ctx: Ctx, l: number, p: number, r: number, top: number) {
  const base = -9.2;
  battens(
    ctx,
    [
      [l + 3, base],
      [p + 1.5, top + 2.4],
      [r, base - 0.9],
      [r, base],
    ],
    l,
    r + 1
  );
  poly(ctx, [[l - 0.8, base], [p, top], [p + 1.5, top + 2.4], [l + 3.2, base]], '#c96a36');
  poly(ctx, [[p, top], [r + 0.4, base - 1.9], [r, base - 0.8], [p + 1.5, top + 2.4]], '#a9522b');
  line(ctx, [[l - 1, base], [p, top - 0.1], [r + 0.4, base - 2]], 0.5, '#7d7a78');
}

const MALANG_GABLE_OUTER: readonly Pt[] = [
  [49.6, -9.2],
  [56.4, -20.8],
  [76.6, -24.6],
  [89.6, -12.6],
  [97.4, -12.8],
  [95, -7.9],
  [89.4, -7.9],
];
const MALANG_GABLE_INNER: readonly Pt[] = [
  [54, -9.2],
  [60.6, -17.9],
  [77.4, -20.9],
  [88.6, -10.6],
  [88.6, -8.9],
];

function malangSign(ctx: Ctx, fill: string) {
  label(ctx, 'STASIUN', 72.4, -15.3, 1.9, fill);
  label(ctx, 'MALANG', 72.4, -12.4, 3, fill);
}

function tree(ctx: Ctx, x: number, base: number, h: number) {
  line(ctx, [[x, base], [x + 0.15, base - h * 0.55]], 0.22, '#7a6a55');
  line(ctx, [[x + 0.1, base - h * 0.35], [x - h * 0.17, base - h * 0.66]], 0.13, '#7a6a55');
  line(ctx, [[x + 0.1, base - h * 0.4], [x + h * 0.19, base - h * 0.7]], 0.13, '#7a6a55');
  const blobs: Pt[] = [[-0.2, -0.7], [0.2, -0.74], [0, -0.92], [-0.09, -0.8], [0.12, -0.86]];
  blobs.forEach(([dx, dy], i) => {
    ctx.fillStyle = i % 2 ? '#7cb356' : '#5f9a49';
    ctx.beginPath();
    ctx.ellipse(x + dx * h, base + dy * h, h * 0.15, h * 0.09, 0, 0, Math.PI * 2);
    ctx.fill();
  });
}

function cycad(ctx: Ctx, x: number, base: number, r: number) {
  box(ctx, x - r * 0.12, base - r * 0.5, x + r * 0.12, base, '#5a4634');
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const a = Math.PI * (0.03 + i * 0.1175);
    ctx.beginPath();
    ctx.moveTo(x, base - r * 0.5);
    ctx.quadraticCurveTo(
      x + Math.cos(a) * r * 0.7,
      base - r * 0.55 - Math.sin(a) * r * 0.85,
      x + Math.cos(a) * r * 1.15,
      base - r * 0.35 - Math.sin(a) * r * 0.55
    );
    ctx.lineWidth = r * 0.12;
    ctx.strokeStyle = i % 2 ? '#3f7d43' : '#57964f';
    ctx.stroke();
  }
  ctx.lineCap = 'butt';
}

function car(ctx: Ctx, x: number, base: number, colour: string) {
  poly(
    ctx,
    [
      [x, base - 0.45],
      [x + 0.1, base - 1.1],
      [x + 0.45, base - 1.75],
      [x + 2.9, base - 1.78],
      [x + 3.6, base - 1.15],
      [x + 4.5, base - 1],
      [x + 4.6, base - 0.4],
    ],
    colour
  );
  poly(ctx, [[x + 0.45, base - 1.12], [x + 0.65, base - 1.6], [x + 2.8, base - 1.62], [x + 3.35, base - 1.12]], '#2c3947');
  box(ctx, x + 1.65, base - 1.66, x + 1.77, base - 1.1, colour);
  for (const wx of [x + 0.95, x + 3.65]) {
    ctx.fillStyle = '#1b1f26';
    ctx.beginPath();
    ctx.arc(wx, base - 0.36, 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#b9c0c8';
    ctx.beginPath();
    ctx.arc(wx, base - 0.36, 0.19, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Real shop chains stay out: the stalls only say what they sell */
const MALANG_STALLS: ReadonlyArray<readonly [number, number, string, string]> = [
  [5, 14.6, 'TIKET', '#0b4f8a'],
  [33.4, 41, 'KOPI', '#2b2f36'],
  [41.8, 49, 'ROTI', '#7a2f1d'],
  [64, 74.6, 'OLEH OLEH', '#2b2f36'],
  [79, 89, 'SWALAYAN', '#b3282d'],
];
const MALANG_COLUMNS = [2.4, 15.6, 28, 32.2, 50.2, 62.6, 76, 90.2];

const malangFront: BuildingSpec = {
  left: -14,
  right: 112,
  top: -27,
  bottom: 18,
  body(ctx) {
    // Upper floor: glazed offices on the left, an open gallery on the right
    box(ctx, 1.5, -9.4, 90, -5.4, '#2a2e37');
    box(ctx, 2.8, -9, 27.6, -5.7, '#6e93a8');
    for (let x = 2.8; x < 27.6; x += 1.55) box(ctx, x, -9, x + 0.14, -5.7, '#38424d');
    box(ctx, 2.8, -7.5, 27.6, -7.36, '#38424d');
    line(ctx, [[28, -6.6], [60, -6.6]], 0.12, '#9aa3ab');
    for (let x = 28; x < 60; x += 0.8) line(ctx, [[x, -6.6], [x, -5.5]], 0.05, '#9aa3ab');

    foldedGable(ctx, 1.4, 6.2, 14.6, -12.3);
    foldedGable(ctx, 13.6, 18.6, 27.2, -13.1);
    foldedGable(ctx, 26.2, 31.4, 40.4, -13.9);
    foldedGable(ctx, 39.4, 44.8, 52, -14.9);

    // The great gable
    poly(ctx, MALANG_GABLE_OUTER, '#c96a36');
    poly(ctx, [[76.6, -24.6], [89.6, -12.6], [88.6, -10.6], [77.4, -20.9]], '#8f4527');
    poly(ctx, [[56.4, -20.8], [76.6, -24.6], [77.4, -20.9], [60.6, -17.9]], '#d97a42');
    battens(ctx, MALANG_GABLE_INNER, 50, 90);
    line(ctx, [[49.2, -9.2], [56.1, -21.1], [76.8, -25], [89.8, -13], [97.8, -13.2], [95.3, -7.7]], 0.6, '#5f5b5b');
    // Glass and trusses under it
    box(ctx, 54, -8.9, 88.6, -5.4, '#37424e');
    box(ctx, 61, -8.7, 88.4, -6.6, '#8fc1dc');
    for (let x = 61; x < 88; x += 2.75) {
      line(ctx, [[x, -8.7], [x + 1.37, -6.7], [x + 2.75, -8.7]], 0.16, '#26303a');
    }
    line(ctx, [[54, -8.8], [88.6, -8.8]], 0.3, '#4a3a34');

    // Long canopy that ends in a point
    for (const x of MALANG_COLUMNS) box(ctx, x - 0.45, x > 52 ? -9 : -9.3, x + 0.45, -5.4, '#e9ebec');
    poly(ctx, [[-3, -5.9], [101.5, -6.3], [102, -5.8], [97.5, -4.7], [-3, -4.7]], '#dde1e4');
    poly(ctx, [[-2.6, -4.7], [97.5, -4.7], [92, -3.8], [1.5, -3.8]], '#c4663a');

    // Ground floor. Glass stays see-through, that is where the train shows.
    box(ctx, 0.6, -3.8, 92, -2.7, '#3a4049');
    for (const [x0, x1] of [[0.6, 4.4], [15, 16.4], [27.4, 33], [49.2, 51], [62, 63.6], [75, 78.4], [89.4, 92]] as const) {
      box(ctx, x0, -3.8, x1, 2.2, '#d8d4cb');
      box(ctx, x0, 1.4, x1, 2.2, '#8d8a84');
    }
    for (const [x0, x1, , colour] of MALANG_STALLS) {
      box(ctx, x0, -3.7, x1, -2.5, colour);
      box(ctx, x0, -2.5, x1, 1.2, 'rgba(150, 190, 210, 0.2)');
      for (let x = x0; x <= x1; x += (x1 - x0) / 4) box(ctx, x - 0.06, -2.5, x + 0.06, 1.4, '#39424c');
      box(ctx, x0, 1.2, x1, 2.2, '#6b6f75');
    }
    box(ctx, 17.4, -3.7, 26.4, -2.6, '#f2c230');
    box(ctx, 52, -3.7, 61, -2.6, '#0b4f8a');
    for (const x of MALANG_COLUMNS) box(ctx, x - 0.4, -3.9, x + 0.4, 2.2, '#eceeef');
    for (const x of [15, 27.4, 49.8, 62.4, 76.4]) line(ctx, [[x, 2.2], [x - 1.1, -3.9]], 0.26, '#2f343b');

    // Forecourt
    poly(ctx, [[-6, 2.2], [104, 2.2], [112, 18], [-14, 18]], '#666c75');
    poly(ctx, [[-6, 2.2], [104, 2.2], [104.6, 3.2], [-6.5, 3.2]], '#cbc7bd');
    poly(ctx, [[-7, 4.1], [44, 4.1], [44, 5.7], [-7.8, 5.7]], '#6da453');
    poly(ctx, [[56, 4.1], [105, 4.1], [105.8, 5.7], [56, 5.7]], '#6da453');
    for (const [x0, x1] of [[-7.8, 44], [56, 105.8]] as const) {
      for (let x = x0, i = 0; x < x1; x += 1.3, i++) {
        box(ctx, x, 5.7, Math.min(x + 1.3, x1), 6.1, i % 2 ? '#f0c419' : '#2f3339');
      }
    }
    for (const x of [-2, 24, 40, 60, 88, 100]) tree(ctx, x, 4.9, x % 3 ? 6 : 6.8);
    for (const x of [3, 13, 31, 66, 76, 94]) cycad(ctx, x, 5.4, 1.7);
    const cars = ['#f1f2f3', '#22262c', '#c9ced3', '#f1f2f3', '#7f8891', '#22262c', '#b02a2f', '#f1f2f3'];
    cars.forEach((c, i) => car(ctx, (i < 4 ? -5 : 32) + i * 6.6, 8.6, c));
    // Exit sign
    box(ctx, 49.9, 2.4, 50.1, 6.4, '#d5d9dd');
    box(ctx, 48.7, 0.6, 51.3, 4.1, '#1f4f9c');
    // Flagpole
    box(ctx, 82.9, -12.5, 83.1, 5, '#cfd5da');
  },
  lights(ctx, glow) {
    ctx.save();
    ctx.shadowColor = glow > 0.5 ? 'rgba(255, 240, 210, 0.9)' : 'rgba(40, 18, 10, 0.55)';
    ctx.shadowBlur = glow > 0.5 ? 14 : 5;
    malangSign(ctx, '#ffffff');
    ctx.restore();
    line(ctx, [[50, 3.6], [50, 1.3]], 0.34, '#ffffff');
    line(ctx, [[49.3, 2.1], [50, 1.2], [50.7, 2.1]], 0.34, '#ffffff');
    if (glow > 0.4) box(ctx, 17.4, -3.7, 26.4, -2.6, '#e9bb35');
    label(ctx, 'MASUK', 21.9, -3.12, 0.95, '#1e2329');
    label(ctx, 'KEBERANGKATAN', 56.5, -3.12, 0.82, '#ffffff');
    for (const [x0, x1, text] of MALANG_STALLS) label(ctx, text, (x0 + x1) / 2, -3.05, 0.9, '#ffffff');
    if (glow < 0.4) return;
    const a = glow * 0.5;
    for (let x = 2.8; x < 27; x += 1.55) box(ctx, x + 0.2, -8.9, x + 1.5, -5.8, `rgba(255, 214, 140, ${a})`);
    box(ctx, 28, -8.8, 88, -5.5, `rgba(255, 190, 110, ${a * 0.45})`);
    box(ctx, 0.6, -2.5, 92, 2.2, `rgba(255, 214, 140, ${a * 0.32})`);
    for (let x = 6; x < 96; x += 7) lampGlow(ctx, x, -3.9, 4.4, glow * 0.6);
    lampGlow(ctx, 70, -9.4, 13, glow * 0.4, '255, 170, 100');
  },
};

const DEPOT_COLUMNS = [1, 15, 29, 43, 57, 71, 85, 97.4];

const depotBack: BuildingSpec = {
  left: -4,
  right: 112,
  top: -18,
  bottom: 0,
  body(ctx) {
    box(ctx, 0, -10.4, 98, -4.2, '#cfc8b6');
    box(ctx, 0, -5.9, 98, -4.2, '#3f6c92');
    for (let x = 1.5; x < 96; x += 7) {
      box(ctx, x, -9.7, x + 5.6, -6.5, '#a9cbd8');
      for (let i = 1; i < 4; i++) box(ctx, x + i * 1.4 - 0.06, -9.7, x + i * 1.4 + 0.06, -6.5, '#54626e');
      box(ctx, x, -8.2, x + 5.6, -8.06, '#54626e');
    }
    // Sand and water towers in the yard
    for (const [x, h, w] of [[103, 11.5, 3.4], [108.5, 9, 2.6]] as const) {
      line(ctx, [[x - w * 0.36, -4.2], [x - w * 0.36, -4.2 - h * 0.6]], 0.28, '#5c6873');
      line(ctx, [[x + w * 0.36, -4.2], [x + w * 0.36, -4.2 - h * 0.6]], 0.28, '#5c6873');
      line(ctx, [[x - w * 0.36, -4.4], [x + w * 0.36, -4.2 - h * 0.6]], 0.12, '#5c6873');
      box(ctx, x - w / 2, -4.2 - h, x + w / 2, -4.2 - h * 0.58, '#c9ced2');
      box(ctx, x - w / 2, -4.2 - h * 0.8, x + w / 2, -4.2 - h * 0.74, '#ec7d00');
    }
  },
  lights(ctx, glow) {
    if (glow < 0.4) return;
    for (let x = 1.5; x < 96; x += 7) box(ctx, x, -9.7, x + 5.6, -6.5, `rgba(255, 208, 130, ${glow * 0.22})`);
  },
};

const depotFront: BuildingSpec = {
  left: -4,
  right: 102,
  top: -20,
  bottom: 2.2,
  body(ctx) {
    // Long pitched roof with a raised ventilator
    poly(ctx, [[8, -16.6], [90, -16.6], [92, -15.4], [6, -15.4]], '#5a6a77');
    box(ctx, 8, -15.4, 90, -14.2, '#3c4751');
    for (let x = 8.6; x < 90; x += 1.1) box(ctx, x, -15.3, x + 0.6, -14.3, '#77858f');
    poly(ctx, [[-2.5, -10.2], [2, -14.4], [96, -14.4], [100.5, -10.2]], '#8496a3');
    for (let x = 2, i = 0; x <= 96; x += 1.2, i++) {
      const foot = -2.5 + ((x - 2) / 94) * 103;
      line(ctx, [[x, -14.4], [foot, -10.2]], 0.12, i % 4 ? '#76899a' : '#667886');
    }
    box(ctx, -2.8, -10.3, 100.8, -9.2, '#14548a');
    box(ctx, -2.8, -9.3, 100.8, -9.05, '#ec7d00');
    // Open steel frame: columns stand in front of the train
    for (let i = 0; i < DEPOT_COLUMNS.length; i++) {
      const x = DEPOT_COLUMNS[i];
      const next = DEPOT_COLUMNS[i + 1];
      if (next) {
        for (let k = 0; k < 7; k++) {
          const a = x + ((next - x) * k) / 7;
          const b = x + ((next - x) * (k + 1)) / 7;
          line(ctx, [[a, -9], [(a + b) / 2, -8], [b, -9]], 0.13, '#5d6b77');
        }
        line(ctx, [[x, -8], [next, -8]], 0.2, '#5d6b77');
      }
      box(ctx, x - 0.32, -9.1, x + 0.32, 1.4, '#53616d');
      box(ctx, x - 0.12, -9.1, x + 0.12, 1.4, '#6d7c89');
      for (let k = 0; k < 4; k++) box(ctx, x - 0.36, -0.6 + k * 0.5, x + 0.36, -0.1 + k * 0.5, k % 2 ? '#22262c' : '#f0c419');
    }
    box(ctx, 71.5, -12.9, 90.5, -9.9, '#0b3a66');
  },
  lights(ctx, glow) {
    label(ctx, 'DEPO MALANG', 81, -11.32, 2, '#ffffff');
    for (let i = 0; i < DEPOT_COLUMNS.length - 1; i++) {
      const x = (DEPOT_COLUMNS[i] + DEPOT_COLUMNS[i + 1]) / 2;
      box(ctx, x - 0.8, -7.9, x + 0.8, -7.6, '#fff3cf');
      lampGlow(ctx, x, -7.4, 7, 0.14 + glow * 0.34);
    }
  },
};

const BANDUNG_COLUMNS = [3, 18, 33, 48, 63, 78, 89];
const BANDUNG_WINDOWS = [
  [7, 18],
  [30, 42],
  [74, 85],
] as const;

function cypress(ctx: Ctx, x: number, h: number) {
  ctx.fillStyle = '#2f5b3b';
  ctx.beginPath();
  ctx.moveTo(x - h * 0.13, -4.2);
  ctx.quadraticCurveTo(x - h * 0.16, -4.2 - h * 0.45, x, -4.2 - h);
  ctx.quadraticCurveTo(x + h * 0.16, -4.2 - h * 0.45, x + h * 0.13, -4.2);
  ctx.fill();
  for (let i = 0; i < 7; i++) {
    const y = -4.2 - h * (0.12 + i * 0.11);
    line(ctx, [[x - h * 0.09 * (1 - i * 0.1), y], [x, y - h * 0.06], [x + h * 0.09 * (1 - i * 0.1), y]], 0.16, '#3f7350');
  }
}

const bandungBack: BuildingSpec = {
  left: -18,
  right: 118,
  top: -36,
  bottom: 0,
  body(ctx) {
    // Hotel block and telecom mast behind the yard
    box(ctx, 44, -21, 58, -4.2, '#dcd8cf');
    box(ctx, 47, -22.4, 55, -21, '#c2beb5');
    for (let y = -19.8; y < -13; y += 1.9) {
      for (let x = 45.2; x < 57; x += 1.8) box(ctx, x, y, x + 1.1, y + 1.05, '#7f95a5');
    }
    for (let i = 0; i < 10; i++) {
      const y0 = -4.2 - i * 3;
      const w0 = 1.7 - i * 0.1;
      const w1 = 1.6 - i * 0.1;
      const c = i % 2 ? '#e9ecef' : '#c23a34';
      line(ctx, [[100 - w0, y0], [100 - w1, y0 - 3]], 0.26, c);
      line(ctx, [[100 + w0, y0], [100 + w1, y0 - 3]], 0.26, c);
      line(ctx, [[100 - w0, y0], [100 + w1, y0 - 3]], 0.14, c);
      line(ctx, [[100 + w0, y0], [100 - w1, y0 - 3]], 0.14, c);
    }
    box(ctx, 97.4, -34.9, 102.6, -34.1, '#c23a34');
    for (const [x, h] of [[-14, 12], [-9.5, 14.5], [-5, 11.5], [94.5, 13], [106, 16], [111, 12.5]] as const) cypress(ctx, x, h);

    // Far platform shelter and the stairs up to the bridge
    box(ctx, 0, -7.4, 92, -4.2, '#4a525b');
    box(ctx, 0, -8, 92, -7.4, '#c3c9cd');
    for (let x = 4; x < 92; x += 11) box(ctx, x, -7.4, x + 0.5, -4.2, '#8b949c');
    poly(ctx, [[20.6, -7.4], [24.8, -7.4], [32.4, -0.9], [28.2, -0.9]], '#8f979e');
    poly(ctx, [[66.6, -7.4], [70.8, -7.4], [58.8, -0.9], [54.6, -0.9]], '#8f979e');
  },
  lights(ctx, glow) {
    if (glow < 0.4) return;
    for (let y = -19.8; y < -13; y += 1.9) {
      for (let x = 45.2, i = Math.round(-y); x < 57; x += 1.8, i++) {
        if ((i * 7) % 5 < 3) box(ctx, x, y, x + 1.1, y + 1.05, `rgba(255, 214, 140, ${glow * 0.8})`);
      }
    }
    for (let x = 6; x < 92; x += 9) lampGlow(ctx, x, -6.8, 4.5, glow * 0.6);
    lampGlow(ctx, 100, -34.6, 2.4, glow * 0.9, '255, 80, 70');
  },
};

const bandungFront: BuildingSpec = {
  left: -4,
  right: 98,
  top: -17,
  bottom: 2.4,
  body(ctx) {
    for (const x of BANDUNG_COLUMNS) box(ctx, x - 0.55, -7.6, x + 0.55, 1.4, '#3a4149');
    box(ctx, -1, -7.7, 93, -6.7, '#353c44');
    // Grey cladding with a truss pressed into the panels
    box(ctx, -1, -13, 93, -7.7, '#a4abb1');
    for (let x = -1; x < 93; x += 7.83) {
      line(ctx, [[x, -13], [x + 7.83, -7.7]], 0.2, '#bcc2c7');
      line(ctx, [[x, -7.7], [x + 7.83, -13]], 0.2, '#bcc2c7');
    }
    for (let x = -1; x <= 93; x += 1.96) box(ctx, x, -13, x + 0.1, -7.7, '#868e95');
    box(ctx, -1, -8, 93, -7.7, '#7b838a');
    for (const [x0, x1] of BANDUNG_WINDOWS) {
      box(ctx, x0 - 0.2, -11.6, x1 + 0.2, -9.1, '#7f878e');
      box(ctx, x0, -11.4, x1, -9.3, '#20262d');
      for (let x = x0 + 2.2; x < x1; x += 2.2) box(ctx, x, -11.4, x + 0.12, -9.3, '#5b646c');
    }
    // Rounded metal roof
    const roof = ctx.createLinearGradient(0, -15, 0, -12.8);
    roof.addColorStop(0, '#d8dee3');
    roof.addColorStop(0.35, '#f7f9fa');
    roof.addColorStop(1, '#9aa3aa');
    ctx.fillStyle = roof;
    ctx.beginPath();
    ctx.roundRect(-2, -15, 96, 2.2, [1.9, 1.9, 0.2, 0.2]);
    ctx.fill();
    for (let x = 0; x < 92; x += 1.96) box(ctx, x, -14.9, x + 0.1, -12.9, 'rgba(96, 106, 115, 0.55)');
    box(ctx, 45.6, -11.9, 70.4, -8.8, '#0b3a66');
  },
  lights(ctx, glow) {
    label(ctx, 'STASIUN BANDUNG', 58, -10.28, 2.1, '#ffffff');
    // The yellow light strips are what people remember of these platforms
    for (const x of BANDUNG_COLUMNS) {
      lampGlow(ctx, x, -3.4, 3.6, 0.1 + glow * 0.4, '255, 200, 60');
      for (const dx of [-0.42, 0.24]) box(ctx, x + dx, -6.6, x + dx + 0.18, 0.6, '#ffce3a');
    }
    for (let x = 6; x < 92; x += 7.5) {
      box(ctx, x - 0.5, -6.9, x + 0.5, -6.7, '#fff0c4');
      if (glow > 0.4) lampGlow(ctx, x, -6.6, 4, glow * 0.45);
    }
    if (glow < 0.4) return;
    for (const [x0, x1] of BANDUNG_WINDOWS) box(ctx, x0, -11.4, x1, -9.3, `rgba(255, 206, 120, ${glow * 0.6})`);
  },
};

const SPECS: Record<BuildingId, BuildingSpec> = {
  depotBack,
  depotFront,
  malangFront,
  bandungBack,
  bandungFront,
};

const cache = new Map<string, BuildingImage>();
/** Enough for every building in one theme and size; resizing the window must not pile up canvases */
const CACHE_MAX = Object.keys(SPECS).length;

export function clearBuildingCache(): void {
  cache.clear();
}

/** Painted once per theme and size. `pxPerM` is rounded so small zoom changes reuse the copy. */
export function getBuilding(id: BuildingId, theme: DioramaTheme, pxPerM: number): BuildingImage {
  const scale = Math.max(6, Math.min(22, Math.ceil(pxPerM / 4) * 4));
  const key = `${id}:${theme}:${scale}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const spec = SPECS[id];
  const width = spec.right - spec.left;
  const height = spec.bottom - spec.top;
  const image = document.createElement('canvas');
  image.width = Math.ceil(width * scale);
  image.height = Math.ceil(height * scale);
  const ctx = image.getContext('2d');
  if (ctx) {
    ctx.setTransform(scale, 0, 0, scale, -spec.left * scale, -spec.top * scale);
    spec.body(ctx);
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = DUTY_PALETTES[theme].buildingTint;
    ctx.fillRect(spec.left, spec.top, width, height);
    ctx.restore();
    spec.lights(ctx, DUTY_PALETTES[theme].glow);
  }
  const built = { image, left: spec.left, top: spec.top, width, height };
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, built);
  return built;
}
