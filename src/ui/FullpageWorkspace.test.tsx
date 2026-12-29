import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { createNewGame } from '../sim/engine';
import { useGameStore } from '../store/useGameStore';
import { DepotFuelPanel } from './DepotFuelPanel';
import { FleetPanel } from './FleetPanel';
import { PriceTag } from './PriceTag';
import { StaffFinancePanel } from './StaffFinancePanel';
import { Station3DCinematicBar } from './Station3DCinematicBar';
import { Station3DTrainCard } from './Station3DTrainCard';
import { TopBar } from './TopBar';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

function mockStore(patch: object = {}) {
  const game = createNewGame(
    {
      name: 'PT Sepur Nusantara',
      code: 'SN',
      primaryColor: '#184a8c',
      accentColor: '#f37021',
      tempoMode: 'realistic',
      startingHub: 'west',
      createdAtRealMs: 0,
    },
    1000,
    77
  );
  const base: Record<string, unknown> = {
    game: { ...game, tutorialStep: 'done' },
    activePanel: null,
    muted: false,
    timeSpeedMultiplier: 1,
    dialogueMinimized: true,
    trackEditor: { active: false },
    ...patch,
  };
  // Actions are not called while rendering, so any missing one may be a plain function
  const store = new Proxy(base, {
    get: (target, key: string) => (key in target ? target[key] : /^(set|open|clear|toggle|adjust|reset|buy|focus)/.test(key) ? vi.fn() : undefined),
  }) as unknown as ReturnType<typeof useGameStore.getState>;
  vi.mocked(useGameStore).mockImplementation((select) => select(store));
}

describe('full-page menus', () => {
  it.each([
    ['Armada', <FleetPanel />],
    ['Depo &amp; Balai Yasa', <DepotFuelPanel />],
    ['Keuangan &amp; SDM', <StaffFinancePanel />],
  ])('renders %s as a full page with one shared header', (title, panel) => {
    mockStore();
    const html = renderToStaticMarkup(panel);
    expect(html).toContain('fullpage-workspace');
    expect(html).toContain(`<span class="fullpage-title-text">${title}</span>`);
    expect(html).toContain('fullpage-back-btn');
    expect(html).toContain('info-guide-btn');
    expect(html).toContain('ui-price-tag-prefix">Kas');
    expect(html).not.toContain('game-panel-backdrop');
  });

  it('shows an empty balance as Rp 0, and a free item as Gratis', () => {
    expect(renderToStaticMarkup(<PriceTag amount={0} total />)).toContain('Rp 0');
    expect(renderToStaticMarkup(<PriceTag amount={0} />)).toContain('Gratis');
    expect(renderToStaticMarkup(<PriceTag amount={2_500_000_000} signed />)).toContain('+Rp');
  });
});

describe('top bar and 3D view controls', () => {
  it('keeps the four secondary actions out of the main row on phones', () => {
    mockStore();
    const html = renderToStaticMarkup(<TopBar />);
    expect(html.match(/topbar-icon-btn is-secondary/g)).toHaveLength(4);
    expect(html).toContain('aria-label="Menu lainnya"');
    expect(html).toContain('aria-expanded="false"');
  });

  it('offers time, weather, camera and the way back in cinematic mode', () => {
    const noop = () => undefined;
    const html = renderToStaticMarkup(
      <Station3DCinematicBar
        clock="06:30"
        paused
        raining={false}
        cameraLabel="Peron"
        onTogglePause={noop}
        onToggleWeather={noop}
        onNextCamera={noop}
        onExit={noop}
      />
    );
    for (const text of ['06:30', 'Cerah', 'Peron', 'Menu']) expect(html).toContain(text);
  });

  it('shows the detail button only for trains of the player', () => {
    const noop = () => undefined;
    const train = {
      trainsetId: 't1',
      name: 'Argo Uji',
      routeName: 'Parahyangan Uji',
      statusLabel: 'Boarding',
      speedKmh: 0,
      carriageSpecIds: ['K3_STD', 'P_POWER'],
    } as unknown as Parameters<typeof Station3DTrainCard>[0]['train'];
    const card = (onOpenDetail?: () => void) =>
      renderToStaticMarkup(
        <Station3DTrainCard
          train={train}
          trackLabel="J2"
          isFollowed={false}
          onToggleFollow={noop}
          onOpenDetail={onOpenDetail}
          onClose={noop}
        />
      );
    expect(card(noop)).toContain('Detail');
    expect(card()).not.toContain('Detail');
    expect(card()).toContain('2 kereta');
    expect(card()).not.toContain('km/jam');
  });
});
