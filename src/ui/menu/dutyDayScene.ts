import { DUTY_PALETTES, type DioramaTheme, type DutyPalette } from './dutyDayPalettes';
import {
  ARRIVAL_X,
  ARRIVE_AT,
  COACH_LENGTH_M,
  DEPARTURE_SIGNAL_X,
  DROP_SEC,
  DUTY_LOOP_M,
  DUTY_LOOP_SEC,
  DUTY_TRAIN,
  HOLD_SIGNAL_X,
  clamp01,
  getAssemblyFraming,
  getCameraX,
  getDepartureSignal,
  getDutyClock,
  getDutyStatus,
  getHoldSignal,
  getOvertakerX,
  getRouteProgress,
  getTrainX,
  smooth,
  splitLoop,
  type SignalAspect,
} from './dutyDayTimeline';

export interface SceneRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export type SceneSpriteId = 'loco' | 'coach' | 'diner' | 'emuCab' | 'emuCar';
export type SceneSprites = Partial<Record<SceneSpriteId, CanvasImageSource>>;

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
const SPRITE_W: Record<SceneSpriteId, number> = {
  loco: 688,
  coach: 856,
  diner: 856,
  emuCab: 856,
  emuCar: 856,
};

const TRACK_GAP_M = 4.7;
const POLE_GAP_M = 45;
const FONT = "Outfit, 'DM Sans', system-ui, sans-serif";
const TONE = { info: '#005a9c', warn: '#b45309', good: '#1a7f37' } as const;
const ASPECT_RGB: Record<SignalAspect, readonly [number, number, number]> = {
  red: [255, 77, 77],
  yellow: [255, 197, 61],
  green: [52, 211, 107],
};

/** Volcano-like cones: [centre, height 0..1, half width] in metres of layer space */
const FAR_PEAKS: Array<[number, number, number]> = [
  [18, 0.62, 26],
  [70, 1, 34],
  [122, 0.5, 24],
  [168, 0.82, 30],
  [214, 0.56, 26],
];
const MID_PEAKS: Array<[number, number, number]> = [
  [10, 0.7, 20],
  [48, 0.45, 18],
  [84, 0.9, 24],
  [128, 0.55, 20],
];

interface View {
  ctx: CanvasRenderingContext2D;
  f: DutySceneFrame;
  pal: DutyPalette;
  ppm: number;
  camX: number;
  anchorX: number;
  railY: number;
  backRailY: number;
  horizonY: number;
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
  const { ctx, f, pal, horizonY } = v;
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

  const sunX = f.focus.x + f.focus.w * 0.3;
  const sunY = horizonY - Math.min(f.focus.h * 0.34, 14 * v.ppm);
  const sunR = Math.max(15, 1.9 * v.ppm);
  glowDot(ctx, sunX, sunY, sunR * 6.5, pal.sunGlow, 0.62);
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = pal.cloud;
  for (let i = 0; i < 4; i++) {
    const w = (9 + i * 2.6) * v.ppm;
    const x = mod(i * 0.31 * f.width + timeSec * (4 + i * 1.4), f.width + w * 2) - w;
    const y = f.focus.y + f.focus.h * (0.08 + 0.09 * ((i * 2) % 4));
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
  peaks: Array<[number, number, number]>,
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
    for (const [cx, peak, half] of peaks) {
      const d = Math.abs(mod(m - cx + periodM / 2, periodM) - periodM / 2) / half;
      // Concave slopes with a small flat crater, like Java's stratovolcanoes
      h = Math.max(h, peak * Math.min(0.96, Math.exp(-1.9 * d) * 1.04));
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

function drawCatenary(v: View) {
  const { ctx, f, pal, ppm, backRailY } = v;
  const wireY = backRailY - 5.3 * ppm;
  const first = Math.floor((v.camX - v.anchorX / ppm) / POLE_GAP_M) - 1;
  const last = Math.ceil((v.camX + (f.width - v.anchorX) / ppm) / POLE_GAP_M) + 1;
  ctx.strokeStyle = pal.steel;
  ctx.fillStyle = pal.steel;
  for (let i = first; i <= last; i++) {
    const x = toX(v, i * POLE_GAP_M + 22);
    const next = x + POLE_GAP_M * ppm;
    ctx.fillRect(x, wireY - 1.3 * ppm, Math.max(2, 0.26 * ppm), 6.6 * ppm);
    ctx.fillRect(x, wireY - 0.9 * ppm, 2.2 * ppm, Math.max(1.4, 0.16 * ppm));
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, wireY - 0.9 * ppm);
    ctx.quadraticCurveTo((x + next) / 2, wireY - 0.1 * ppm, next, wireY - 0.9 * ppm);
    ctx.moveTo(x, wireY);
    ctx.lineTo(next, wireY);
    ctx.stroke();
  }
}

function drawStation(
  v: View,
  centreM: number,
  name: string,
  opts: { board?: string | null }
) {
  const { ctx, f, pal, ppm, railY } = v;
  const halfM = 47;
  const x0 = toX(v, centreM - halfM);
  const x1 = toX(v, centreM + halfM);
  if (x1 < -20 || x0 > f.width + 20) return;

  const deckY = railY - 1.05 * ppm;
  const roofY = railY - 6.5 * ppm;
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x0, deckY, x1 - x0, 1.05 * ppm);
  ctx.fillStyle = pal.platformEdge;
  ctx.fillRect(x0, deckY, x1 - x0, Math.max(1.5, 0.16 * ppm));

  for (let m = -halfM + 5; m <= halfM - 5; m += 12) {
    const x = toX(v, centreM + m);
    ctx.fillStyle = pal.steel;
    ctx.fillRect(x, roofY, Math.max(2, 0.32 * ppm), deckY - roofY);
    glowDot(ctx, x + 6 * ppm, roofY + 0.8 * ppm, 3.6 * ppm, LAMP_RGB, pal.glow * 0.42);
    ctx.fillStyle = pal.lamp;
    ctx.fillRect(x + 5.4 * ppm, roofY + 0.5 * ppm, 1.2 * ppm, Math.max(1.5, 0.16 * ppm));
  }

  // Low hipped roof with an orange fascia
  ctx.fillStyle = pal.roof;
  ctx.beginPath();
  ctx.moveTo(x0 - 1.2 * ppm, roofY + 0.45 * ppm);
  ctx.lineTo(x0 + 2.6 * ppm, roofY - 1.3 * ppm);
  ctx.lineTo(x1 - 2.6 * ppm, roofY - 1.3 * ppm);
  ctx.lineTo(x1 + 1.2 * ppm, roofY + 0.45 * ppm);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ec7d00';
  ctx.fillRect(x0 - 1.2 * ppm, roofY + 0.32 * ppm, x1 - x0 + 2.4 * ppm, Math.max(2, 0.22 * ppm));

  // Name board on the roof, clear of the train
  const signSize = Math.max(11, 1.25 * ppm);
  ctx.font = `600 ${signSize}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const text = opts.board ?? name;
  const signW = ctx.measureText(text).width + signSize * 1.7;
  const signH = signSize * 1.75;
  const signX = toX(v, centreM + halfM - 26);
  const signY = roofY - 1.3 * ppm - signH * 0.62;
  ctx.fillStyle = opts.board ? '#1a7f37' : '#0b3a66';
  ctx.beginPath();
  ctx.roundRect(signX - signW / 2, signY - signH / 2, signW, signH, signH * 0.28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, signX, signY + signSize * 0.05);
}

const SHIRTS = ['#ec7d00', '#e8eef5', '#2ea44f', '#f4c95d', '#7cb7e8', '#d9534f', '#c9a4e8', '#f2f2f2'];

function drawPerson(v: View, xM: number, i: number, alpha: number, stepPhase: number) {
  if (alpha <= 0.01) return;
  const { ctx, ppm, railY } = v;
  const x = toX(v, xM);
  const feet = railY + 0.85 * ppm;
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

/** Near platform edge, in front of the train, so people boarding stay in view */
function drawNearPlatform(v: View, centreM: number) {
  const { ctx, f, pal, ppm, railY } = v;
  const x0 = toX(v, centreM - 47);
  const x1 = toX(v, centreM + 47);
  if (x1 < 0 || x0 > f.width) return;
  ctx.fillStyle = pal.platform;
  ctx.fillRect(x0, railY + 0.4 * ppm, x1 - x0, 1.5 * ppm);
  ctx.fillStyle = pal.platformEdge;
  ctx.fillRect(x0, railY + 0.4 * ppm, x1 - x0, Math.max(1.5, 0.17 * ppm));
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.fillRect(x0, railY + 1.45 * ppm, x1 - x0, 0.45 * ppm);
}

function drawWaitingPassengers(v: View, originM: number, t: number) {
  for (let i = 0; i < 8; i++) {
    const wait = originM - 13 - i * 4.7 - (i % 3) * 1.3;
    const door = originM - 18.6 - Math.floor(i / 2) * 10;
    const go = clamp01((t - 11.2 - i * 0.2) / 0.9);
    drawPerson(v, wait + (door - wait) * smooth(go), i, 1 - smooth((go - 0.75) / 0.25), go > 0 && go < 1 ? t * 11 : 0);
  }
}

function drawArrivingPassengers(v: View, t: number) {
  for (let i = 0; i < 8; i++) {
    const go = clamp01((t - ARRIVE_AT - 0.5 - i * 0.16) / 2.6);
    if (go <= 0) continue;
    const door = ARRIVAL_X - 18.6 - Math.floor(i / 2) * 10;
    drawPerson(v, door + (5 + (i % 4) * 2.4) * go, i + 3, smooth(go / 0.12), go < 1 ? t * 11 : 0);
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

function drawUnit(v: View, id: SceneSpriteId, frontM: number, railY: number, flip = false) {
  const { ctx, f, ppm } = v;
  const k = ppm / SPRITE_PPM;
  const w = SPRITE_W[id] * k;
  const x = toX(v, frontM) - (SPRITE_W[id] - SPRITE_COUPLER_X) * k;
  if (x + w < 0 || x > f.width) return;
  const y = railY - SPRITE_RAIL_Y * k;
  const img = v.f.sprites[id];
  if (img) {
    if (flip) {
      ctx.save();
      ctx.translate(x + w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, y, w, SPRITE_H * k);
      ctx.restore();
    } else {
      ctx.drawImage(img, x, y, w, SPRITE_H * k);
    }
    return;
  }
  // Plain body until the sprite has loaded
  const inset = SPRITE_COUPLER_X * k;
  ctx.fillStyle = '#e6eaf0';
  ctx.beginPath();
  ctx.roundRect(x + inset, railY - 3.8 * ppm, w - inset * 2, 2.9 * ppm, 0.5 * ppm);
  ctx.fill();
  ctx.fillStyle = id.startsWith('emu') ? '#d3222f' : '#ec7d00';
  ctx.fillRect(x + inset, railY - 1.7 * ppm, w - inset * 2, 0.4 * ppm);
  ctx.fillStyle = '#1c2432';
  ctx.fillRect(x + inset * 2, railY - 0.9 * ppm, w - inset * 4, 0.7 * ppm);
}

function drawHeadlight(v: View, noseM: number, railY: number) {
  const { ctx, ppm, pal } = v;
  const x = toX(v, noseM) - 0.3 * ppm;
  const y = railY - 1.9 * ppm;
  const len = 13 * ppm;
  const beam = ctx.createLinearGradient(x, 0, x + len, 0);
  beam.addColorStop(0, `rgba(255, 240, 200, ${0.5 * pal.glow})`);
  beam.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(x, y - 0.15 * ppm);
  ctx.lineTo(x + len, y - 1.5 * ppm);
  ctx.lineTo(x + len, y + 1.9 * ppm);
  ctx.lineTo(x, y + 0.2 * ppm);
  ctx.closePath();
  ctx.fill();
  glowDot(ctx, x, y, 1.5 * ppm, BEAM_RGB, 0.35 + 0.6 * pal.glow);
}

function drawPlayerTrain(v: View, noseM: number, t: number) {
  const { ctx, ppm, railY } = v;
  let front = noseM;
  for (const unit of DUTY_TRAIN) {
    const drop = clamp01((t - unit.dropAt) / DROP_SEC);
    if (drop <= 0) {
      // Blueprint slot: shows what the player is about to build
      const show = smooth((t - 4.6) / 0.5);
      if (show > 0) {
        const x = toX(v, front - unit.lengthM) + 0.35 * ppm;
        ctx.save();
        ctx.globalAlpha = show;
        ctx.fillStyle = 'rgba(125, 211, 252, 0.2)';
        ctx.strokeStyle = '#d6f1ff';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.roundRect(x, railY - 3.9 * ppm, (unit.lengthM - 0.7) * ppm, 3.7 * ppm, 0.5 * ppm);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else {
      const lift = (1 - smooth(drop)) * 5 * ppm;
      ctx.save();
      ctx.globalAlpha = smooth(drop / 0.5);
      drawUnit(v, unit.id, front, railY - lift);
      ctx.restore();
      const snap = clamp01((t - unit.dropAt - DROP_SEC) / 0.45);
      if (snap > 0 && snap < 1 && unit.id !== 'loco') {
        ctx.strokeStyle = `rgba(255, 214, 122, ${1 - snap})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(toX(v, front), railY - 0.8 * ppm, (0.6 + 1.8 * snap) * ppm, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    front -= unit.lengthM;
  }
  if (t > DUTY_TRAIN[0].dropAt + DROP_SEC) drawHeadlight(v, noseM, railY);
}

function drawOvertaker(v: View, noseM: number) {
  const units: Array<[SceneSpriteId, boolean]> = [
    ['emuCab', false],
    ['emuCar', false],
    ['emuCar', false],
    ['emuCab', true],
  ];
  units.forEach(([id, flip], i) => drawUnit(v, id, noseM - i * COACH_LENGTH_M, v.backRailY, flip));
  drawHeadlight(v, noseM, v.backRailY);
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
/** Jakarta sits on the north coast, Bandung in the hills to the south-east */
const ROUTE_PTS: ReadonlyArray<readonly [number, number]> = [
  [34, 58],
  [66, 57],
  [92, 66],
  [112, 82],
  [142, 80],
  [178, 92],
];

function routePoint(p: number): [number, number] {
  const seg = clamp01(p) * (ROUTE_PTS.length - 1);
  const i = Math.min(ROUTE_PTS.length - 2, Math.floor(seg));
  const [ax, ay] = ROUTE_PTS[i];
  const [bx, by] = ROUTE_PTS[i + 1];
  return [ax + (bx - ax) * (seg - i), ay + (by - ay) * smooth(seg - i)];
}

function traceRoute(ctx: CanvasRenderingContext2D, to: number) {
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const [px, py] = routePoint((i / 40) * to);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
}

/**
 * Route card. It opens large while the relation is being planned, then moves to the corner and
 * keeps showing where the train is.
 */
function drawRouteCard(v: View, t: number) {
  const { ctx, f } = v;
  const { focus } = f;
  const enter = smooth((t - 0.2) / 0.6) * (1 - smooth((t - 33.2) / 0.8));
  if (enter <= 0) return;

  const small = Math.max(0.88, Math.min(1.2, v.ppm / 13));
  const large = Math.min((focus.w - 20) / CARD_W, (focus.h * 0.62) / CARD_H, small * 1.75);
  const planning = 1 - smooth((t - 4.4) / 0.9);
  const s = small + (Math.max(small, large) - small) * planning;
  const w = CARD_W * s;
  const h = CARD_H * s;
  const cornerX = focus.x + focus.w - w;
  const cornerY = focus.y + 4;
  const x = cornerX + (focus.x + (focus.w - w) / 2 - cornerX) * planning;
  const y = cornerY + (focus.y + (focus.h * 0.72 - h) / 2 - cornerY) * planning;
  const status = getDutyStatus(t);
  const progress = getRouteProgress(t);
  const code = (f.company?.code ?? 'SPR').slice(0, 4);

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
  ctx.textAlign = 'right';
  ctx.fillStyle = '#334155';
  ctx.fillText(getDutyClock(t), CARD_W - 11, 19);

  // Map: sea to the north, land with a few hills
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(8, 36, CARD_W - 16, CARD_H - 44, 10);
  ctx.clip();
  ctx.fillStyle = '#c4e0f0';
  ctx.fillRect(0, 30, CARD_W, CARD_H);
  ctx.fillStyle = '#dfe9cf';
  ctx.beginPath();
  ctx.moveTo(0, 50);
  ctx.bezierCurveTo(30, 42, 44, 54, 70, 46);
  ctx.bezierCurveTo(104, 36, 118, 54, 150, 52);
  ctx.bezierCurveTo(176, 50, 190, 58, CARD_W, 54);
  ctx.lineTo(CARD_W, CARD_H);
  ctx.lineTo(0, CARD_H);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#c9d8b3';
  for (const [hx, hy, r] of [[128, 104, 15], [152, 108, 19], [84, 110, 14]] as const) {
    ctx.beginPath();
    ctx.moveTo(hx - r, hy + 8);
    ctx.lineTo(hx, hy - r * 0.62);
    ctx.lineTo(hx + r, hy + 8);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const drawn = smooth((t - 1) / 2.2);
  if (drawn > 0) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#ffffff';
    traceRoute(ctx, drawn);
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#6faedb';
    traceRoute(ctx, drawn);
  }
  if (progress > 0) {
    ctx.strokeStyle = '#005a9c';
    traceRoute(ctx, progress);
  }

  ctx.font = `600 11px ${FONT}`;
  const ends = [
    { p: 0, label: 'Gambir', align: 'left', dx: -10, show: smooth((t - 0.6) / 0.4) },
    { p: 1, label: 'Bandung', align: 'right', dx: 14, show: smooth((t - 3) / 0.4) },
  ] as const;
  for (const e of ends) {
    const [px, py] = routePoint(e.p);
    ctx.globalAlpha = enter * e.show;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#005a9c';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(px, py, 4.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = e.align;
    ctx.fillStyle = '#22344d';
    ctx.fillText(e.label, px + e.dx, py + 15);
  }
  ctx.globalAlpha = enter;
  if (t > DUTY_TRAIN[0].dropAt) {
    const [px, py] = routePoint(progress);
    ctx.fillStyle = status.tone === 'warn' ? '#c81e2b' : '#ec7d00';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

function drawEarnings(v: View, t: number) {
  const p = clamp01((t - ARRIVE_AT - 0.5) / 2.3);
  if (p <= 0 || p >= 1) return;
  const { ctx, ppm } = v;
  const size = Math.max(14, 1.55 * ppm);
  const text = '+Rp 48 jt';
  ctx.save();
  ctx.globalAlpha = smooth(p / 0.15) * (1 - smooth((p - 0.78) / 0.22));
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + size * 1.4;
  const x = toX(v, ARRIVAL_X - 24);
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
  const { loop, t } = splitLoop(f.timeSec);
  const origin = loop * DUTY_LOOP_M;
  const ppm = Math.max(5.6, Math.min(22, Math.max(f.focus.w / 56, Math.min(9.6, f.focus.w / 40)), f.focus.h / 24));
  const railY = f.focus.y + f.focus.h - 2.2 * ppm;
  const backRailY = railY - TRACK_GAP_M * ppm;
  const v: View = {
    ctx,
    f,
    pal: DUTY_PALETTES[f.theme],
    ppm,
    camX: origin + getCameraX(t) - (getAssemblyFraming(t) * 0.19 * f.focus.w) / ppm,
    anchorX: f.focus.x + f.focus.w * 0.79,
    railY,
    backRailY,
    horizonY: backRailY - 2.4 * ppm,
  };

  drawSky(v, f.timeSec);
  const ridgeRoom = Math.min(19 * ppm, f.focus.h * 0.5);
  drawRidge(v, FAR_PEAKS, 240, 0.05, ridgeRoom, v.pal.farRidge);
  drawRidge(v, MID_PEAKS, 150, 0.13, ridgeRoom * 0.5, v.pal.midRidge);
  drawCountryside(v);
  drawTrack(v, backRailY, false);
  drawCatenary(v);

  const overtaker = getOvertakerX(t);
  if (overtaker !== null) drawOvertaker(v, origin + overtaker);

  // Neighbouring loops only ever show their first or last moment, which keeps the seam invisible
  for (let k = loop - 1; k <= loop + 1; k++) {
    const local = k < loop ? DUTY_LOOP_SEC : k > loop ? 0 : t;
    const o = k * DUTY_LOOP_M;
    drawStation(v, o - 38, 'GAMBIR', {});
    drawStation(v, o + ARRIVAL_X - 38, 'BANDUNG', {
      board: local >= ARRIVE_AT + 0.3 ? 'TEPAT WAKTU' : null,
    });
  }
  drawTrack(v, railY, true);
  for (let k = loop - 1; k <= loop + 1; k++) {
    const local = k < loop ? DUTY_LOOP_SEC : k > loop ? 0 : t;
    const o = k * DUTY_LOOP_M;
    drawPlayerTrain(v, o + getTrainX(local), local);
    drawSignal(v, o + DEPARTURE_SIGNAL_X, railY, getDepartureSignal(local));
    drawSignal(v, o + HOLD_SIGNAL_X, railY, getHoldSignal(local));
  }
  drawForeground(v, f.height);

  const local: View = { ...v, camX: v.camX - origin };
  for (let k = loop - 1; k <= loop + 1; k++) {
    drawNearPlatform(v, k * DUTY_LOOP_M - 38);
    drawNearPlatform(v, k * DUTY_LOOP_M + ARRIVAL_X - 38);
    drawWaitingPassengers(v, k * DUTY_LOOP_M, k < loop ? DUTY_LOOP_SEC : k > loop ? 0 : t);
  }
  drawArrivingPassengers(local, t);
  drawEarnings(local, t);
  drawRouteCard(v, t);
}
