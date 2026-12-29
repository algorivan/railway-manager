import { useRef } from 'react';
import type { GameState } from '../sim/types';
import { isTickedGame } from '../store/tickedGames';
import { useGameStore } from '../store/useGameStore';

/**
 * The current game for a menu, following the clock at most once per `intervalMs`.
 * Anything the player does shows at once: only updates from simulation ticks are paced.
 * With `pauseUnderPanel` the game stands still while a full-page menu is open, and catches up a moment after it
 * closes, so the work does not land on the frame that brings the map back.
 */
export function usePacedGame(intervalMs = 1000, pauseUnderPanel = false): GameState | null {
  const shown = useRef<{ game: GameState | null; atMs: number }>({ game: null, atMs: 0 });
  return useGameStore((s) => {
    const next = s.game;
    const prev = shown.current;
    const nowMs = performance.now();
    if (pauseUnderPanel && s.activePanel && prev.game) {
      prev.atMs = nowMs;
      return prev.game;
    }
    if (next === prev.game) return next;
    if (
      next &&
      prev.game &&
      isTickedGame(next) &&
      nowMs - prev.atMs < intervalMs &&
      s.timeSpeedMultiplier !== 0
    ) {
      return prev.game;
    }
    shown.current = { game: next, atMs: nowMs };
    return next;
  });
}
