import { SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { getSupabaseClient } from '../config/supabase.js';
import { CoinLedgerService } from './coin-ledger.service.js';
import { XpLedgerService } from './xp-ledger.service.js';
import {
  calculatePlayerMatchRewards,
  rankPlayersByTotalScore,
} from './coin-reward.service.js';
import type { GameSession, UserSessionMetadata } from './session-manager.js';

export class MatchPersistenceService {
  private readonly supabase: SupabaseClient;
  private readonly coinLedger: CoinLedgerService;
  private readonly xpLedger: XpLedgerService;

  constructor(
    supabaseClient?: SupabaseClient,
    coinLedgerService?: CoinLedgerService,
    xpLedgerService?: XpLedgerService
  ) {
    this.supabase = supabaseClient ?? getSupabaseClient();
    this.coinLedger = coinLedgerService ?? new CoinLedgerService(this.supabase);
    this.xpLedger = xpLedgerService ?? new XpLedgerService(this.supabase);
  }

  /**
   * Initializes a new tournament match and its 4 participants in public.matches and public.match_participants.
   */
  public async initMatch(
    session: GameSession,
    userMetadata?: UserSessionMetadata
  ): Promise<{ matchId: string; participantMap: Map<string, string> } | null> {
    try {
      const matchId = randomUUID();
      const participantMap = new Map<string, string>();

      // Generate UUIDs for each participant
      for (const p of session.getPlayers()) {
        participantMap.set(p.getId(), randomUUID());
      }

      // 1. Insert Match
      const { error: matchError } = await this.supabase.from('matches').insert({
        id: matchId,
        tournament_mode: 'SINGLE_PLAYER',
        status: 'IN_PROGRESS',
        target_score: 100,
        total_hands: 0,
        created_by: userMetadata?.userId || null,
        started_at: new Date().toISOString(),
      });

      if (matchError) {
        console.error('MatchPersistenceService: Error inserting match:', matchError);
        return null;
      }

      // 2. Insert Participants
      const participantsData = session.getPlayers().map((p, index) => {
        const participantId = participantMap.get(p.getId())!;
        const isHuman = !p.isBot;
        return {
          id: participantId,
          match_id: matchId,
          user_id: isHuman ? userMetadata?.userId || null : null,
          player_type: isHuman ? (userMetadata?.userId ? 'HUMAN' : 'GUEST') : 'BOT',
          seat_index: index,
          display_name: isHuman
            ? userMetadata?.displayName || p.getName()
            : p.getName(),
          final_score: 0,
          is_winner: false,
          is_kazhudha: false,
          hands_won: 0,
          hands_kazhudha: 0,
          xp_earned: 0,
          coins_earned: 0,
        };
      });

      const { error: participantsError } = await this.supabase
        .from('match_participants')
        .insert(participantsData);

      if (participantsError) {
        console.error(
          'MatchPersistenceService: Error inserting participants:',
          participantsError
        );
        return null;
      }

      session.matchId = matchId;
      session.participantMap = participantMap;
      if (userMetadata) {
        session.userMetadata = userMetadata;
      }
      return { matchId, participantMap };
    } catch (err) {
      console.error('MatchPersistenceService.initMatch exception:', err);
      return null;
    }
  }

  /**
   * Records a completed hand into public.match_hands and public.match_hand_scores.
   */
  public async recordHandResult(session: GameSession): Promise<string | null> {
    try {
      if (!session.matchId || session.participantMap.size === 0) {
        return null;
      }

      const hands = session.getHands();
      if (hands.length === 0) return null;
      const currentHand = hands[hands.length - 1];
      const handNumber = currentHand.handNumber;
      const handId = randomUUID();

      const leadParticipantId = session.startingPlayerId
        ? session.participantMap.get(session.startingPlayerId) || null
        : null;

      const firstEscapeParticipantId = currentHand.winnerId
        ? session.participantMap.get(currentHand.winnerId) || null
        : null;

      const kazhudhaParticipantId = currentHand.kazhudhaPlayerId
        ? session.participantMap.get(currentHand.kazhudhaPlayerId) || null
        : null;

      // 1. Insert match hand
      const { error: handError } = await this.supabase.from('match_hands').insert({
        id: handId,
        match_id: session.matchId,
        hand_number: handNumber,
        lead_participant_id: leadParticipantId,
        first_escape_participant_id: firstEscapeParticipantId,
        kazhudha_participant_id: kazhudhaParticipantId,
        vettu_count: session.currentHandVettuCount,
        started_at: new Date(session.handStartTime || Date.now()).toISOString(),
        ended_at: new Date().toISOString(),
      });

      if (handError) {
        console.error('MatchPersistenceService: Error inserting hand:', handError);
        return null;
      }

      // 2. Insert match hand scores for all players
      const escapedIds = session.getGameState().getEscapedPlayerIds();
      const scoresData = session.getPlayers().map((p) => {
        const participantId = session.participantMap.get(p.getId())!;
        const escapeIndex = escapedIds.indexOf(p.getId());
        const escapeRank = escapeIndex !== -1 ? escapeIndex + 1 : 4;
        const score = currentHand.scores[p.getId()] ?? 0;
        const isKazhudha = p.getId() === currentHand.kazhudhaPlayerId;

        return {
          id: randomUUID(),
          hand_id: handId,
          participant_id: participantId,
          escape_rank: escapeRank,
          score_awarded: score,
          cards_remaining: isKazhudha ? p.getHand().length : 0,
          vettus_performed: session.currentHandVettusPerformed[p.getId()] || 0,
          vettus_received: session.currentHandVettusReceived[p.getId()] || 0,
          is_kazhudha: isKazhudha,
        };
      });

      const { error: scoresError } = await this.supabase
        .from('match_hand_scores')
        .insert(scoresData);

      if (scoresError) {
        console.error(
          'MatchPersistenceService: Error inserting hand scores:',
          scoresError
        );
      }

      // 3. Update total_hands count on match
      await this.supabase
        .from('matches')
        .update({ total_hands: handNumber })
        .eq('id', session.matchId);

      return handId;
    } catch (err) {
      console.error('MatchPersistenceService.recordHandResult exception:', err);
      return null;
    }
  }

  /**
   * Finalizes the tournament when target score is reached.
   * Updates public.matches, public.match_participants, and user profile statistics in public.profiles.
   */
  public async completeMatch(session: GameSession): Promise<void> {
    try {
      if (!session.matchId || session.participantMap.size === 0) return;

      const hands = session.getHands();
      const standings = rankPlayersByTotalScore(session.getPlayers(), hands);

      const winnerStanding = standings[0];
      const kazhudhaStanding = standings[standings.length - 1];

      const winnerParticipantId =
        session.participantMap.get(winnerStanding.player.getId()) || null;
      const kazhudhaParticipantId =
        session.participantMap.get(kazhudhaStanding.player.getId()) || null;

      // Coin & XP rewards = per-hand (8/5/3/1) + tournament rank bonus (50/25/10/0)
      // Calculated in backend as single source of truth; ledger inserts sync public.profiles.

      // 1. Update participant records
      let humanPlayerWinner = false;
      let humanPlayerHandCoins = 0;
      let humanPlayerMatchBonusCoins = 0;
      let humanPlayerCoins = 0;
      let humanPlayerHandXp = 0;
      let humanPlayerMatchBonusXp = 0;
      let humanPlayerXp = 0;
      let humanPlayerRank: 1 | 2 | 3 | 4 = 4;

      for (const standing of standings) {
        const { player, rank, totalScore, handsWon, handsKazhudha } = standing;
        const participantId = session.participantMap.get(player.getId());
        if (!participantId) continue;

        const isWinner = rank === 1;
        const isKazhudha = rank === 4;
        const playerRewards = calculatePlayerMatchRewards(
          hands,
          player.getId(),
          rank
        );

        if (!player.isBot && session.userMetadata?.userId) {
          humanPlayerWinner = isWinner;
          humanPlayerHandCoins = playerRewards.handCoins;
          humanPlayerMatchBonusCoins = playerRewards.matchBonusCoins;
          humanPlayerCoins = playerRewards.totalCoins;
          humanPlayerHandXp = playerRewards.handXp;
          humanPlayerMatchBonusXp = playerRewards.matchBonusXp;
          humanPlayerXp = playerRewards.totalXp;
          humanPlayerRank = rank;
        }

        await this.supabase
          .from('match_participants')
          .update({
            final_score: totalScore,
            final_rank: rank,
            is_winner: isWinner,
            is_kazhudha: isKazhudha,
            hands_won: handsWon,
            hands_kazhudha: handsKazhudha,
            coins_earned: playerRewards.totalCoins,
            xp_earned: playerRewards.totalXp,
          })
          .eq('id', participantId);
      }

      // 2. Update match status to COMPLETED
      await this.supabase
        .from('matches')
        .update({
          status: 'COMPLETED',
          winner_participant_id: winnerParticipantId,
          kazhudha_participant_id: kazhudhaParticipantId,
          completed_at: new Date().toISOString(),
          total_hands: hands.length,
        })
        .eq('id', session.matchId);

      // 3. Update match counters & credit coins/XP via ledgers for authenticated human player
      // public.profiles.xp is synced atomically by `trg_sync_profile_xp` on xp_transactions insert
      // public.profiles.coins is maintained atomically via `CoinLedgerService` (`transact_player_coins`)
      if (session.userMetadata?.userId) {
        await this.updateUserProfile(
          session.userMetadata.userId,
          humanPlayerWinner
        );

        if (humanPlayerCoins > 0) {
          const coinResult = await this.coinLedger.creditCoins(
            session.userMetadata.userId,
            humanPlayerCoins,
            'MATCH_WIN',
            session.matchId,
            `Match completed (Rank #${humanPlayerRank}: ${humanPlayerHandCoins} hand + ${humanPlayerMatchBonusCoins} match bonus)`,
            `match_complete:${session.matchId}:${session.userMetadata.userId}`,
            {
              matchId: session.matchId,
              rank: humanPlayerRank,
              totalHands: hands.length,
              handCoins: humanPlayerHandCoins,
              matchBonusCoins: humanPlayerMatchBonusCoins,
            }
          );

          if (!coinResult.success) {
            console.error(
              'MatchPersistenceService: Failed to credit match coins:',
              coinResult.error
            );
          }
        }

        if (humanPlayerXp > 0) {
          const xpResult = await this.xpLedger.creditXp(
            session.userMetadata.userId,
            humanPlayerXp,
            'TOURNAMENT_WIN',
            session.matchId,
            `Match completed (Rank #${humanPlayerRank}: ${humanPlayerHandXp} hand + ${humanPlayerMatchBonusXp} match bonus)`
          );

          if (!xpResult.success) {
            console.error(
              'MatchPersistenceService: Failed to credit match XP:',
              xpResult.error
            );
          }
        }
      }
    } catch (err) {
      console.error('MatchPersistenceService.completeMatch exception:', err);
    }
  }

  /**
   * Marks a match as abandoned in public.matches.
   * Does NOT alter user profile points, XP, or rank.
   */
  public async abandonMatch(session: GameSession): Promise<void> {
    try {
      if (!session.matchId) return;

      await this.supabase
        .from('matches')
        .update({
          status: 'ABANDONED',
          completed_at: new Date().toISOString(),
        })
        .eq('id', session.matchId);
    } catch (err) {
      console.error('MatchPersistenceService.abandonMatch exception:', err);
    }
  }

  private async updateUserProfile(
    userId: string,
    isWinner: boolean
  ): Promise<void> {
    try {
      const { data: profile, error } = await this.supabase
        .from('profiles')
        .select('matches_played, matches_won')
        .eq('id', userId)
        .single();

      if (error || !profile) {
        console.warn('Could not fetch profile to update stats:', error);
        return;
      }

      const newMatchesPlayed = (profile.matches_played || 0) + 1;
      const newMatchesWon = (profile.matches_won || 0) + (isWinner ? 1 : 0);

      // Note: `xp` is updated atomically by `trg_sync_profile_xp` and
      // `coins` is updated atomically by `CoinLedgerService` (`transact_player_coins`).
      await this.supabase
        .from('profiles')
        .update({
          matches_played: newMatchesPlayed,
          matches_won: newMatchesWon,
          updated_at: new Date().toISOString(),
        })
        .eq('id', userId);
    } catch (err) {
      console.error('Error updating user profile:', err);
    }
  }
}
