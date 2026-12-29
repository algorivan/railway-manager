import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameState } from '../sim/types';
import { markTickedGame } from '../store/tickedGames';
import { useGameStore } from '../store/useGameStore';
import { usePacedGame } from './usePacedGame';

vi.mock('../store/useGameStore', () => ({ useGameStore: vi.fn() }));

type Snapshot = { game: GameState | null; activePanel: string | null; timeSpeedMultiplier: number };

/** Mounts the hook and returns its selector, so store updates can be replayed against it */
function mountSelector(pauseUnderPanel = false): (s: Partial<Snapshot>) => GameState | null {
  let selector: (s: Snapshot) => unknown = () => null;
  vi.mocked(useGameStore).mockImplementation(((select: typeof selector) => {
    selector = select;
    return null;
  }) as never);
  const Probe = () => {
    usePacedGame(1000, pauseUnderPanel);
    return null;
  };
  renderToStaticMarkup(<Probe />);
  return (s) =>
    selector({ game: null, activePanel: null, timeSpeedMultiplier: 1, ...s }) as GameState | null;
}

const makeGame = (ticked: boolean) => {
  const game = {} as GameState;
  if (ticked) markTickedGame(game);
  return game;
};

describe('usePacedGame', () => {
  let nowMs = 0;
  beforeEach(() => {
    nowMs = 5000;
    vi.spyOn(performance, 'now').mockImplementation(() => nowMs);
  });

  it('holds clock updates until the interval has passed', () => {
    const read = mountSelector();
    const first = makeGame(true);
    const second = makeGame(true);
    expect(read({ game: first })).toBe(first);
    nowMs += 500;
    expect(read({ game: second })).toBe(first);
    nowMs += 500;
    expect(read({ game: second })).toBe(second);
  });

  it('shows what the player did, a paused clock and a closed game at once', () => {
    const read = mountSelector();
    const first = makeGame(true);
    const action = makeGame(false);
    const paused = makeGame(true);
    read({ game: first });
    expect(read({ game: action })).toBe(action);
    expect(read({ game: paused, timeSpeedMultiplier: 0 })).toBe(paused);
    expect(read({ game: null })).toBeNull();
  });

  it('stands still under a full-page menu and catches up after it closes', () => {
    const read = mountSelector(true);
    const before = makeGame(true);
    const after = makeGame(true);
    read({ game: before });
    nowMs += 60_000;
    expect(read({ game: after, activePanel: 'fleet' })).toBe(before);
    expect(read({ game: after })).toBe(before);
    nowMs += 1000;
    expect(read({ game: after })).toBe(after);
  });
});
