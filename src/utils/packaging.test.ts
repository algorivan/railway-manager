import { describe, expect, it } from 'vitest';
import { assetUrl } from './assetUrl';
import { compareSemver } from './nativePlatform';

describe('Packaging Helpers (PWA Subpath Assets & Semver Update Check)', () => {
  it('resolves static asset paths cleanly without double slashes', () => {
    expect(assetUrl('/assets/trains/coach-k3-std-side.png')).toBe(
      '/assets/trains/coach-k3-std-side.png'
    );
    expect(assetUrl('audio/ui_click.mp3')).toBe('/audio/ui_click.mp3');
  });

  it('compares semver release tags accurately for Android APK update notifications', () => {
    expect(compareSemver('v0.2.0', '0.1.0')).toBeGreaterThan(0);
    expect(compareSemver('0.1.1', '0.1.0')).toBeGreaterThan(0);
    expect(compareSemver('v0.1.0', '0.1.0')).toBe(0);
    expect(compareSemver('0.0.9', '0.1.0')).toBeLessThan(0);
    expect(compareSemver('v1.0.0', '0.9.9')).toBeGreaterThan(0);
  });
});
