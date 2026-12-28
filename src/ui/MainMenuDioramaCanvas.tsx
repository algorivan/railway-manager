import { useEffect, useRef, type RefObject } from 'react';
import { assetUrl } from '../utils/assetUrl';
import { DUTY_PALETTES, type DioramaTheme } from './menu/dutyDayPalettes';
import { drawDutyDay, type SceneRect, type SceneSpriteId, type SceneSprites } from './menu/dutyDayScene';
import { DUTY_STILL_SEC, getBeatIndex, splitLoop } from './menu/dutyDayTimeline';

export type { DioramaTheme } from './menu/dutyDayPalettes';

const SPRITE_PATHS: Record<SceneSpriteId, string> = {
  loco: '/assets/trains/v2/cc206-side-right.webp',
  coach: '/assets/trains/v2/k1-gen-3-side-right.webp',
  diner: '/assets/trains/v2/m1-restorasi-ssng-side-right.webp',
  emuCab: '/assets/trains/v2/krl-cli-tc-side-right.webp',
  emuCar: '/assets/trains/v2/krl-cli-m-side-right.webp',
};

interface MainMenuDioramaCanvasProps {
  theme: DioramaTheme;
  /** Free area of the menu. The scene is framed to stay inside this element. */
  focusRef: RefObject<HTMLElement | null>;
  paused?: boolean;
  /** Show one frame instead of the animation */
  still?: boolean;
  /** 0 = follow the display */
  maxFps?: number;
  companyCode?: string | null;
  companyColor?: string | null;
  onBeatChange?: (beatIndex: number) => void;
}

/** Colours a sprite once so per-frame drawing stays a plain image copy */
function tintSprite(img: HTMLImageElement, tint: string): CanvasImageSource {
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth;
  canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return img;
  ctx.drawImage(img, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

export function MainMenuDioramaCanvas({
  theme,
  focusRef,
  paused = false,
  still = false,
  maxFps = 0,
  companyCode = null,
  companyColor = null,
  onBeatChange,
}: MainMenuDioramaCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const timeRef = useRef(0);
  const imagesRef = useRef<Partial<Record<SceneSpriteId, HTMLImageElement>>>({});
  const onBeatChangeRef = useRef(onBeatChange);
  onBeatChangeRef.current = onBeatChange;

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const running = !paused && !still;
    const minFrameMs = maxFps > 0 ? 1000 / maxFps - 2 : 0;

    let disposed = false;
    let rafId = 0;
    let lastTs = 0;
    let beat = -1;
    let width = 0;
    let height = 0;
    let focus: SceneRect = { x: 0, y: 0, w: 1, h: 1 };
    const sprites: SceneSprites = {};

    const paint = () => {
      const timeSec = still ? DUTY_STILL_SEC : timeRef.current;
      const nextBeat = getBeatIndex(splitLoop(timeSec).t);
      if (nextBeat !== beat) {
        beat = nextBeat;
        onBeatChangeRef.current?.(beat);
      }
      drawDutyDay(ctx, {
        width,
        height,
        focus,
        timeSec,
        theme,
        sprites,
        company: companyCode
          ? { code: companyCode, accentColor: companyColor || '#ec7d00' }
          : null,
      });
    };

    const measure = () => {
      const box = canvas.getBoundingClientRect();
      const free = focusRef.current?.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      focus = free
        ? { x: free.left - box.left, y: free.top - box.top, w: free.width, h: free.height }
        : { x: 0, y: 0, w: width, h: height };
      paint();
    };

    const tick = (now: number) => {
      if (disposed) return;
      rafId = window.requestAnimationFrame(tick);
      if (now - lastTs < minFrameMs) return;
      // Long gaps (hidden tab, busy CPU) must not skip parts of the story
      timeRef.current += Math.min(0.05, lastTs ? (now - lastTs) / 1000 : 0);
      lastTs = now;
      paint();
    };

    for (const id of Object.keys(SPRITE_PATHS) as SceneSpriteId[]) {
      const img = imagesRef.current[id] ?? new Image();
      const apply = () => {
        if (disposed || !img.naturalWidth) return;
        sprites[id] = tintSprite(img, DUTY_PALETTES[theme].trainTint);
        if (!running) paint();
      };
      if (!imagesRef.current[id]) {
        img.decoding = 'async';
        img.src = assetUrl(SPRITE_PATHS[id]);
        imagesRef.current[id] = img;
      }
      if (img.complete) apply();
      else img.addEventListener('load', apply, { once: true });
    }

    measure();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(canvas);
    if (focusRef.current) observer?.observe(focusRef.current);
    if (running) rafId = window.requestAnimationFrame(tick);

    return () => {
      disposed = true;
      observer?.disconnect();
      window.cancelAnimationFrame(rafId);
    };
  }, [theme, paused, still, maxFps, companyCode, companyColor, focusRef]);

  return <canvas ref={canvasRef} className="mm-diorama-canvas" aria-hidden="true" />;
}
