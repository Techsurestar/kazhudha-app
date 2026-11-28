/**
 * Rank Progress Models & Definitions for Kazhudha Club
 */

export type CrownColorType = 'gold' | 'silver' | 'purple';

export interface RankTier {
  id: string;
  name: string;
  minXp: number;
  nextXp: number | null;
  crownType: CrownColorType;
  crownColor: string;
  iconSrc?: string;
  description?: string;
}

export interface UserRankProgress {
  currentXp: number;
  currentRank: RankTier;
  nextRank: RankTier | null;
  tierMinXp: number;
  tierTargetXp: number;
  xpInTier: number;
  xpNeededInTier: number;
  progressPercentage: number;
  remainingXp: number;
  isMaxRank: boolean;
}

export const RANK_TIERS: RankTier[] = [
  {
    id: 'novice',
    name: 'Novice',
    minXp: 0,
    nextXp: 500,
    crownType: 'gold',
    crownColor: '#f59e0b',
    iconSrc: 'assets/rookie_crown.webp',
    description: 'Starting tier for every ambitious player.'
  },
  {
    id: 'rookie',
    name: 'Rookie',
    minXp: 500,
    nextXp: 1000,
    crownType: 'gold',
    crownColor: '#f59e0b',
    iconSrc: 'assets/amateur_crown.webp',
    description: 'Proven familiarity with Kazhudha escapes.'
  },
  {
    id: 'amateur',
    name: 'Amateur',
    minXp: 1000,
    nextXp: 1500,
    crownType: 'silver',
    crownColor: '#e2e8f0',
    iconSrc: 'assets/novice_crown.webp',
    description: 'Tactical card play with regular escape wins.'
  },
  {
    id: 'expert',
    name: 'Expert',
    minXp: 1500,
    nextXp: 3000,
    crownType: 'gold',
    crownColor: '#f59e0b',
    iconSrc: 'assets/expert_crown.webp',
    description: 'Master of vettu leads and counter-plays.'
  },
  {
    id: 'master',
    name: 'Master',
    minXp: 3000,
    nextXp: 5000,
    crownType: 'gold',
    crownColor: '#fbbf24',
    iconSrc: 'assets/master_crown.webp',
    description: 'Elite champion of high-stakes tables.'
  },
  {
    id: 'grandmaster',
    name: 'Grandmaster',
    minXp: 5000,
    nextXp: null,
    crownType: 'purple',
    crownColor: '#c084fc',
    iconSrc: 'assets/grandmaster_crown.webp',
    description: 'The pinnacle of Kazhudha prestige.'
  }
];
