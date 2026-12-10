import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getResearchDetailPosition, ResearchComponentThumbnail } from './ResearchDetailCard';

describe('Research detail layout', () => {
  const card = { width: 420, height: 480 };
  const desktop = { width: 1200, height: 720 };

  it('places previews beside either edge of the focused node and clamps their height', () => {
    expect(getResearchDetailPosition({ left: 150, right: 350, top: 100, bottom: 200 }, card, desktop))
      .toEqual({ left: 358, top: 100 });
    expect(getResearchDetailPosition({ left: 900, right: 1100, top: 550, bottom: 650 }, card, desktop))
      .toEqual({ left: 472, top: 228 });
  });

  it('puts the detail at the bottom of a narrow screen', () => {
    const anchor = { left: 35, right: 165, top: 230, bottom: 300 };
    expect(getResearchDetailPosition(anchor, { width: 336, height: 520 }, { width: 360, height: 600 }))
      .toEqual({ left: 12, top: 68 });
  });

  it('centers the detail cleanly inside safe dock bounds when anchor is panned off-screen', () => {
    const safeDesktop = { width: 1200, height: 640 };
    expect(getResearchDetailPosition(null, card, safeDesktop)).toEqual({ left: 390, top: 80 });
  });

  it('maps components to the correct sprite atlas and cell', () => {
    const rolling = renderToStaticMarkup(<ResearchComponentThumbnail art="bogie" />);
    const infrastructure = renderToStaticMarkup(<ResearchComponentThumbnail art="catenary" />);
    expect(rolling).toContain('rolling-stock-atlas.webp');
    expect(rolling).toContain('background-position:50% 0%');
    expect(infrastructure).toContain('infrastructure-atlas.webp');
    expect(infrastructure).toContain('background-position:50% 50%');
  });
});
