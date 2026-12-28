import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { geoToIso } from './isoProjection';

/** Metropolitan areas of Java: [lat, lng, radiusX, radiusY] with radii in world pixels. */
export const URBAN_ZONES: ReadonlyArray<readonly [number, number, number, number]> = [
  [-6.2, 106.86, 76, 42], // Jabodetabek
  [-6.91, 107.6, 52, 30], // Bandung Raya
  [-6.71, 108.55, 32, 20], // Cirebon
  [-6.98, 110.42, 48, 26], // Semarang
  [-7.78, 110.37, 44, 24], // Yogyakarta
  [-7.56, 110.82, 38, 22], // Solo
  [-7.28, 112.74, 66, 36], // Surabaya-Sidoarjo
  [-7.97, 112.64, 40, 22], // Malang
];

function smoothstep(from: number, to: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
}

/** City light strength for an hour of the day: lights come on over dusk and go out over dawn. */
export function computeCityLightStrength(hour: number): number {
  return hour < 12 ? 1 - smoothstep(4.75, 6, hour) : smoothstep(17.6, 19, hour);
}

/** Layer opacity at a camera zoom: close up, glow softens and dots vanish before turning into blobs. */
export function computeCityLightZoomFade(cameraScale: number): { glow: number; dots: number } {
  return {
    glow: 1 - 0.8 * smoothstep(3, 14, cameraScale),
    dots: 1 - smoothstep(3.5, 8, cameraScale),
  };
}

function createGlowTexture(): Texture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Texture.EMPTY;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255, 255, 255, 1)');
  gradient.addColorStop(0.35, 'rgba(255, 255, 255, 0.55)');
  gradient.addColorStop(0.7, 'rgba(255, 255, 255, 0.14)');
  gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return Texture.from(canvas);
}

type MapTheme = 'light' | 'dark';

/** Halo and core of each city. The light map is dimmed by a night overlay, so it needs paler tints. */
const GLOW_LAYERS: ReadonlyArray<{
  spread: number;
  tint: Record<MapTheme, number>;
  alpha: Record<MapTheme, number>;
}> = [
  { spread: 1.75, tint: { light: 0xffc966, dark: 0xf59e0b }, alpha: { light: 0.62, dark: 0.5 } },
  { spread: 0.95, tint: { light: 0xffe58c, dark: 0xfde68a }, alpha: { light: 0.8, dark: 0.62 } },
];

export interface CityNightLights {
  container: Container;
  /** Cheap enough to call every frame: only opacities change. */
  update(hour: number, cameraScale: number, theme: MapTheme): void;
  destroy(): void;
}

/** Warm glow and street-light specks over Java's cities, fading in at dusk and out at dawn. */
export function createCityNightLights(): CityNightLights {
  const container = new Container();
  const glowLayer = new Container();
  const dots = new Graphics();
  container.addChild(glowLayer, dots);
  container.visible = false;

  const glowTexture = createGlowTexture();
  let seed = 20260;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (const [lat, lng, radiusX, radiusY] of URBAN_ZONES) {
    const { x, y } = geoToIso(lat, lng);
    for (const { spread } of GLOW_LAYERS) {
      const glow = new Sprite(glowTexture);
      glow.anchor.set(0.5);
      glow.position.set(x, y);
      glow.width = radiusX * spread * 2;
      glow.height = radiusY * spread * 2;
      glowLayer.addChild(glow);
    }

    const count = Math.round((radiusX * radiusY) / 18);
    for (let i = 0; i < count; i++) {
      // Squaring the radius packs lights towards the city centre
      const distance = random() ** 1.6 * 1.15;
      const angle = random() * Math.PI * 2;
      dots
        .circle(
          x + Math.cos(angle) * distance * radiusX,
          y + Math.sin(angle) * distance * radiusY,
          0.35 + random() * 0.55
        )
        .fill({ color: random() > 0.3 ? 0xfff3c4 : 0xffd08a, alpha: 0.55 + random() * 0.4 });
    }
  }

  let appliedTheme: MapTheme | null = null;
  let appliedScale = NaN;
  return {
    container,
    update(hour, cameraScale, theme) {
      const strength = computeCityLightStrength(hour);
      container.visible = strength > 0.01;
      if (!container.visible) return;
      if (theme !== appliedTheme) {
        appliedTheme = theme;
        glowLayer.children.forEach((glow, index) => {
          const layer = GLOW_LAYERS[index % GLOW_LAYERS.length];
          glow.tint = layer.tint[theme];
          glow.alpha = layer.alpha[theme];
        });
      }
      container.alpha = strength;
      if (cameraScale === appliedScale) return;
      appliedScale = cameraScale;
      const fade = computeCityLightZoomFade(cameraScale);
      glowLayer.alpha = fade.glow;
      dots.alpha = fade.dots;
      dots.visible = fade.dots > 0.01;
    },
    destroy() {
      container.destroy({ children: true });
      if (glowTexture !== Texture.EMPTY) glowTexture.destroy(true);
    },
  };
}
