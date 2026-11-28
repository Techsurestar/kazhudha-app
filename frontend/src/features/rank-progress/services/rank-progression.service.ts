import { Injectable } from '@angular/core';
import { RankTier, RANK_TIERS, UserRankProgress } from '../models/rank-progress.model';

/**
 * Pure calculation function to map any accumulated XP value to UserRankProgress.
 */
export function calculateRankProgress(rawXp: number): UserRankProgress {
  const currentXp = Math.max(0, Math.floor(rawXp || 0));

  // Determine current tier (highest tier where currentXp >= minXp)
  let currentIndex = 0;
  for (let i = RANK_TIERS.length - 1; i >= 0; i--) {
    if (currentXp >= RANK_TIERS[i].minXp) {
      currentIndex = i;
      break;
    }
  }

  const currentRank = RANK_TIERS[currentIndex];
  const isMaxRank = currentIndex === RANK_TIERS.length - 1;
  const nextRank = isMaxRank ? null : RANK_TIERS[currentIndex + 1];

  const tierMinXp = currentRank.minXp;
  const tierTargetXp = nextRank ? nextRank.minXp : currentRank.minXp;

  if (isMaxRank) {
    return {
      currentXp,
      currentRank,
      nextRank: null,
      tierMinXp,
      tierTargetXp,
      xpInTier: currentXp - tierMinXp,
      xpNeededInTier: 0,
      progressPercentage: 100,
      remainingXp: 0,
      isMaxRank: true
    };
  }

  const xpNeededInTier = tierTargetXp - tierMinXp;
  const xpInTier = Math.min(xpNeededInTier, currentXp - tierMinXp);
  const progressPercentage = xpNeededInTier > 0 
    ? Math.min(100, Math.max(0, Math.round((xpInTier / xpNeededInTier) * 100))) 
    : 100;
  const remainingXp = Math.max(0, tierTargetXp - currentXp);

  return {
    currentXp,
    currentRank,
    nextRank,
    tierMinXp,
    tierTargetXp,
    xpInTier,
    xpNeededInTier,
    progressPercentage,
    remainingXp,
    isMaxRank: false
  };
}

@Injectable({
  providedIn: 'root'
})
export class RankProgressionService {
  /**
   * Returns all 6 predefined rank tiers in ascending order.
   */
  getTiers(): RankTier[] {
    return RANK_TIERS;
  }

  /**
   * Calculates progress details for given XP.
   */
  getProgress(xp: number): UserRankProgress {
    return calculateRankProgress(xp);
  }

  /**
   * Determines status of a specific tier against the user's current XP:
   *  - 'completed': The user has surpassed this tier's threshold.
   *  - 'current': The user is currently in this tier.
   *  - 'locked': A future locked tier yet to be unlocked.
   */
  getTierStatus(tier: RankTier, currentXp: number): 'completed' | 'current' | 'locked' {
    const xp = Math.max(0, Math.floor(currentXp || 0));

    if (tier.nextXp !== null && xp >= tier.nextXp) {
      return 'completed';
    }

    if (xp >= tier.minXp && (tier.nextXp === null || xp < tier.nextXp)) {
      return 'current';
    }

    return 'locked';
  }
}
