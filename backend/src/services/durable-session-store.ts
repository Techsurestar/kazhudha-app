import {
  GameState,
  Player,
  SessionNotFoundException,
} from '@kazhudha/shared';
import {
  GameSession,
  type GameSessionSnapshot,
  type GameSessionStore,
} from './session-manager.js';

export const SESSION_IDLE_TIMEOUT_MS = 3_600_000;

export interface SqlCursorLike<T = Record<string, unknown>> {
  toArray(): T[];
}

export interface SqlStorageLike {
  exec<T = Record<string, unknown>>(
    query: string,
    ...bindings: unknown[]
  ): SqlCursorLike<T>;
}

export interface AlarmSchedulerLike {
  getAlarm(): Promise<number | null>;
  setAlarm(scheduledTime: number | Date): Promise<void>;
  deleteAlarm(): Promise<void>;
}

interface StoredSessionRow {
  session_id: string;
  snapshot_json: string;
  updated_at: number;
}

/**
 * Single-room SQLite-backed GameSessionStore designed for Cloudflare Durable Objects.
 *
 * Keeps the active GameSession in DO memory during execution and persists JSON snapshots
 * to Durable Object SQLite storage so games survive hibernation, eviction, and deploys.
 */
export class DurableSessionStore implements GameSessionStore {
  private readonly sessionMap = new Map<string, GameSession>();
  private schemaInitialized = false;

  constructor(
    private readonly sql: SqlStorageLike,
    private readonly alarms?: AlarmSchedulerLike,
    private readonly idleTimeoutMs: number = SESSION_IDLE_TIMEOUT_MS
  ) {}

  public ensureSchema(): void {
    if (this.schemaInitialized) return;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS game_sessions (
        session_id TEXT PRIMARY KEY,
        snapshot_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
    this.schemaInitialized = true;
  }

  /**
   * Rehydrates the GameSession for `gameId` from SQLite if it is not yet in memory.
   */
  public ensureLoaded(gameId: string): GameSession | null {
    this.ensureSchema();
    const cached = this.sessionMap.get(gameId);
    if (cached) {
      return cached;
    }

    const rows = this.sql
      .exec<StoredSessionRow>(
        'SELECT session_id, snapshot_json, updated_at FROM game_sessions WHERE session_id = ?',
        gameId
      )
      .toArray();

    if (!rows.length) {
      return null;
    }

    const snapshot = JSON.parse(rows[0].snapshot_json) as GameSessionSnapshot;
    const session = GameSession.fromSnapshot(snapshot);
    this.sessionMap.set(gameId, session);
    return session;
  }

  public createSession(
    gameId: string,
    state: GameState,
    players: readonly Player[]
  ): GameSession {
    if (!gameId) throw new Error('Game ID cannot be null');
    if (!state) throw new Error('GameState cannot be null');
    if (!players) throw new Error('Players list cannot be null');

    this.ensureSchema();
    const session = new GameSession(gameId, state, players);
    this.sessionMap.set(gameId, session);
    return session;
  }

  public getSession(gameId: string): GameSession {
    if (!gameId) throw new Error('Game ID cannot be null');
    const session = this.ensureLoaded(gameId);
    if (!session) {
      throw new SessionNotFoundException(`Session with ID ${gameId} not found`);
    }
    session.touch();
    return session;
  }

  public hasSession(gameId: string): boolean {
    return this.ensureLoaded(gameId) !== null;
  }

  public updateSession(gameId: string, session: GameSession): void {
    if (!gameId) throw new Error('Game ID cannot be null');
    if (!session) throw new Error('GameSession cannot be null');
    this.ensureSchema();
    session.touch();
    this.sessionMap.set(gameId, session);
  }

  public terminateSession(gameId: string): void {
    if (!gameId) throw new Error('Game ID cannot be null');
    this.ensureSchema();
    this.sessionMap.delete(gameId);
    this.sql.exec('DELETE FROM game_sessions WHERE session_id = ?', gameId);
  }

  /**
   * Flushes the current in-memory GameSession snapshot to SQLite and refreshes the idle alarm.
   */
  public async persist(gameId: string): Promise<void> {
    this.ensureSchema();
    const session = this.sessionMap.get(gameId);
    if (!session) {
      this.sql.exec('DELETE FROM game_sessions WHERE session_id = ?', gameId);
      if (this.alarms) {
        await this.alarms.deleteAlarm();
      }
      return;
    }

    const snapshotJson = JSON.stringify(session.toSnapshot());
    const now = Date.now();
    this.sql.exec(
      `INSERT INTO game_sessions (session_id, snapshot_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(session_id) DO UPDATE SET
         snapshot_json = excluded.snapshot_json,
         updated_at = excluded.updated_at`,
      gameId,
      snapshotJson,
      now
    );

    if (this.alarms) {
      await this.alarms.setAlarm(now + this.idleTimeoutMs);
    }
  }

  /**
   * Cleans up expired idle sessions when triggered by a Durable Object alarm.
   * If any session is still within its idle window, reschedules the alarm.
   */
  public async handleAlarm(now: number = Date.now()): Promise<void> {
    this.ensureSchema();
    const rows = this.sql
      .exec<StoredSessionRow>(
        'SELECT session_id, snapshot_json, updated_at FROM game_sessions'
      )
      .toArray();

    let earliestNextExpiry: number | null = null;

    for (const row of rows) {
      const expiresAt = row.updated_at + this.idleTimeoutMs;
      if (now >= expiresAt) {
        this.sessionMap.delete(row.session_id);
        this.sql.exec(
          'DELETE FROM game_sessions WHERE session_id = ?',
          row.session_id
        );
      } else if (earliestNextExpiry === null || expiresAt < earliestNextExpiry) {
        earliestNextExpiry = expiresAt;
      }
    }

    if (this.alarms) {
      if (earliestNextExpiry !== null) {
        await this.alarms.setAlarm(earliestNextExpiry);
      } else {
        await this.alarms.deleteAlarm();
      }
    }
  }
}
