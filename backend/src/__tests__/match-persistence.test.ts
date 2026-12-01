import { describe, it, expect, vi } from 'vitest';
import { MatchPersistenceService } from '../services/match-persistence.service.js';
import { GameSession } from '../services/session-manager.js';
import { GameState, Player } from '@kazhudha/shared';

describe('MatchPersistenceService', () => {
  function createMockSupabase() {
    const tableData: Record<string, any[]> = {
      matches: [],
      match_participants: [],
      match_hands: [],
      match_hand_scores: [],
      coin_transactions: [],
      xp_transactions: [],
      profiles: [
        {
          id: 'test-user-123',
          xp: 150,
          coins: 50,
          level: 1,
          matches_played: 2,
          matches_won: 1,
        },
      ],
    };

    const mockClient: any = {
      rpc: vi.fn((fnName: string, params: Record<string, any>) => {
        if (fnName !== 'transact_player_coins') {
          return Promise.resolve({ data: null, error: { message: `Unknown RPC: ${fnName}` } });
        }

        if (params.p_idempotency_key) {
          const existing = tableData.coin_transactions.find(
            (tx) => tx.idempotency_key === params.p_idempotency_key
          );
          if (existing) {
            return Promise.resolve({
              data: [
                {
                  transaction_id: existing.id,
                  new_balance: existing.balance_after,
                  already_processed: true,
                },
              ],
              error: null,
            });
          }
        }

        const profile = tableData.profiles.find((p) => p.id === params.p_user_id);
        if (!profile) {
          return Promise.resolve({
            data: null,
            error: { message: `Profile with ID ${params.p_user_id} not found` },
          });
        }

        const balanceBefore = Number(profile.coins || 0);
        const balanceAfter = balanceBefore + Number(params.p_amount);
        if (balanceAfter < 0) {
          return Promise.resolve({
            data: null,
            error: { message: 'Insufficient coins' },
          });
        }

        profile.coins = balanceAfter;
        const txId = `tx-${tableData.coin_transactions.length + 1}`;
        tableData.coin_transactions.push({
          id: txId,
          user_id: params.p_user_id,
          amount: params.p_amount,
          balance_before: balanceBefore,
          balance_after: balanceAfter,
          category: params.p_category,
          transaction_type: params.p_tx_type,
          reference_id: params.p_reference_id,
          description: params.p_description,
          idempotency_key: params.p_idempotency_key,
          metadata: params.p_metadata,
        });

        return Promise.resolve({
          data: [
            {
              transaction_id: txId,
              new_balance: balanceAfter,
              already_processed: false,
            },
          ],
          error: null,
        });
      }),
      from: vi.fn((table: string) => {
        return {
          insert: vi.fn((data: any) => {
            if (table === 'xp_transactions') {
              const duplicate = tableData.xp_transactions.find(
                (tx) =>
                  tx.user_id === data.user_id &&
                  tx.source_type === data.source_type &&
                  tx.reference_id === data.reference_id
              );
              if (duplicate) {
                return {
                  select: vi.fn(() => ({
                    single: vi.fn(() =>
                      Promise.resolve({
                        data: null,
                        error: { code: '23505', message: 'duplicate key' },
                      })
                    ),
                  })),
                };
              }

              const row = {
                id: `xp-tx-${tableData.xp_transactions.length + 1}`,
                ...data,
              };
              tableData.xp_transactions.push(row);

              // Simulate PostgreSQL trigger `trg_sync_profile_xp` on xp_transactions INSERT
              const profile = tableData.profiles.find(
                (pr: any) => pr.id === data.user_id
              );
              if (profile) {
                profile.xp = (profile.xp || 0) + Number(data.amount);
              }

              return {
                select: vi.fn(() => ({
                  single: vi.fn(() =>
                    Promise.resolve({ data: { id: row.id }, error: null })
                  ),
                })),
              };
            }

            if (Array.isArray(data)) {
              tableData[table]?.push(...data);
            } else {
              tableData[table]?.push(data);
            }
            return Promise.resolve({ data, error: null });
          }),
          update: vi.fn((updateData: any) => {
            return {
              eq: vi.fn((col: string, val: any) => {
                const target = tableData[table]?.find((row) => row[col] === val);
                if (target) {
                  Object.assign(target, updateData);
                }
                return Promise.resolve({ data: updateData, error: null });
              }),
            };
          }),
          select: vi.fn((_cols: string) => {
            return {
              eq: vi.fn((col: string, val: any) => {
                return {
                  single: vi.fn(() => {
                    const row = tableData[table]?.find((r) => r[col] === val);
                    return Promise.resolve({ data: row || null, error: null });
                  }),
                };
              }),
            };
          }),
        };
      }),
    };

    return { mockClient, tableData };
  }

  function setupSession() {
    const p1 = new Player('human', 'Ramesh', false);
    const p2 = new Player('bot1', 'Velsamy', true);
    const p3 = new Player('bot2', 'Muthu', true);
    const p4 = new Player('bot3', 'Chellappa', true);
    const players = [p1, p2, p3, p4];
    const state = new GameState(players);
    const session = new GameSession('session-test-1', state, players);
    return { session, players, state };
  }

  it('should initialize match and participants in Supabase', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);
    const { session } = setupSession();

    const result = await service.initMatch(session, {
      userId: 'test-user-123',
      displayName: 'Ramesh',
      avatarUrl: '/avatar/custom.webp',
    });

    expect(result).toBeDefined();
    expect(result?.matchId).toBeDefined();
    expect(result?.participantMap.size).toBe(4);

    expect(tableData.matches.length).toBe(1);
    expect(tableData.matches[0].tournament_mode).toBe('SINGLE_PLAYER');
    expect(tableData.matches[0].status).toBe('IN_PROGRESS');
    expect(tableData.matches[0].created_by).toBe('test-user-123');

    expect(tableData.match_participants.length).toBe(4);
    const humanParticipant = tableData.match_participants.find(
      (p) => p.player_type === 'HUMAN'
    );
    expect(humanParticipant).toBeDefined();
    expect(humanParticipant.user_id).toBe('test-user-123');
    expect(humanParticipant.display_name).toBe('Ramesh');
    expect(humanParticipant.seat_index).toBe(0);
  });

  it('should record completed hand into match_hands and match_hand_scores', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);
    const { session, players, state } = setupSession();

    // 1. Init match
    await service.initMatch(session, { userId: 'test-user-123' });

    // 2. Simulate hand outcome
    // human escapes 1st, bot1 escapes 2nd, bot2 escapes 3rd, bot3 is donkey
    players[0].setHasGottenAway(true);
    state.getEscapedPlayerIds().push('human');
    players[1].setHasGottenAway(true);
    state.getEscapedPlayerIds().push('bot1');
    players[2].setHasGottenAway(true);
    state.getEscapedPlayerIds().push('bot2');
    players[3].addCard({ suit: 'SPADES', rank: 'KING' }); // left with card

    session.recordVettu('human', 'bot2');
    session.recordCurrentHand();

    // 3. Record hand result
    const handId = await service.recordHandResult(session);

    expect(handId).toBeDefined();
    expect(tableData.match_hands.length).toBe(1);
    expect(tableData.match_hands[0].hand_number).toBe(1);
    expect(tableData.match_hands[0].vettu_count).toBe(1);

    expect(tableData.match_hand_scores.length).toBe(4);
    const humanScore = tableData.match_hand_scores.find(
      (s) => s.participant_id === session.participantMap.get('human')
    );
    expect(humanScore).toBeDefined();
    expect(humanScore.score_awarded).toBe(20);
    expect(humanScore.escape_rank).toBe(1);
    expect(humanScore.vettus_performed).toBe(1);

    const bot3Score = tableData.match_hand_scores.find(
      (s) => s.participant_id === session.participantMap.get('bot3')
    );
    expect(bot3Score).toBeDefined();
    expect(bot3Score.is_kazhudha).toBe(true);
    expect(bot3Score.score_awarded).toBe(0);
    expect(bot3Score.cards_remaining).toBe(1);
  });

  it('should complete tournament, rank participants and update user profile stats', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);
    const { session } = setupSession();

    await service.initMatch(session, {
      userId: 'test-user-123',
      displayName: 'Ramesh',
    });

    // Simulate 5 hands so human reaches >= 100
    for (let h = 1; h <= 5; h++) {
      session.hands.push({
        handNumber: h,
        winnerId: 'human',
        scores: {
          human: 20,
          bot1: 15,
          bot2: 10,
          bot3: 0,
        },
        kazhudhaPlayerId: 'bot3',
      });
    }

    expect(session.isTournamentOver()).toBe(true);

    await service.completeMatch(session);

    // 1. Verify Match completed
    expect(tableData.matches[0].status).toBe('COMPLETED');
    expect(tableData.matches[0].winner_participant_id).toBe(
      session.participantMap.get('human')
    );
    expect(tableData.matches[0].kazhudha_participant_id).toBe(
      session.participantMap.get('bot3')
    );

    // 2. Verify human participant rank & rewards
    const humanParticipant = tableData.match_participants.find(
      (p) => p.player_type === 'HUMAN'
    );
    expect(humanParticipant.final_score).toBe(100);
    expect(humanParticipant.final_rank).toBe(1);
    expect(humanParticipant.is_winner).toBe(true);
    // 5 hands * 8 (1st in each hand) + 50 tournament Rank 1 bonus = 90 XP & 90 coins
    expect(humanParticipant.xp_earned).toBe(90);
    expect(humanParticipant.coins_earned).toBe(90);
    expect(humanParticipant.hands_won).toBe(5);

    // 3. Verify user profile was updated & coin/XP ledgers recorded transactions
    const profile = tableData.profiles[0];
    expect(profile.matches_played).toBe(3); // was 2, +1
    expect(profile.matches_won).toBe(2); // was 1, +1
    expect(profile.xp).toBe(240); // was 150, +90
    expect(profile.coins).toBe(140); // was 50, +90

    expect(mockClient.rpc).toHaveBeenCalledWith('transact_player_coins', {
      p_user_id: 'test-user-123',
      p_amount: 90,
      p_category: 'EARNED',
      p_tx_type: 'MATCH_WIN',
      p_description: 'Match completed (Rank #1: 40 hand + 50 match bonus)',
      p_reference_id: session.matchId,
      p_idempotency_key: `match_complete:${session.matchId}:test-user-123`,
      p_metadata: {
        matchId: session.matchId,
        rank: 1,
        totalHands: 5,
        handCoins: 40,
        matchBonusCoins: 50,
      },
    });
    expect(tableData.coin_transactions).toHaveLength(1);
    expect(tableData.coin_transactions[0]).toMatchObject({
      user_id: 'test-user-123',
      amount: 90,
      balance_before: 50,
      balance_after: 140,
      category: 'EARNED',
      transaction_type: 'MATCH_WIN',
      reference_id: session.matchId,
    });
    expect(tableData.xp_transactions).toHaveLength(1);
    expect(tableData.xp_transactions[0]).toMatchObject({
      user_id: 'test-user-123',
      amount: 90,
      source_type: 'TOURNAMENT_WIN',
      reference_id: session.matchId,
    });
  });

  it('should award per-hand coins and XP only (0 match bonus) when human finishes Rank 4', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);
    const { session } = setupSession();

    await service.initMatch(session, {
      userId: 'test-user-123',
      displayName: 'Ramesh',
    });

    for (let h = 1; h <= 5; h++) {
      session.hands.push({
        handNumber: h,
        winnerId: 'bot1',
        scores: {
          human: 0,
          bot1: 20,
          bot2: 15,
          bot3: 10,
        },
        kazhudhaPlayerId: 'human',
      });
    }

    await service.completeMatch(session);

    const humanParticipant = tableData.match_participants.find(
      (p) => p.player_type === 'HUMAN'
    );
    expect(humanParticipant.final_rank).toBe(4);
    // 5 hands * 1 (4th in each hand) + 0 tournament Rank 4 bonus = 5 coins & 5 XP
    expect(humanParticipant.coins_earned).toBe(5);
    expect(humanParticipant.xp_earned).toBe(5);

    expect(mockClient.rpc).toHaveBeenCalledWith('transact_player_coins', {
      p_user_id: 'test-user-123',
      p_amount: 5,
      p_category: 'EARNED',
      p_tx_type: 'MATCH_WIN',
      p_description: 'Match completed (Rank #4: 5 hand + 0 match bonus)',
      p_reference_id: session.matchId,
      p_idempotency_key: `match_complete:${session.matchId}:test-user-123`,
      p_metadata: {
        matchId: session.matchId,
        rank: 4,
        totalHands: 5,
        handCoins: 5,
        matchBonusCoins: 0,
      },
    });
    expect(tableData.coin_transactions).toHaveLength(1);
    expect(tableData.xp_transactions).toHaveLength(1);
    expect(tableData.xp_transactions[0]).toMatchObject({
      user_id: 'test-user-123',
      amount: 5,
      source_type: 'TOURNAMENT_WIN',
      reference_id: session.matchId,
    });

    const profile = tableData.profiles[0];
    expect(profile.matches_played).toBe(3); // was 2, +1
    expect(profile.matches_won).toBe(1); // unchanged
    expect(profile.coins).toBe(55); // was 50, +5
    expect(profile.xp).toBe(155); // was 150, +5
  });

  it('should not double-credit coins or XP if completeMatch is called twice for the same match', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);
    const { session } = setupSession();

    await service.initMatch(session, {
      userId: 'test-user-123',
      displayName: 'Ramesh',
    });

    for (let h = 1; h <= 5; h++) {
      session.hands.push({
        handNumber: h,
        winnerId: 'human',
        scores: {
          human: 20,
          bot1: 15,
          bot2: 10,
          bot3: 0,
        },
        kazhudhaPlayerId: 'bot3',
      });
    }

    await service.completeMatch(session);
    await service.completeMatch(session);

    expect(tableData.coin_transactions).toHaveLength(1);
    expect(tableData.xp_transactions).toHaveLength(1);
    expect(tableData.profiles[0].coins).toBe(140);
    expect(tableData.profiles[0].xp).toBe(240);
  });

  it('should mark a match as ABANDONED without altering points, XP, or rank', async () => {
    const { mockClient, tableData } = createMockSupabase();
    const service = new MatchPersistenceService(mockClient);

    const players = [
      new Player('human', 'You', false),
      new Player('bot1', 'Bot 1', true),
      new Player('bot2', 'Bot 2', true),
      new Player('bot3', 'Bot 3', true),
    ];
    const session = new GameSession('session_abandon_test', new GameState(players), players);

    await service.initMatch(session, {
      userId: 'test-user-123',
      displayName: 'TestPlayer',
    });

    expect(tableData.matches[0].status).toBe('IN_PROGRESS');

    await service.abandonMatch(session);

    // Verify Match status is ABANDONED and completed_at is set
    expect(tableData.matches[0].status).toBe('ABANDONED');
    expect(tableData.matches[0].completed_at).toBeDefined();

    // Verify user profile points, XP, rank were NOT changed
    const profile = tableData.profiles[0];
    expect(profile.matches_played).toBe(2); // unchanged
    expect(profile.matches_won).toBe(1); // unchanged
    expect(profile.xp).toBe(150); // unchanged
    expect(profile.coins).toBe(50); // unchanged
  });
});
