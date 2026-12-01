import { describe, it, expect } from 'vitest';
import { Player, type HandResult } from '@kazhudha/shared';
import {
  calculateHandCoins,
  calculateHandXp,
  calculateMatchBonusCoins,
  calculateMatchBonusXp,
  calculatePlayerMatchRewards,
  rankPlayersByTotalScore,
} from '../services/coin-reward.service.js';

describe('coin-reward.service (Coins & XP)', () => {
  describe('per-hand formulas', () => {
    it('should award 8/5/3/1 coins and 8/5/3/1 XP for 1st/2nd/3rd/4th hand positions', () => {
      expect(calculateHandCoins(20)).toBe(8);
      expect(calculateHandCoins(15)).toBe(5);
      expect(calculateHandCoins(10)).toBe(3);
      expect(calculateHandCoins(0)).toBe(1);

      expect(calculateHandXp(20)).toBe(8);
      expect(calculateHandXp(15)).toBe(5);
      expect(calculateHandXp(10)).toBe(3);
      expect(calculateHandXp(0)).toBe(1);
    });
  });

  describe('per-match bonus formulas', () => {
    it('should award 50/25/10/0 coins and 50/25/10/0 XP for tournament ranks 1/2/3/4', () => {
      expect(calculateMatchBonusCoins(1)).toBe(50);
      expect(calculateMatchBonusCoins(2)).toBe(25);
      expect(calculateMatchBonusCoins(3)).toBe(10);
      expect(calculateMatchBonusCoins(4)).toBe(0);
      expect(calculateMatchBonusCoins(99)).toBe(0);

      expect(calculateMatchBonusXp(1)).toBe(50);
      expect(calculateMatchBonusXp(2)).toBe(25);
      expect(calculateMatchBonusXp(3)).toBe(10);
      expect(calculateMatchBonusXp(4)).toBe(0);
      expect(calculateMatchBonusXp(99)).toBe(0);
    });
  });

  describe('calculatePlayerMatchRewards', () => {
    const hands: HandResult[] = [
      {
        handNumber: 1,
        winnerId: 'human',
        kazhudhaPlayerId: 'bot3',
        scores: { human: 20, bot1: 15, bot2: 10, bot3: 0 },
      },
      {
        handNumber: 2,
        winnerId: 'bot1',
        kazhudhaPlayerId: 'human',
        scores: { human: 0, bot1: 20, bot2: 15, bot3: 10 },
      },
      {
        handNumber: 3,
        winnerId: 'bot2',
        kazhudhaPlayerId: 'bot3',
        scores: { human: 10, bot1: 15, bot2: 20, bot3: 0 },
      },
    ];

    it('should sum per-hand coins and XP without match bonus when finalRank is omitted (mid-match)', () => {
      // human: 20 (8) + 0 (1) + 10 (3) = 12
      expect(calculatePlayerMatchRewards(hands, 'human')).toEqual({
        handCoins: 12,
        matchBonusCoins: 0,
        totalCoins: 12,
        handXp: 12,
        matchBonusXp: 0,
        totalXp: 12,
      });
    });

    it('should add tournament rank bonus for both coins and XP when finalRank is provided', () => {
      expect(calculatePlayerMatchRewards(hands, 'human', 1)).toEqual({
        handCoins: 12,
        matchBonusCoins: 50,
        totalCoins: 62,
        handXp: 12,
        matchBonusXp: 50,
        totalXp: 62,
      });
      expect(calculatePlayerMatchRewards(hands, 'human', 2)).toEqual({
        handCoins: 12,
        matchBonusCoins: 25,
        totalCoins: 37,
        handXp: 12,
        matchBonusXp: 25,
        totalXp: 37,
      });
      expect(calculatePlayerMatchRewards(hands, 'human', 3)).toEqual({
        handCoins: 12,
        matchBonusCoins: 10,
        totalCoins: 22,
        handXp: 12,
        matchBonusXp: 10,
        totalXp: 22,
      });
      expect(calculatePlayerMatchRewards(hands, 'human', 4)).toEqual({
        handCoins: 12,
        matchBonusCoins: 0,
        totalCoins: 12,
        handXp: 12,
        matchBonusXp: 0,
        totalXp: 12,
      });
    });
  });

  describe('rankPlayersByTotalScore', () => {
    it('should rank players descending by total score with hand win/kazhudha counts', () => {
      const players = [
        new Player('human', 'You', false),
        new Player('bot1', 'Bot 1', true),
        new Player('bot2', 'Bot 2', true),
        new Player('bot3', 'Bot 3', true),
      ];
      const hands: HandResult[] = [
        {
          handNumber: 1,
          winnerId: 'bot1',
          kazhudhaPlayerId: 'human',
          scores: { human: 0, bot1: 20, bot2: 15, bot3: 10 },
        },
        {
          handNumber: 2,
          winnerId: 'bot1',
          kazhudhaPlayerId: 'bot3',
          scores: { human: 15, bot1: 20, bot2: 10, bot3: 0 },
        },
      ];

      const standings = rankPlayersByTotalScore(players, hands);
      expect(standings.map((s) => [s.player.getId(), s.rank, s.totalScore])).toEqual([
        ['bot1', 1, 40],
        ['bot2', 2, 25],
        ['human', 3, 15],
        ['bot3', 4, 10],
      ]);
      expect(standings[0].handsWon).toBe(2);
      expect(standings[2].handsKazhudha).toBe(1);
    });
  });
});
