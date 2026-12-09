import { describe, it, expect } from 'vitest';
import {
  GameState,
  Player,
  InvalidMoveException,
} from '@kazhudha/shared';
import { GameController } from '../controllers/game.controller.js';
import { GameSession } from '../services/session-manager.js';
import {
  DurableSessionStore,
  type AlarmSchedulerLike,
  type SqlStorageLike,
} from '../services/durable-session-store.js';

interface MemoryRow {
  session_id: string;
  snapshot_json: string;
  updated_at: number;
}

class InMemorySqlStorage implements SqlStorageLike {
  public rows = new Map<string, MemoryRow>();

  exec<T = Record<string, unknown>>(
    query: string,
    ...bindings: unknown[]
  ): { toArray(): T[] } {
    const normalized = query.trim().replace(/\s+/g, ' ').toUpperCase();

    if (normalized.startsWith('CREATE TABLE')) {
      return { toArray: () => [] };
    }

    if (normalized.startsWith('SELECT SESSION_ID, SNAPSHOT_JSON, UPDATED_AT FROM GAME_SESSIONS WHERE SESSION_ID = ?')) {
      const id = String(bindings[0]);
      const row = this.rows.get(id);
      return { toArray: () => (row ? ([row] as unknown as T[]) : []) };
    }

    if (normalized.startsWith('SELECT SESSION_ID, SNAPSHOT_JSON, UPDATED_AT FROM GAME_SESSIONS')) {
      return {
        toArray: () => Array.from(this.rows.values()) as unknown as T[],
      };
    }

    if (normalized.startsWith('INSERT INTO GAME_SESSIONS')) {
      const session_id = String(bindings[0]);
      const snapshot_json = String(bindings[1]);
      const updated_at = Number(bindings[2]);
      this.rows.set(session_id, { session_id, snapshot_json, updated_at });
      return { toArray: () => [] };
    }

    if (normalized.startsWith('DELETE FROM GAME_SESSIONS WHERE SESSION_ID = ?')) {
      const id = String(bindings[0]);
      this.rows.delete(id);
      return { toArray: () => [] };
    }

    throw new Error(`Unsupported SQL in mock: ${query}`);
  }
}

class InMemoryAlarmScheduler implements AlarmSchedulerLike {
  public scheduledAt: number | null = null;

  async getAlarm(): Promise<number | null> {
    return this.scheduledAt;
  }

  async setAlarm(scheduledTime: number | Date): Promise<void> {
    this.scheduledAt =
      scheduledTime instanceof Date ? scheduledTime.getTime() : scheduledTime;
  }

  async deleteAlarm(): Promise<void> {
    this.scheduledAt = null;
  }
}

function createMockPersistence() {
  return {
    initMatch: async (session: GameSession) => {
      session.matchId = 'match-123';
      session.participantMap.set('human', 'part-human');
      return { matchId: 'match-123', participantMap: session.participantMap };
    },
    recordHandResult: async () => null,
    completeMatch: async () => {},
    abandonMatch: async () => {},
  } as any;
}

describe('GameSession Snapshot & DurableSessionStore', () => {
  it('should round-trip Player, GameState, and GameSession snapshots losslessly', () => {
    const human = new Player('human', 'Alex', false);
    const bot1 = new Player('bot1', 'Bot 1', true);
    human.addCards([
      { suit: 'HEARTS', rank: 'ACE' },
      { suit: 'CLUBS', rank: 'SEVEN' },
    ]);
    bot1.setHasGottenAway(true);

    const state = new GameState([human, bot1]);
    state.addToTablePile({
      playerId: 'human',
      card: { suit: 'HEARTS', rank: 'KING' },
    });
    state.setActiveRoundSuit('HEARTS');
    state.setCurrentTurnPlayerId('human');
    state.getPlayerSuitVoids().get('bot1')?.add('DIAMONDS');
    state.getEscapedPlayerIds().push('bot1');

    const session = new GameSession('room-roundtrip', state, [human, bot1]);
    session.matchId = 'm-99';
    session.participantMap.set('human', 'p-1');
    session.startingPlayerId = 'human';
    session.userMetadata = { userId: 'u-1', displayName: 'Alex' };
    session.discardedHistory.push({ suit: 'SPADES', rank: 'TWO' });
    session.recordVettu('bot1', 'human');
    session.hands.push({
      handNumber: 1,
      winnerId: 'bot1',
      kazhudhaPlayerId: 'human',
      scores: { human: 0, bot1: 20 },
    });

    const restored = GameSession.fromSnapshot(
      JSON.parse(JSON.stringify(session.toSnapshot()))
    );

    expect(restored.gameId).toBe('room-roundtrip');
    expect(restored.matchId).toBe('m-99');
    expect(restored.participantMap.get('human')).toBe('p-1');
    expect(restored.startingPlayerId).toBe('human');
    expect(restored.userMetadata).toEqual({ userId: 'u-1', displayName: 'Alex' });
    expect(restored.discardedHistory).toEqual([{ suit: 'SPADES', rank: 'TWO' }]);
    expect(restored.hands.length).toBe(1);
    expect(restored.currentHandVettuCount).toBe(1);
    expect(restored.currentHandVettusPerformed['bot1']).toBe(1);
    expect(restored.currentHandVettusReceived['human']).toBe(1);

    const restoredState = restored.getGameState();
    expect(restoredState.getActiveRoundSuit()).toBe('HEARTS');
    expect(restoredState.getCurrentTurnPlayerId()).toBe('human');
    expect(restoredState.getEscapedPlayerIds()).toEqual(['bot1']);
    expect(restoredState.getTablePile()).toEqual([
      { playerId: 'human', card: { suit: 'HEARTS', rank: 'KING' } },
    ]);
    expect(restoredState.getPlayerSuitVoids().get('bot1')?.has('DIAMONDS')).toBe(
      true
    );
    expect(restoredState.getPlayer('human')?.getHand().length).toBe(2);
    expect(restoredState.getPlayer('bot1')?.hasGottenAway()).toBe(true);
  });

  it('should persist session across simulated Durable Object hibernation and restore seamlessly', async () => {
    const sql = new InMemorySqlStorage();
    const alarms = new InMemoryAlarmScheduler();
    const persistence = createMockPersistence();

    // Instance 1: Create game and persist snapshot
    const store1 = new DurableSessionStore(sql, alarms, 60_000);
    const controller1 = new GameController(
      undefined,
      undefined,
      undefined,
      store1,
      persistence
    );

    const startView = await controller1.startGame('do-room-1', {
      userId: 'user-1',
      displayName: 'Alex',
    });
    await store1.persist('do-room-1');

    expect(sql.rows.has('do-room-1')).toBe(true);
    expect(alarms.scheduledAt).not.toBeNull();

    // Instance 2: Simulate DO eviction & wake-up from cold SQLite storage
    const store2 = new DurableSessionStore(sql, alarms, 60_000);
    const controller2 = new GameController(
      undefined,
      undefined,
      undefined,
      store2,
      persistence
    );

    expect(store2.ensureLoaded('do-room-1')).not.toBeNull();
    const restoredSession = store2.getSession('do-room-1');
    expect(restoredSession.matchId).toBe('match-123');

    if (startView.currentTurnPlayerId === 'human' && !startView.gameOver) {
      const card =
        (startView.activeRoundSuit &&
          startView.humanHand.find(
            (c) => c.suit === startView.activeRoundSuit
          )) ||
        startView.humanHand[0];

      const playView = await controller2.playCard('do-room-1', {
        playerId: 'human',
        card,
      });
      await store2.persist('do-room-1');

      expect(playView.events.some((e) => e.playerId === 'human')).toBe(true);
    }

    // Abandon cleans up SQLite + alarm
    const abandonRes = await controller2.abandonGame('do-room-1');
    await store2.persist('do-room-1');
    expect(abandonRes.success).toBe(true);
    expect(sql.rows.has('do-room-1')).toBe(false);
    expect(alarms.scheduledAt).toBeNull();
  });

  it('should expire stale sessions in handleAlarm and keep active sessions', async () => {
    const sql = new InMemorySqlStorage();
    const alarms = new InMemoryAlarmScheduler();
    const store = new DurableSessionStore(sql, alarms, 10_000);

    const p1 = new Player('human', 'P1', false);
    const state = new GameState([p1]);
    store.createSession('room-expire', state, [p1]);
    await store.persist('room-expire');

    const storedRow = sql.rows.get('room-expire')!;
    // Alarm triggers before expiry -> keeps row and reschedules
    await store.handleAlarm(storedRow.updated_at + 5_000);
    expect(sql.rows.has('room-expire')).toBe(true);
    expect(alarms.scheduledAt).toBe(storedRow.updated_at + 10_000);

    // Alarm triggers at/after expiry -> deletes row & clears alarm
    await store.handleAlarm(storedRow.updated_at + 10_000);
    expect(sql.rows.has('room-expire')).toBe(false);
    expect(store.hasSession('room-expire')).toBe(false);
    expect(alarms.scheduledAt).toBeNull();
  });

  it('should throw InvalidMoveException when playing on a missing Durable Object session', async () => {
    const sql = new InMemorySqlStorage();
    const alarms = new InMemoryAlarmScheduler();
    const store = new DurableSessionStore(sql, alarms);
    const controller = new GameController(
      undefined,
      undefined,
      undefined,
      store,
      createMockPersistence()
    );

    await expect(
      controller.playCard('missing-room', {
        playerId: 'human',
        card: { suit: 'SPADES', rank: 'ACE' },
      })
    ).rejects.toBeInstanceOf(InvalidMoveException);
  });
});
