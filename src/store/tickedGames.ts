import type { GameState } from '../sim/types';

const tickedGames = new WeakSet<GameState>();

/** Marks a state as the result of the clock moving on, as opposed to something the player did. */
export function markTickedGame(game: GameState): void {
  tickedGames.add(game);
}

export function isTickedGame(game: GameState): boolean {
  return tickedGames.has(game);
}
