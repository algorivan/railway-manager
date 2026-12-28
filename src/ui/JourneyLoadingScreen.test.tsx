import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { useGameStore } from '../store/useGameStore';
import { JourneyLoadingGate, JourneyLoadingScreen } from './JourneyLoadingScreen';
import type { LaunchState } from './menu/journeyStages';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

const launch: LaunchState = {
  kind: 'load',
  title: 'Jawa Ekspres',
  stage: 'offline',
  percent: 40,
  fromMenu: true,
  covered: false,
  done: false,
};

function mockStore(state: Record<string, unknown>) {
  vi.mocked(useGameStore).mockImplementation(((selector: (s: unknown) => unknown) =>
    selector({ launch: null, mapReady: false, showMainMenu: false, ...state })) as never);
}

describe('JourneyLoadingScreen', () => {
  it('shows the company, the real stage with its percentage, and the stops already reached', () => {
    const html = renderToStaticMarkup(<JourneyLoadingScreen launch={launch} theme="dusk" />);
    expect(html).toContain('Jawa Ekspres');
    expect(html).toContain('Menjalankan dinas selama Anda pergi');
    expect(html).toContain('40%');
    expect(html).toContain('aria-valuenow="48"');
    expect(html.match(/jl-stop is-done/g)).toHaveLength(2);
    expect(html).toContain('/assets/trains/v2/cc206-side-right.webp');
    expect(html).not.toContain('%BASE_URL%');
  });

  it('leaves only when the map has drawn, or when the player is back on the title screen', () => {
    mockStore({});
    expect(renderToStaticMarkup(<JourneyLoadingGate />)).toBe('');
    mockStore({ launch: { ...launch, stage: 'map', percent: null, done: true } });
    expect(renderToStaticMarkup(<JourneyLoadingGate />)).not.toContain('is-leaving');
    mockStore({ launch: { ...launch, stage: 'map', percent: null, done: true }, mapReady: true });
    expect(renderToStaticMarkup(<JourneyLoadingGate />)).toContain('is-leaving');
    mockStore({ launch: { ...launch, done: true }, showMainMenu: true });
    expect(renderToStaticMarkup(<JourneyLoadingGate />)).toContain('is-leaving');
  });
});
