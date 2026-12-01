import type {
  HandResult,
  MatchRewardsSummaryDTO,
  Player,
} from '@kazhudha/shared';

export const HAND_REWARD_BY_POSITION = {
  FIRST: 8,
  SECOND: 5,
  THIRD: 3,
  FOURTH: 1,
} as const;

export const HAND_COINS_BY_POSITION = HAND_REWARD_BY_POSITION;
export const HAND_XP_BY_POSITION = HAND_REWARD_BY_POSITION;

export const MATCH_BONUS_BY_RANK: Record<number, number> = {
  1: 50,
  2: 25,
  3: 10,
  4: 0,
};

export const MATCH_BONUS_COINS_BY_RANK = MATCH_BONUS_BY_RANK;
export const MATCH_BONUS_XP_BY_RANK = MATCH_BONUS_BY_RANK;

/**
 * Calculates per-hand reward (coins or XP) from the player's hand score.
 * Formula: 20 pts -> 8, 15 pts -> 5, 10 pts -> 3, 0 pts -> 1.
 */
function calculatePositionReward(score: number): number {
  if (score >= 20) return HAND_REWARD_BY_POSITION.FIRST;
  if (score >= 15) return HAND_REWARD_BY_POSITION.SECOND;
  if (score >= 10) return HAND_REWARD_BY_POSITION.THIRD;
  return HAND_REWARD_BY_POSITION.FOURTH;
}

/**
 * Calculates tournament completion bonus (coins or XP) from final match rank (1..4).
 * Formula: Rank 1 -> 50, Rank 2 -> 25, Rank 3 -> 10, Rank 4 -> 0.
 */
function calculateRankBonus(rank: number): number {
  return MATCH_BONUS_BY_RANK[rank] ?? 0;
}

export function calculateHandCoins(score: number): number {
  return calculatePositionReward(score);
}

export function calculateMatchBonusCoins(rank: number): number {
  return calculateRankBonus(rank);
}

export function calculateHandXp(score: number): number {
  return calculatePositionReward(score);
}

export function calculateMatchBonusXp(rank: number): number {
  return calculateRankBonus(rank);
}

export interface PlayerMatchStanding {
  player: Player;
  rank: 1 | 2 | 3 | 4;
  totalScore: number;
  handsWon: number;
  handsKazhudha: number;
}

/**
 * Aggregates tournament scores and ranks players descending by total score.
 */
export function rankPlayersByTotalScore(
  players: readonly Player[],
  hands: readonly HandResult[]
): PlayerMatchStanding[] {
  const totals: Record<string, number> = {};
  const handsWonCount: Record<string, number> = {};
  const handsKazhudhaCount: Record<string, number> = {};

  for (const p of players) {
    totals[p.getId()] = 0;
    handsWonCount[p.getId()] = 0;
    handsKazhudhaCount[p.getId()] = 0;
  }

  for (const hand of hands) {
    for (const [pId, score] of Object.entries(hand.scores)) {
      totals[pId] = (totals[pId] || 0) + score;
    }
    if (hand.winnerId) {
      handsWonCount[hand.winnerId] = (handsWonCount[hand.winnerId] || 0) + 1;
    }
    if (hand.kazhudhaPlayerId) {
      handsKazhudhaCount[hand.kazhudhaPlayerId] =
        (handsKazhudhaCount[hand.kazhudhaPlayerId] || 0) + 1;
    }
  }

  const sortedPlayers = [...players].sort(
    (a, b) => (totals[b.getId()] || 0) - (totals[a.getId()] || 0)
  );

  return sortedPlayers.map((player, index) => ({
    player,
    rank: (index + 1) as 1 | 2 | 3 | 4,
    totalScore: totals[player.getId()] || 0,
    handsWon: handsWonCount[player.getId()] || 0,
    handsKazhudha: handsKazhudhaCount[player.getId()] || 0,
  }));
}

/**
 * Calculates total coins and XP for a player across completed hands plus optional
 * final tournament rank bonus (applied once the tournament is complete).
 */
export function calculatePlayerMatchRewards(
  hands: readonly HandResult[],
  playerId: string,
  finalRank?: number
): MatchRewardsSummaryDTO {
  let handCoins = 0;
  let handXp = 0;
  for (const hand of hands) {
    const score = hand.scores?.[playerId] ?? 0;
    handCoins += calculateHandCoins(score);
    handXp += calculateHandXp(score);
  }

  const matchBonusCoins =
    finalRank !== undefined ? calculateMatchBonusCoins(finalRank) : 0;
  const matchBonusXp =
    finalRank !== undefined ? calculateMatchBonusXp(finalRank) : 0;

  return {
    handCoins,
    matchBonusCoins,
    totalCoins: handCoins + matchBonusCoins,
    handXp,
    matchBonusXp,
    totalXp: handXp + matchBonusXp,
  };
}

export const calculatePlayerMatchCoins = calculatePlayerMatchRewards;
