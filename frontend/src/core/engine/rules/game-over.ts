import type { GameState } from '../types/game-state.js';

export function isGameOver(state: GameState): boolean {
  // A hand cannot end while a trick is still in progress on the table pile,
  // because remaining active players can still Vettu a player who just shed their last card.
  if (state.getTablePile().length > 0) {
    return false;
  }

  const activePlayersCount = state
    .getPlayers()
    .filter((p) => !p.hasGottenAway()).length;
  return activePlayersCount <= 1;
}
