import { getBuilding, type BuildingId } from './dutyDayBuildings';
import { DUTY_PALETTES, type DioramaTheme, type DutyPalette } from './dutyDayPalettes';
import {
  BANDUNG_AT,
  BANDUNG_SPAN,
  BANDUNG_X,
  DEPARTURE_SIGNAL_X,
  DEPOT_SPAN,
  DUTY_TRAIN,
  LEAVE_MALANG_AT,
  MALANG_AT,
  MALANG_SPAN,
  TUNNEL_SPAN,
  clamp01,
  ease,
  getCameraLag,
  getDepartureSignal,
  getDutyStatus,
  getMapFocus,
  getRouteProgress,
  getSkyTilt,
  getStationFraming,
  getTrainX,
  getViewStretch,
  smooth,
  splitLoop,
  unitLength,
  type SignalAspect,
  type TrainUnitId,
} from './dutyDayTimeline';

export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SceneSprites = Partial<Record<TrainUnitId, CanvasImageSource>>;

export interface DutySceneFrame {
  width: number;
  height: number;
  /** Part of the canvas that no menu panel covers. The story always plays inside it. */
  focus: SceneRect;
  timeSec: number;
  theme: DioramaTheme;
  sprites: SceneSprites;
  company?: { code: string; accentColor: string } | null;
}

/** Side sprites are rendered at 40 px per metre with the rail line at 185.6 px */
const SPRITE_PPM = 40;
const SPRITE_H = 208;
const SPRITE_RAIL_Y = 185.6;
const SPRITE_COUPLER_X = 20.8;
const LOCO_SPRITE_W = 688;
const COACH_SPRITE_W = 856;
/** Window band of the passenger coaches on their sprites: ten panes of 64 px */
const PANES = { x: 109, y: 67, w: 60, h: 31, step: 64, count: 10 } as const;

const TRACK_GAP_M = 4.7;
const POLE_GAP_M = 45;
/** Track length in view at Malang. The small gables may run out of the frame, the great one may not. */
const MALANG_VIEW_M = 88;
const FONT = "Outfit, 'DM Sans', system-ui, sans-serif";
const TONE = { info: '#005a9c', good: '#1a7f37' } as const;
const ASPECT_RGB: Record<SignalAspect, readonly [number, number, number]> = {
  red: [255, 77, 77],
  yellow: [255, 197, 61],
  green: [52, 211, 107],
};

/** [centre, height 0..1, half width, width of a flat top] in metres of layer space */
type Peak = readonly [number, number, number, number];
/** East Java: steep single cones */
const MALANG_FAR: readonly Peak[] = [
  [4, 0.7, 26, 0],
  [52, 1, 34, 0],
  [104, 0.55, 24, 0],
  [150, 0.86, 30, 0],
  [204, 0.6, 26, 0],
];
/** Bandung: Tangkuban Parahu, the upturned boat */
const BANDUNG_FAR: readonly Peak[] = [
  [30, 0.46, 26, 0],
  [78, 0.66, 30, 12],
  [132, 0.52, 26, 5],
  [190, 0.6, 28, 0],
];
const MID_PEAKS: readonly Peak[] = [
  [10, 0.7, 20, 0],
  [48, 0.45, 18, 0],
  [84, 0.9, 24, 0],
  [128, 0.55, 20, 0],
];

interface View {
  ctx: CanvasRenderingContext2D;
  f: DutySceneFrame;
  pal: DutyPalette;
  ppm: number;
  /** Closest framing. Sky and lettering use it so they do not breathe with the zoom. */
  basePpm: number;
  /** Track position in the middle of the free area */
  camX: number;
  anchorX: number;
  /** Camera speed in metres per second, for motion streaks */
  camSpeed: number;
  railY: number;
  backRailY: number;
  horizonY: number;
  /** The sky sinks a little while the camera looks up */
  skyShift: number;
}

function mod(v: number, n: number): number {
  return ((v % n) + n) % n;
}

function toX(v: View, worldM: number): number {
  return v.anchorX + (worldM - v.camX) * v.ppm;
}

type Rgb = readonly [number, number, number];
const LAMP_RGB: Rgb = [255, 214, 140];
const BEAM_RGB: Rgb = [255, 244, 210];

function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: Rgb, alpha: number) {
  if (alpha <= 0.01) return;
  // Fades to the same hue at zero alpha: fading to black would leave a grey ring
  const c = rgb.join(',');
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${c},1)`);
  g.addColorStop(0.4, `rgba(${c},0.36)`);
  g.addColorStop(1, `rgba(${c},0)`);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function drawSky(v: View, timeSec: number) {
  const { ctx, f, pal } = v;
  const horizonY = Math.min(v.horizonY, f.height * 1.35);
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(0.55, pal.skyMid);
  sky.addColorStop(1, pal.skyHorizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, f.width, horizonY + 2);

  if (pal.stars > 0) {
    ctx.fillStyle = '#f1f5f9';
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = pal.stars * (0.6 + 0.4 * Math.sin(timeSec * 1.1 + i * 1.7));
      const r = 0.6 + (i % 3) * 0.4;
      ctx.fillRect(mod(i * 0.6180339, 1) * f.width, mod(i * 0.2971, 0.62) * horizonY, r * 2, r * 2);
    }
    ctx.globalAlpha = 1;
  }

  const sunX = f.focus.x + f.focus.w * 0.24;
  const sunY = f.focus.y + f.focus.h * 0.3 + v.skyShift;
  const sunR = Math.max(15, 1.9 * v.basePpm);
  glowDot(ctx, sunX, sunY, sunR * 6.5, pal.sunGlow, 0.62);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.cloud;
  for (let i = 0; i < 4; i++) {
    const w = (9 + i * 2.6) * v.basePpm;
    const x = mod(i * 0.31 * f.width + timeSec * (4 + i * 1.4), f.width + w * 2) - w;
    const y = f.focus.y + f.focus.h * (0.08 + 0.09 * ((i * 2) % 4)) + v.skyShift;
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, w * 0.055, 0, 0, Math.PI * 2);
    ctx.ellipse(x - w * 0.12, y - w * 0.045, w * 0.2, w * 0.06, 0, 0, Math.PI * 2);
    ctx.ellipse(x + w * 0.13, y - w * 0.03, w * 0.16, w * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Keeps the title and buttons readable against a bright morning sky
  const shadeH = f.focus.y + 60;
  const shade = ctx.createLinearGradient(0, 0, 0, shadeH);
  shade.addColorStop(0, 'rgba(6, 20, 42, 0.5)');
  shade.addColorStop(1, 'rgba(6, 20, 42, 0)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, f.width, shadeH);
}

function drawRidge(
  v: View,
  peaks: readonly Peak[],
  periodM: number,
  parallax: number,
  heightPx: number,
  color: string
) {
  const { ctx, f, horizonY } = v;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, horizonY + 4);
  for (let px = 0; px <= f.width + 6; px += 6) {
    const m = v.camX * parallax + (px - v.anchorX) / v.ppm;
    let h = 0.12 + 0.03 * Math.sin((m / periodM) * Math.PI * 14);
    for (const [cx, peak, half, flat] of peaks) {
      const d = Math.max(0, Math.abs(mod(m - cx + periodM / 2, periodM) - periodM / 2) - flat) / half;
      // Concave slopes with a small flat crater, like Java's stratovolcanoes
      // A wide top is a worn crater rim, never a straight line
      const rim = flat ? 0.035 * Math.sin((m - cx) * 0.42) + 0.02 * Math.sin((m - cx) * 1.1) : 0;
      h = Math.max(h, peak * (Math.min(0.96, Math.exp(-1.9 * d) * 1.04) + rim * Math.max(0, 1 - d * 3)));
    }
    ctx.lineTo(px, horizonY - h * heightPx);
  }
  ctx.lineTo(f.width + 6, horizonY + 4);
  ctx.closePath();
  ctx.fill();
}

function drawCountryside(v: View) {
  const { ctx, f, pal, ppm, horizonY, backRailY } = v;
  const bottom = backRailY + 1.2 * ppm;
  const field = ctx.createLinearGradient(0, horizonY, 0, bottom);
  field.addColorStop(0, pal.field);
  field.addColorStop(1, pal.fieldDeep);
  ctx.fillStyle = field;
  ctx.fillRect(0, horizonY, f.width, bottom - horizonY);

  // Houses and palms on the far side of the rice fields
  const parallax = 0.42;
  const spacing = 11;
  const camM = v.camX * parallax;
  const first = Math.floor((camM - v.anchorX / ppm) / spacing) - 1;
  const last = Math.ceil((camM + (f.width - v.anchorX) / ppm) / spacing) + 1;
  for (let i = first; i <= last; i++) {
    const seed = mod(i * 7919, 23);
    const x = v.anchorX + (i * spacing + (seed % 5) - camM) * ppm;
    const base = horizonY + 0.5 * ppm;
    if (seed % 4 === 0) {
      const w = (3 + (seed % 3)) * ppm;
      const h = 1.5 * ppm;
      ctx.fillStyle = pal.nearHill;
      ctx.fillRect(x, base - h, w, h);
      ctx.fillStyle = pal.house;
      ctx.beginPath();
      ctx.moveTo(x - 0.4 * ppm, base - h);
      ctx.lineTo(x + w * 0.22, base - h - 1.1 * ppm);
      ctx.lineTo(x + w * 0.78, base - h - 1.1 * ppm);
      ctx.lineTo(x + w + 0.4 * ppm, base - h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pal.lamp;
      ctx.fillRect(x + w * 0.24, base - h * 0.66, 0.55 * ppm, 0.55 * ppm);
      ctx.fillRect(x + w * 0.62, base - h * 0.66, 0.55 * ppm, 0.55 * ppm);
    } else if (seed % 3 === 0) {
      const h = (4 + (seed % 4) * 0.7) * ppm;
      ctx.strokeStyle = pal.foliage;
      ctx.lineWidth = Math.max(1.2, 0.2 * ppm);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, base);
      ctx.quadraticCurveTo(x + 0.3 * ppm, base - h * 0.5, x + 0.7 * ppm, base - h);
      ctx.stroke();
      ctx.lineWidth = Math.max(1.4, 0.26 * ppm);
      for (let a = 0; a < 7; a++) {
        const ang = Math.PI * (0.04 + a * 0.155);
        const lx = Math.cos(ang) * 1.9 * ppm;
        ctx.beginPath();
        ctx.moveTo(x + 0.7 * ppm, base - h);
        ctx.quadraticCurveTo(
          x + 0.7 * ppm + lx * 0.6,
          base - h - Math.sin(ang) * 1.1 * ppm - 0.3 * ppm,
          x + 0.7 * ppm + lx,
          base - h - Math.sin(ang) * 0.7 * ppm + 0.7 * ppm
        );
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = pal.foliage;
      ctx.beginPath();
      ctx.ellipse(x, base, (1.6 + (seed % 3) * 0.5) * ppm, (0.9 + (seed % 2) * 0.4) * ppm, 0, Math.PI, 0);
      ctx.fill();
    }
  }
}

function drawTrack(v: View, y: number, isFront: boolean) {
  const { ctx, f, pal, ppm } = v;
  if (!isFront) {
    // Verge between the two tracks
    ctx.fillStyle = pal.fieldDeep;
    ctx.fillRect(0, y, f.width, (TRACK_GAP_M + 0.2) * ppm);
  }
  ctx.fillStyle = pal.ballast;
  ctx.fillRect(0, y, f.width, 0.75 * ppm);
  ctx.fillStyle = pal.ballastDeep;
  ctx.fillRect(0, y + 0.5 * ppm, f.width, 0.45 * ppm);

  ctx.fillStyle = pal.sleeper;
  const gap = 1.2 * ppm;
  const offset = mod(v.anchorX - v.camX * ppm, gap);
  for (let x = offset - gap; x < f.width; x += gap) {
    ctx.fillRect(x, y + 0.12 * ppm, 0.5 * ppm, 0.24 * ppm);
  }
  ctx.fillStyle = pal.rail;
  ctx.globalAlpha = isFront ? 0.9 : 0.6;
  ctx.fillRect(0, y, f.width, Math.max(1.4, 0.14 * ppm));
  ctx.globalAlpha = 1;
}

/** Wooden poles beside the line give a sense of speed. Neither line has overhead wires. */
function drawTelegraph(v: View) {
  const { ctx, f, pal, ppm, backRailY } = v;
  const top = backRailY - 7.4 * ppm;
  const first = Math.floor((v.camX - v.anchorX / ppm) / POLE_GAP_M) - 1;
  const last = Math.ceil((v.camX + (f.width - v.anchorX) / ppm) / POLE_GAP_M) + 1;
  ctx.strokeStyle = pal.steel;
  ctx.fillStyle = pal.steel;
  ctx.lineWidth = 1;
  for (let i = first; i <= last; i++) {
    const x = toX(v, i * POLE_GAP_M + 22);
    const next = x + POLE_GAP_M * ppm;
    ctx.fillRect(x - 0.12 * ppm, top, Math.max(2, 0.24 * ppm), 7.4 * ppm);
    for (const arm of [0.5, 1.3]) {
      const y = top + arm * ppm;
      ctx.fillRect(x - 1.1 * ppm, y, 2.2 * ppm, Math.max(1.2, 0.15 * ppm));
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo((x + next) / 2, y + 1.5 * ppm, next, y);
      ctx.stroke();
    }
  }
}

function drawBuilding(v: View, id: BuildingId, worldM: number, pxPerM: number) {
  const b = getBuilding(id, v.f.theme, pxPerM);
  const x = toX(v, worldM + b.left);
  const w = b.width * v.ppm;
  if (x > v.f.width || x + w < 0) return;
  const y = v.railY + b.top * v.ppm;
  const h = b.height * v.ppm;
  v.ctx.drawImage(b.image, x, y, w, h);
  // On tall phones the forecourt runs on below the picture
  if (id === 'malangFront' && y + h < v.f.height) {
    v.ctx.drawImage(b.image, 0, b.image.height - 2, b.image.width, 1, x, y + h - 1, w, v.f.height - y - h + 2);
  }
}

/** Concrete floor of the depot and the two units resting on its second track */
function drawDepotFloor(v: View) {
  const { ctx, f, pal, ppm, railY, backRailY } = v;
  const x0 = toX(v, DEPOT_SPAN[0]);
  const x1 = toX(v, DEPOT_SPAN[1]);
  if (x1 < 0 || x0 > f.width) return;
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x0, backRailY + 0.6 * ppm, x1 - x0, railY - backRailY - 0.6 * ppm);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
  ctx.fillRect(x0, backRailY + 0.6 * ppm, x1 - x0, 0.7 * ppm);
  drawUnit(v, 'loco', -30, backRailY);
  drawUnit(v, 'premium', -52, backRailY);
  // Shade under the roof keeps the train in front the brightest thing
  ctx.fillStyle = 'rgba(12, 20, 38, 0.3)';
  ctx.fillRect(x0, railY - 10.4 * ppm, x1 - x0, 10.4 * ppm);
}

function drawPlatform(v: View, span: readonly [number, number]) {
  const { ctx, f, pal, ppm, railY } = v;
  const x0 = toX(v, span[0]);
  const x1 = toX(v, span[1]);
  if (x1 < 0 || x0 > f.width) return;
  const deckY = railY - 1.05 * ppm;
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x0, deckY, x1 - x0, 1.05 * ppm);
  ctx.fillStyle = pal.platformEdge;
  ctx.fillRect(x0, deckY, x1 - x0, Math.max(1.5, 0.16 * ppm));
}

/** Dim concourse behind the glass front of Malang station */
function drawMalangInside(v: View) {
  const { ctx, f, pal, ppm, railY } = v;
  const x0 = toX(v, MALANG_SPAN[0] + 1);
  const x1 = toX(v, MALANG_SPAN[0] + 91);
  if (x1 < 0 || x0 > f.width) return;
  ctx.fillStyle = '#28303c';
  ctx.fillRect(x0, railY - 9 * ppm, x1 - x0, 10.5 * ppm);
  for (let m = 5; m < 90; m += 9) {
    glowDot(ctx, x0 + m * ppm, railY - 4.8 * ppm, 5 * ppm, LAMP_RGB, 0.25 + pal.glow * 0.35);
  }
  drawPlatform(v, [MALANG_SPAN[0] + 1, MALANG_SPAN[0] + 91]);
}

/** Red and white flag in front of Malang station */
function drawFlag(v: View, xM: number, timeSec: number) {
  const { ctx, ppm, railY } = v;
  const x = toX(v, xM);
  const w = 4.2 * ppm;
  const h = 1.35 * ppm;
  if (x > v.f.width || x + w < 0) return;
  const top = railY - 12.3 * ppm;
  for (const [row, colour] of [[0, '#d5202b'], [1, '#f7f7f7']] as const) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i <= 8; i++) {
        const p = side ? 1 - i / 8 : i / 8;
        const y = top + (row + side) * h + Math.sin(timeSec * 4.2 - p * 5) * p * 0.4 * ppm + p * 0.3 * ppm;
        ctx.lineTo(x + p * w, y);
      }
    }
    ctx.closePath();
    ctx.fill();
  }
}

const SHIRTS = ['#ec7d00', '#e8eef5', '#2ea44f', '#f4c95d', '#7cb7e8', '#d9534f', '#c9a4e8', '#f2f2f2'];

function drawPerson(v: View, xM: number, i: number, alpha: number, stepPhase: number, feetM = 0.85) {
  if (alpha <= 0.01) return;
  const { ctx, ppm, railY } = v;
  const x = toX(v, xM);
  const feet = railY + feetM * ppm;
  const h = (1.62 + (i % 3) * 0.08) * ppm;
  const bob = Math.abs(Math.sin(stepPhase)) * 0.08 * ppm;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#1f2a3d';
  ctx.fillRect(x - 0.17 * ppm, feet - h * 0.46, 0.34 * ppm, h * 0.46);
  ctx.fillStyle = SHIRTS[i % SHIRTS.length];
  ctx.beginPath();
  ctx.roundRect(x - 0.27 * ppm, feet - h * 0.82 - bob, 0.54 * ppm, h * 0.42, 0.18 * ppm);
  ctx.fill();
  ctx.fillStyle = i % 2 ? '#c98f66' : '#a8714c';
  ctx.beginPath();
  ctx.arc(x, feet - h * 0.92 - bob, 0.2 * ppm, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Near platform edge, in front of the train, so people leaving it stay in view */
function drawNearPlatform(v: View, span: readonly [number, number]) {
  const { ctx, f, pal, ppm, railY } = v;
  const x0 = toX(v, span[0]);
  const x1 = toX(v, span[1]);
  if (x1 < 0 || x0 > f.width) return;
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x0, railY + 0.4 * ppm, x1 - x0, 1.5 * ppm);
  ctx.fillStyle = pal.platformEdge;
  ctx.fillRect(x0, railY + 0.4 * ppm, x1 - x0, Math.max(1.5, 0.17 * ppm));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(x0, railY + 1.45 * ppm, x1 - x0, 0.45 * ppm);
}

/** Travellers cross the forecourt of Malang and go in through the main entrance */
function drawMalangCrowd(v: View, t: number) {
  if (t < MALANG_AT - 6 || t > LEAVE_MALANG_AT + 8) return;
  for (let i = 0; i < 14; i++) {
    const door = MALANG_SPAN[0] + (i % 3 ? 56.5 : 22) + (i % 4) - 1.5;
    const side = i % 2 ? 1 : -1;
    const start = MALANG_AT - 5 + i * 0.62;
    const go = clamp01((t - start) / 4.2);
    if (go <= 0) continue;
    const x = door + side * (12 + (i % 5) * 2.2) * (1 - go);
    drawPerson(v, x, i, smooth(go / 0.1) * (1 - ease(go, 0.93, 1)), t * 11 + i, 3.1 - go * 0.9);
  }
}

function drawDepotCrew(v: View, t: number) {
  if (t > 9) return;
  const spots = [-7, -17.5, -29, -41];
  spots.forEach((m, i) => drawPerson(v, m + (i === 1 ? Math.min(t, 6) * 1.1 : 0), i * 8, 1, i === 1 ? t * 9 : 0, 1.5));
}

function drawBandungCrowd(v: View, t: number) {
  for (let i = 0; i < 5; i++) drawPerson(v, BANDUNG_SPAN[0] + 10 + i * 15.5, i + 2, 1, 0, 0.62);
  for (let i = 0; i < 12; i++) {
    const go = clamp01((t - BANDUNG_AT - 0.4 - i * 0.14) / 3);
    if (go <= 0) continue;
    const door = BANDUNG_X - 18.6 - Math.floor(i / 2) * 10;
    drawPerson(v, door + (4 + (i % 4) * 2.2) * go * (i % 3 ? 1 : -1), i + 3, smooth(go / 0.12), go < 1 ? t * 11 : 0);
  }
}

function drawSignal(v: View, xM: number, railY: number, aspect: SignalAspect) {
  const { ctx, f, ppm } = v;
  const x = toX(v, xM);
  if (x < -40 || x > f.width + 40) return;
  const headW = Math.max(9, 1.05 * ppm);
  const headH = headW * 2.55;
  const top = railY - 5.1 * ppm - headH;
  ctx.fillStyle = '#c8d1dc';
  ctx.fillRect(x - Math.max(1, 0.13 * ppm), top + headH, Math.max(2, 0.26 * ppm), 5.1 * ppm + 0.4 * ppm);
  ctx.fillStyle = '#0c1320';
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(x - headW / 2, top, headW, headH, headW * 0.42);
  ctx.fill();
  ctx.stroke();
  const order: SignalAspect[] = ['green', 'yellow', 'red'];
  order.forEach((a, i) => {
    const y = top + headH * (0.2 + i * 0.3);
    const lit = a === aspect;
    if (lit) glowDot(ctx, x, y, headW * 2.6, ASPECT_RGB[a], 0.8);
    ctx.fillStyle = lit ? `rgb(${ASPECT_RGB[a].join(',')})` : 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(x, y, headW * 0.27, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawUnit(v: View, id: TrainUnitId, frontM: number, railY: number, lit = 0) {
  const { ctx, f, ppm } = v;
  const k = ppm / SPRITE_PPM;
  const spriteW = id === 'loco' ? LOCO_SPRITE_W : COACH_SPRITE_W;
  const w = spriteW * k;
  const x = toX(v, frontM) - (spriteW - SPRITE_COUPLER_X) * k;
  if (x + w < 0 || x > f.width) return;
  const y = railY - SPRITE_RAIL_Y * k;
  const img = f.sprites[id];
  if (img) {
    ctx.drawImage(img, x, y, w, SPRITE_H * k);
    if (lit > 0.02 && (id === 'exec' || id === 'premium')) {
      ctx.fillStyle = `rgba(255, 214, 140, ${lit})`;
      for (let i = 0; i < PANES.count; i++) {
        ctx.fillRect(x + (PANES.x + i * PANES.step) * k, y + PANES.y * k, PANES.w * k, PANES.h * k);
      }
    }
    return;
  }
  // Plain body until the sprite has loaded
  const inset = SPRITE_COUPLER_X * k;
  ctx.fillStyle = '#e6eaf0';
  ctx.beginPath();
  ctx.roundRect(x + inset, railY - 3.8 * ppm, w - inset * 2, 2.9 * ppm, 0.5 * ppm);
  ctx.fill();
  ctx.fillStyle = '#ec7d00';
  ctx.fillRect(x + inset, railY - 1.7 * ppm, w - inset * 2, 0.4 * ppm);
  ctx.fillStyle = '#1c2432';
  ctx.fillRect(x + inset * 2, railY - 0.9 * ppm, w - inset * 4, 0.7 * ppm);
}

function drawHeadlight(v: View, noseM: number, strength: number) {
  const { ctx, ppm, railY } = v;
  if (strength <= 0) return;
  const x = toX(v, noseM) - 0.3 * ppm;
  if (x > v.f.width) return;
  const y = railY - 1.9 * ppm;
  const len = 13 * ppm;
  const beam = ctx.createLinearGradient(x, 0, x + len, 0);
  beam.addColorStop(0, `rgba(255, 240, 200, ${0.5 * strength})`);
  beam.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.15 * ppm);
  ctx.lineTo(x + len, y - 1.5 * ppm);
  ctx.lineTo(x + len, y + 1.9 * ppm);
  ctx.lineTo(x, y + 0.2 * ppm);
  ctx.closePath();
  ctx.fill();
  glowDot(ctx, x, y, 1.5 * ppm, BEAM_RGB, 0.35 + 0.6 * strength);
}

function drawTrain(v: View, noseM: number, t: number) {
  const { pal, railY } = v;
  let front = noseM;
  for (const id of DUTY_TRAIN) {
    // Coach lights show at dusk, at night and in the tunnel
    const middle = front - unitLength(id) / 2;
    const dark = middle > TUNNEL_SPAN[0] && middle < TUNNEL_SPAN[1] ? 0.9 : pal.glow;
    drawUnit(v, id, front, railY, Math.max(0, dark - 0.3) * 0.75);
    front -= unitLength(id);
  }
  const inTunnel = noseM > TUNNEL_SPAN[0] && noseM < TUNNEL_SPAN[1] + 6;
  drawHeadlight(v, noseM, (inTunnel ? 1 : pal.glow) * ease(t, 1.6, 2.3));
}

/** Outline of the hillside around a tunnel mouth: [metres into the hill, height] */
const HILLSIDE: ReadonlyArray<readonly [number, number]> = [
  [-13, -1],
  [-9, 2.4],
  [-5.5, 4.4],
  [-2, 8.6],
  [1.5, 11.5],
  [5, 17],
  [9, 25],
  [13, 37],
  [17, 54],
  [21, 80],
  [25, 130],
];

/**
 * A cut through the hill. Its slopes wipe the picture from East Java to Bandung while the train
 * stays in view in the bore.
 */
function drawTunnel(v: View) {
  const { ctx, f, pal, ppm, railY } = v;
  const [m0, m1] = TUNNEL_SPAN;
  if (toX(v, m1 + 14) < 0 || toX(v, m0 - 14) > f.width) return;

  const trace = (grow: number) => {
    ctx.beginPath();
    ctx.moveTo(toX(v, m0 + 6), f.height + 4);
    for (const [d, h] of HILLSIDE) ctx.lineTo(toX(v, m0 + d - grow), railY - (h + grow) * ppm);
    for (let i = HILLSIDE.length - 1; i >= 0; i--) {
      const [d, h] = HILLSIDE[i];
      ctx.lineTo(toX(v, m1 - d + grow), railY - (h + grow) * ppm);
    }
    ctx.lineTo(toX(v, m1 - 6), f.height + 4);
    ctx.closePath();
  };
  ctx.fillStyle = pal.foliage;
  trace(1.1);
  ctx.fill();
  // Tree crowns break up the straight slopes
  let n = 0;
  for (let i = 1; i < HILLSIDE.length - 1; i++) {
    const [d0, h0] = HILLSIDE[i];
    const [d1, h1] = HILLSIDE[i + 1];
    const steps = Math.ceil(Math.hypot(d1 - d0, h1 - h0) / 2.6);
    for (let k = 0; k < steps; k++, n++) {
      const d = d0 + ((d1 - d0) * k) / steps;
      const y = railY - (h0 + ((h1 - h0) * k) / steps) * ppm;
      if (y < -4 * ppm) break;
      const r = (1.3 + ((n * 5) % 7) * 0.22) * ppm;
      const out = ((n * 3) % 5) * 0.22;
      for (const cx of [toX(v, m0 + d - out), toX(v, m1 - d + out)]) {
        ctx.beginPath();
        ctx.ellipse(cx, y, r * 1.15, r * 0.9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  const g = ctx.createLinearGradient(toX(v, m0), 0, toX(v, m1), 0);
  const deep = '#0b1322';
  const edge = 26 / (m1 - m0);
  g.addColorStop(0, pal.foliage);
  g.addColorStop(edge, deep);
  g.addColorStop(1 - edge, deep);
  g.addColorStop(1, pal.foliage);
  ctx.fillStyle = g;
  trace(0);
  ctx.fill();

  const left = Math.max(-4, toX(v, m0));
  const right = Math.min(f.width + 4, toX(v, m1));
  if (right <= left) return;
  // Bore with a light line that smears as the camera speeds up
  const roof = railY - 6.6 * ppm;
  const bore = ctx.createLinearGradient(0, roof, 0, railY);
  bore.addColorStop(0, '#1d2940');
  bore.addColorStop(1, '#0f1829');
  ctx.fillStyle = bore;
  ctx.fillRect(left, roof, right - left, railY + 1.3 * ppm - roof);
  ctx.fillStyle = '#33425f';
  ctx.fillRect(left, roof, right - left, Math.max(1.5, 0.3 * ppm));
  ctx.fillStyle = '#6f82a6';
  ctx.fillRect(left, railY, right - left, Math.max(1.4, 0.14 * ppm));

  const gap = 15;
  const smear = Math.min(gap, 1.2 + v.camSpeed * 0.14);
  const first = Math.floor((v.camX - v.anchorX / ppm - m0) / gap) - 1;
  const last = Math.ceil((v.camX + (f.width - v.anchorX) / ppm - m0) / gap) + 1;
  ctx.fillStyle = `rgba(255, 214, 140, ${0.95 - 0.045 * smear})`;
  for (let i = first; i <= last; i++) {
    const x0 = Math.max(left, toX(v, m0 + i * gap + 6 - smear / 2));
    const x1 = Math.min(right, toX(v, m0 + i * gap + 6 + smear / 2));
    if (x1 > x0) ctx.fillRect(x0, roof + 0.75 * ppm, x1 - x0, Math.max(1.6, 0.2 * ppm));
  }
}

/** Stone ring in front of the train at both tunnel mouths */
function drawTunnelMouths(v: View) {
  const { ctx, f, pal, ppm, railY } = v;
  for (const m of TUNNEL_SPAN) {
    const x = toX(v, m);
    if (x < -40 || x > f.width + 40) continue;
    ctx.fillStyle = pal.ballast;
    ctx.fillRect(x - 0.9 * ppm, railY - 7.6 * ppm, 1.8 * ppm, 9 * ppm);
    ctx.fillStyle = pal.ballastDeep;
    ctx.fillRect(x - 1.3 * ppm, railY - 8.1 * ppm, 2.6 * ppm, 0.7 * ppm);
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 0.9 * ppm, railY - (6 - i * 1.3) * ppm, 1.8 * ppm, Math.max(1, 0.1 * ppm));
  }
}

/** Yard details of Bandung seen from the bridge: striped posts and yellow point machines */
function drawBandungYard(v: View) {
  const { ctx, f, ppm, railY } = v;
  for (const m of [BANDUNG_SPAN[0] - 14, BANDUNG_SPAN[0] - 5]) {
    const x = toX(v, m);
    if (x < -30 || x > f.width + 30) continue;
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#22262c' : '#f0c419';
      ctx.fillRect(x - 0.14 * ppm, railY + (1.6 - (i + 1) * 0.75) * ppm, 0.28 * ppm, 0.75 * ppm);
    }
    ctx.fillStyle = '#e5ac1a';
    ctx.fillRect(x + 1.6 * ppm, railY + 1.05 * ppm, 1.5 * ppm, 0.85 * ppm);
  }
}

function drawForeground(v: View, bottomLimit: number) {
  const { ctx, f, pal, ppm, railY } = v;
  const top = railY + 0.95 * ppm;
  const g = ctx.createLinearGradient(0, top, 0, Math.max(top + 1, bottomLimit));
  g.addColorStop(0, pal.ground);
  g.addColorStop(1, pal.groundDeep);
  ctx.fillStyle = g;
  ctx.fillRect(0, top, f.width, f.height - top);

  // Grass tufts pass faster than the track to give depth
  const parallax = 1.35;
  const gap = 2.6;
  const camM = v.camX * parallax;
  ctx.fillStyle = pal.groundDeep;
  const first = Math.floor((camM - v.anchorX / ppm) / gap) - 1;
  const last = Math.ceil((camM + (f.width - v.anchorX) / ppm) / gap) + 1;
  for (let i = first; i <= last; i++) {
    const seed = mod(i * 5381, 13);
    const x = v.anchorX + (i * gap - camM) * ppm;
    const y = top + (1.5 + (seed % 4) * 0.5) * ppm;
    ctx.beginPath();
    ctx.ellipse(x, y, (1 + (seed % 3) * 0.5) * ppm, (0.35 + (seed % 2) * 0.2) * ppm, 0, Math.PI, 0);
    ctx.fill();
  }
}

const CARD_W = 214;
const CARD_H = 124;

/** Degrees to card pixels, so the island and the line keep their real shape */
function geo(lon: number, lat: number): [number, number] {
  return [15 + (lon - 105.1) * 19.4, 48 + (-5.75 - lat) * 21];
}
const JAVA: ReadonlyArray<readonly [number, number]> = [
  [105.2, -6.75], [105.85, -6.05], [106.1, -5.9], [106.8, -6.1], [107.05, -5.93], [107.6, -6.2],
  [108.3, -6.25], [108.6, -6.75], [109.1, -6.85], [109.8, -6.9], [110.4, -6.95], [110.7, -6.45],
  [111, -6.4], [111.3, -6.68], [112.1, -6.9], [112.65, -6.9], [112.8, -7.3], [112.9, -7.65],
  [113.4, -7.75], [113.95, -7.65], [114.42, -7.75], [114.4, -8.3], [114.5, -8.75], [113.7, -8.45],
  [113.1, -8.3], [112.6, -8.42], [111.7, -8.3], [111, -8.25], [110.4, -8.1], [109.6, -7.8],
  [108.9, -7.72], [108.4, -7.8], [107.8, -7.72], [107.3, -7.5], [106.5, -7.4], [106.5, -7],
  [105.9, -6.85],
];
/** Malang, Blitar, Kertosono, Madiun, Solo, Yogyakarta, Kroya, Tasikmalaya, Bandung */
const ROUTE: ReadonlyArray<readonly [number, number]> = [
  [112.63, -7.98], [112.17, -8.1], [112.1, -7.59], [111.52, -7.62], [110.82, -7.56],
  [110.36, -7.79], [109.25, -7.63], [108.22, -7.33], [107.6, -6.91],
];

function routePoint(p: number): [number, number] {
  const seg = clamp01(p) * (ROUTE.length - 1);
  const i = Math.min(ROUTE.length - 2, Math.floor(seg));
  const [ax, ay] = geo(...ROUTE[i]);
  const [bx, by] = geo(...ROUTE[i + 1]);
  return [ax + (bx - ax) * (seg - i), ay + (by - ay) * (seg - i)];
}

function traceRoute(ctx: CanvasRenderingContext2D, to: number) {
  ctx.beginPath();
  for (let i = 0; i <= 48; i++) ctx.lineTo(...routePoint((i / 48) * to));
  ctx.stroke();
}

/** Route card in the corner. It fills the dark of the tunnel while the train crosses Java. */
function drawRouteCard(v: View, t: number) {
  const { ctx, f } = v;
  const { focus } = f;
  const enter = 1 - smooth(getSkyTilt(t) * 1.8);
  if (enter <= 0) return;

  const small = Math.max(0.8, Math.min(1.2, v.basePpm / 13, (focus.h * 0.4) / CARD_H));
  const roomH = v.railY - 7.6 * v.ppm - focus.y;
  const large = Math.max(small, Math.min((focus.w - 20) / CARD_W, roomH / CARD_H, small * 2.4));
  const wide = getMapFocus(t);
  const s = small + (large - small) * wide;
  const w = CARD_W * s;
  const h = CARD_H * s;
  const cornerX = focus.x + focus.w - w;
  const cornerY = focus.y + 4;
  const x = cornerX + (focus.x + (focus.w - w) / 2 - cornerX) * wide;
  const y = cornerY + (focus.y + (roomH - h) / 2 - cornerY) * wide;
  const status = getDutyStatus(t);
  const progress = getRouteProgress(t);
  const code = (f.company?.code ?? 'IRM').slice(0, 4);

  ctx.save();
  ctx.globalAlpha = enter;
  ctx.translate(x, y - (1 - enter) * 10);
  ctx.scale(s, s);
  ctx.shadowColor = 'rgba(8, 20, 42, 0.32)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#fffdf8';
  ctx.beginPath();
  ctx.roundRect(0, 0, CARD_W, CARD_H, 16);
  ctx.fill();
  ctx.shadowColor = 'transparent';

  ctx.textBaseline = 'middle';
  ctx.font = `700 11px ${FONT}`;
  const chipW = ctx.measureText(code).width + 14;
  ctx.fillStyle = f.company?.accentColor ?? '#005a9c';
  ctx.beginPath();
  ctx.roundRect(10, 9, chipW, 19, 7);
  ctx.fill();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(code, 10 + chipW / 2, 19);
  ctx.textAlign = 'left';
  ctx.font = `600 12px ${FONT}`;
  ctx.fillStyle = TONE[status.tone];
  ctx.fillText(status.text, 10 + chipW + 8, 19);

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(8, 36, CARD_W - 16, CARD_H - 44, 10);
  ctx.clip();
  ctx.fillStyle = '#c4e0f0';
  ctx.fillRect(0, 30, CARD_W, CARD_H);
  ctx.fillStyle = '#dfe9cf';
  ctx.strokeStyle = '#b9cda2';
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const [lon, lat] of JAVA) ctx.lineTo(...geo(lon, lat));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineWidth = 5.4;
  ctx.strokeStyle = '#ffffff';
  traceRoute(ctx, 1);
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = '#6faedb';
  traceRoute(ctx, 1);
  if (progress > 0) {
    ctx.strokeStyle = '#005a9c';
    traceRoute(ctx, progress);
  }

  ctx.font = `600 11px ${FONT}`;
  ctx.textAlign = 'center';
  for (const e of [
    { p: 0, label: 'Malang', dy: 15 },
    { p: 1, label: 'Bandung', dy: -13 },
  ]) {
    const [px, py] = routePoint(e.p);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#005a9c';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(px, py, 3.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#22344d';
    ctx.fillText(e.label, px, py + e.dy);
  }
  const [px, py] = routePoint(progress);
  ctx.fillStyle = '#ec7d00';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(px, py, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawEarnings(v: View, t: number) {
  const p = clamp01((t - BANDUNG_AT - 0.5) / 2.6);
  if (p <= 0 || p >= 1) return;
  const { ctx, ppm } = v;
  const size = Math.max(14, 1.3 * v.basePpm);
  const text = '+Rp 186 jt';
  ctx.save();
  ctx.globalAlpha = smooth(p / 0.15) * (1 - smooth((p - 0.78) / 0.22));
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 1.4;
  const x = toX(v, BANDUNG_X - 34);
  const y = v.railY - (4.4 + 1.7 * smooth(p / 0.5)) * ppm;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x - w / 2, y - size * 0.95, w, size * 1.9, size);
  ctx.fill();
  ctx.fillStyle = '#1a7f37';
  ctx.fillText(text, x, y + size * 0.05);
  ctx.restore();
}

/** Paints one frame. Same input, same picture: safe for requestAnimationFrame and for Remotion. */
export function drawDutyDay(ctx: CanvasRenderingContext2D, f: DutySceneFrame): void {
  const { t } = splitLoop(f.timeSec);
  const { focus } = f;
  const basePpm = Math.max(
    5.6,
    Math.min(22, Math.max(focus.w / 56, Math.min(9.6, focus.w / 40)), focus.h / 24)
  );
  const groundPad = 2.4 * basePpm;
  const room = focus.h - groundPad;
  // Wide screens show the whole front of Malang, narrow ones keep to the great gable
  const malangPpm = Math.min(basePpm, room / 26.5, Math.max(focus.w / MALANG_VIEW_M, 6));
  const station = getStationFraming(t);
  const ppm = basePpm / getViewStretch(t) + (malangPpm - basePpm / getViewStretch(t)) * station;

  const viewM = focus.w / ppm;
  const malangM = focus.w / malangPpm;
  const malangX = Math.max((MALANG_SPAN[0] + MALANG_SPAN[1]) / 2, MALANG_SPAN[1] + 5 - malangM / 2);
  const cameraAt = (sec: number) => {
    const follow = getTrainX(sec) - 0.29 * viewM - getCameraLag(sec);
    return follow + (malangX - follow) * getStationFraming(sec);
  };

  const tilt = getSkyTilt(t);
  const railY = focus.y + focus.h - groundPad + tilt * f.height * 1.25;
  const backRailY = railY - TRACK_GAP_M * ppm;
  const v: View = {
    ctx,
    f,
    pal: DUTY_PALETTES[f.theme],
    ppm,
    basePpm,
    camX: cameraAt(t),
    anchorX: focus.x + focus.w / 2,
    camSpeed: Math.abs(cameraAt(t + 0.05) - cameraAt(t)) / 0.05,
    railY,
    backRailY,
    horizonY: backRailY - 2.4 * ppm,
    skyShift: tilt * f.height * 0.16,
  };
  const dpr = ctx.getTransform().a || 1;
  const near = (basePpm / 1.25) * dpr;
  const inBandung = v.camX > (TUNNEL_SPAN[0] + TUNNEL_SPAN[1]) / 2;

  drawSky(v, f.timeSec);
  if (tilt < 1) {
    const ridgeRoom = Math.min(19 * basePpm, focus.h * 0.5);
    drawRidge(v, inBandung ? BANDUNG_FAR : MALANG_FAR, 240, 0.05, ridgeRoom, v.pal.farRidge);
    drawRidge(v, MID_PEAKS, 150, 0.13, ridgeRoom * 0.5, v.pal.midRidge);
    drawCountryside(v);
    drawTelegraph(v);

    drawBuilding(v, 'depotBack', DEPOT_SPAN[0], near);
    drawBuilding(v, 'bandungBack', BANDUNG_SPAN[0], near);
    drawTrack(v, backRailY, false);
    drawDepotFloor(v);
    drawMalangInside(v);
    drawPlatform(v, BANDUNG_SPAN);
    drawTrack(v, railY, true);
    drawForeground(v, f.height);
    drawTunnel(v);

    drawTrain(v, getTrainX(t), t);
    drawTunnelMouths(v);
    drawSignal(v, DEPARTURE_SIGNAL_X, railY, getDepartureSignal(t));

    drawBuilding(v, 'depotFront', DEPOT_SPAN[0], near);
    drawDepotCrew(v, t);
    drawBuilding(v, 'malangFront', MALANG_SPAN[0], malangPpm * dpr);
    drawFlag(v, MALANG_SPAN[0] + 83.1, f.timeSec);
    drawMalangCrowd(v, t);
    drawNearPlatform(v, BANDUNG_SPAN);
    drawBandungCrowd(v, t);
    drawBuilding(v, 'bandungFront', BANDUNG_SPAN[0], near);
    drawBandungYard(v);
    drawEarnings(v, t);
  }
  drawRouteCard(v, t);
}
