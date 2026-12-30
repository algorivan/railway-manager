import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDioramaThemeForHour, resolveDioramaTheme } from './dutyDayPalettes';

const bootScript = readFileSync('src/boot/bootInline.js', 'utf-8');

/** Runs the inline script from index.html the way a browser would */
function runBootTheme(hour: number, saved: string | null) {
  const classes = new Set<string>();
  const shell = {
    dataset: {} as { theme?: string },
    classList: { add: (c: string) => classes.add(c) },
    querySelector: () => ({ addEventListener: () => undefined }),
  };
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 0, 5, hour, 30));
  new Function('document', 'localStorage', 'window', bootScript)(
    { getElementById: () => shell, querySelector: () => null },
    { getItem: () => saved },
    { addEventListener: () => undefined }
  );
  return { theme: shell.dataset.theme, still: classes.has('is-still') };
}

describe('time of day on the title and loading screens', () => {
  afterEach(() => vi.useRealTimers());

  it('follows the device clock unless the player picked one', () => {
    expect(resolveDioramaTheme('auto', 7)).toBe('morning');
    expect(resolveDioramaTheme('auto', 17)).toBe('dusk');
    expect(resolveDioramaTheme('auto', 23)).toBe('night');
    expect(resolveDioramaTheme('night', 7)).toBe('night');
  });

  it('gives the pre-JavaScript loading screen the same theme for every hour', () => {
    for (let hour = 0; hour < 24; hour++) {
      expect(runBootTheme(hour, null).theme).toBe(getDioramaThemeForHour(hour));
    }
    expect(runBootTheme(8, '{"defaultDioramaTheme":"night","reduceMotion":true}')).toEqual({
      theme: 'night',
      still: true,
    });
    expect(runBootTheme(8, 'not json').theme).toBe('dusk');
  });
});
