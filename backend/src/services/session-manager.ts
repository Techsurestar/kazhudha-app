import type { Card, GameStateSnapshot, HandResult } from '@kazhudha/shared';
import {
  GameState,
  Player,
  DealerService,
  SessionNotFoundException,
  ESCAPE_SCORES,
  TOURNAMENT_THRESHOLD,
} from '@kazhudha/shared';

export interface UserSessionMetadata {
  userId?: string;
  displayName?: string;
  avatarUrl?: string;
}

export interface GameSessionSnapshot {
  gameId: string;
  gameState: GameStateSnapshot;
  discardedHistory: Card[];
  hands: HandResult[];
  lastAccessedTime: number;
  matchId: string | null;
  participantMap: Record<string, string>;
  userMetadata?: UserSessionMetadata;
  startingPlayerId: string | null;
  handStartTime: number;
  currentHandVettuCount: number;
  currentHandVettusPerformed: Record<string, number>;
  currentHandVettusReceived: Record<string, number>;
}

export interface GameSessionStore {
  createSession(
    gameId: string,
    state: GameState,
    players: readonly Player[]
  ): GameSession;
  getSession(gameId: string): GameSession;
  hasSession(gameId: string): boolean;
  updateSession(gameId: string, session: GameSession): void;
  terminateSession(gameId: string): void;
}

export class GameSession {
  public readonly gameId: string;
  public readonly gameState: GameState;
  public readonly players: readonly Player[];
  public readonly discardedHistory: Card[];
  public readonly hands: HandResult[];
  private lastAccessedTime: number;

  // Persistence metadata
  public matchId: string | null = null;
  public participantMap: Map<string, string> = new Map();
  public userMetadata?: UserSessionMetadata;
  public startingPlayerId: string | null = null;
  public handStartTime: number = Date.now();
  public currentHandVettuCount = 0;
  public currentHandVettusPerformed: Record<string, number> = {};
  public currentHandVettusReceived: Record<string, number> = {};

  constructor(gameId: string, gameState: GameState, players: readonly Player[]) {
    if (!gameId) throw new Error('Game ID cannot be null');
    if (!gameState) throw new Error('GameState cannot be null');
    if (!players) throw new Error('Players list cannot be null');

    this.gameId = gameId;
    this.gameState = gameState;
    this.players = [...players];
    this.discardedHistory = [];
    this.hands = [];
    this.lastAccessedTime = Date.now();
    this.handStartTime = Date.now();
  }

  public getGameId(): string {
    return this.gameId;
  }

  public getGameState(): GameState {
    return this.gameState;
  }

  public getPlayers(): readonly Player[] {
    return this.players;
  }

  public getDiscardedHistory(): Card[] {
    return this.discardedHistory;
  }

  public getHands(): readonly HandResult[] {
    return this.hands;
  }

  public getLastAccessedTime(): number {
    return this.lastAccessedTime;
  }

  public touch(): void {
    this.lastAccessedTime = Date.now();
  }

  public recordVettu(performedBy: string, receivedBy: string): void {
    this.currentHandVettuCount++;
    this.currentHandVettusPerformed[performedBy] =
      (this.currentHandVettusPerformed[performedBy] || 0) + 1;
    this.currentHandVettusReceived[receivedBy] =
      (this.currentHandVettusReceived[receivedBy] || 0) + 1;
  }

  public resetHandStats(): void {
    this.currentHandVettuCount = 0;
    this.currentHandVettusPerformed = {};
    this.currentHandVettusReceived = {};
    this.handStartTime = Date.now();
  }

  public recordCurrentHand(): void {
    const handNumber = this.hands.length + 1;
    const escaped = this.gameState.getEscapedPlayerIds();

    let kazhudhaId: string | null = null;
    for (const p of this.players) {
      if (!p.hasGottenAway()) {
        kazhudhaId = p.getId();
        break;
      }
    }

    const scores: Record<string, number> = {};
    for (const p of this.players) {
      const pId = p.getId();
      const idx = escaped.indexOf(pId);
      if (idx === 0) scores[pId] = ESCAPE_SCORES[0]; // 20
      else if (idx === 1) scores[pId] = ESCAPE_SCORES[1]; // 15
      else if (idx === 2) scores[pId] = ESCAPE_SCORES[2]; // 10
      else scores[pId] = ESCAPE_SCORES[3]; // 0
    }

    const winnerId = escaped.length > 0 ? escaped[0] : null;
    this.hands.push({
      handNumber,
      winnerId,
      scores,
      kazhudhaPlayerId: kazhudhaId,
    });
  }

  public isTournamentOver(): boolean {
    const totals: Record<string, number> = {};
    for (const hand of this.hands) {
      for (const [playerId, score] of Object.entries(hand.scores)) {
        totals[playerId] = (totals[playerId] || 0) + score;
      }
    }
    return Object.values(totals).some((total) => total >= TOURNAMENT_THRESHOLD);
  }

  public resetForNextHand(dealerService: DealerService): void {
    for (const p of this.players) {
      p.clearHand();
      p.setHasGottenAway(false);
    }
    dealerService.shuffleAndDeal(this.players);
    const startingPlayerId = dealerService.determineStartingPlayer(this.players);
    this.startingPlayerId = startingPlayerId;

    this.gameState.clearTablePile();
    this.gameState.setActiveRoundSuit(null);
    this.gameState.setCurrentTurnPlayerId(startingPlayerId);
    this.gameState.clearEscapedPlayerIds();
    for (const voidSet of this.gameState.getPlayerSuitVoids().values()) {
      voidSet.clear();
    }
    this.discardedHistory.length = 0;
    this.resetHandStats();
    this.lastAccessedTime = Date.now();
  }

  public toSnapshot(): GameSessionSnapshot {
    const participantMap: Record<string, string> = {};
    for (const [playerId, participantId] of this.participantMap.entries()) {
      participantMap[playerId] = participantId;
    }

    return {
      gameId: this.gameId,
      gameState: this.gameState.toSnapshot(),
      discardedHistory: this.discardedHistory.map((card) => ({ ...card })),
      hands: this.hands.map((hand) => ({
        ...hand,
        scores: { ...hand.scores },
      })),
      lastAccessedTime: this.lastAccessedTime,
      matchId: this.matchId,
      participantMap,
      userMetadata: this.userMetadata ? { ...this.userMetadata } : undefined,
      startingPlayerId: this.startingPlayerId,
      handStartTime: this.handStartTime,
      currentHandVettuCount: this.currentHandVettuCount,
      currentHandVettusPerformed: { ...this.currentHandVettusPerformed },
      currentHandVettusReceived: { ...this.currentHandVettusReceived },
    };
  }

  public static fromSnapshot(snapshot: GameSessionSnapshot): GameSession {
    const gameState = GameState.fromSnapshot(snapshot.gameState);
    const session = new GameSession(
      snapshot.gameId,
      gameState,
      gameState.getPlayers()
    );

    for (const card of snapshot.discardedHistory ?? []) {
      session.discardedHistory.push({ ...card });
    }
    for (const hand of snapshot.hands ?? []) {
      session.hands.push({
        ...hand,
        scores: { ...hand.scores },
      });
    }

    session.lastAccessedTime = snapshot.lastAccessedTime ?? Date.now();
    session.matchId = snapshot.matchId ?? null;
    session.participantMap = new Map(
      Object.entries(snapshot.participantMap ?? {})
    );
    session.userMetadata = snapshot.userMetadata
      ? { ...snapshot.userMetadata }
      : undefined;
    session.startingPlayerId = snapshot.startingPlayerId ?? null;
    session.handStartTime = snapshot.handStartTime ?? Date.now();
    session.currentHandVettuCount = snapshot.currentHandVettuCount ?? 0;
    session.currentHandVettusPerformed = {
      ...(snapshot.currentHandVettusPerformed ?? {}),
    };
    session.currentHandVettusReceived = {
      ...(snapshot.currentHandVettusReceived ?? {}),
    };

    return session;
  }
}

export class GameSessionManager implements GameSessionStore {
  private readonly sessionMap = new Map<string, GameSession>();
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Periodic cleanup every hour
    this.cleanupInterval = setInterval(() => {
      this.cleanupStaleSessions();
    }, 3600000);
  }

  public createSession(
    gameId: string,
    state: GameState,
    players: readonly Player[]
  ): GameSession {
    if (!gameId) throw new Error('Game ID cannot be null');
    if (!state) throw new Error('GameState cannot be null');
    if (!players) throw new Error('Players list cannot be null');

    const session = new GameSession(gameId, state, players);
    this.sessionMap.set(gameId, session);
    return session;
  }

  public getSession(gameId: string): GameSession {
    if (!gameId) throw new Error('Game ID cannot be null');
    const session = this.sessionMap.get(gameId);
    if (!session) {
      throw new SessionNotFoundException(`Session with ID ${gameId} not found`);
    }
    session.touch();
    return session;
  }

  public hasSession(gameId: string): boolean {
    return this.sessionMap.has(gameId);
  }

  public updateSession(gameId: string, session: GameSession): void {
    if (!gameId) throw new Error('Game ID cannot be null');
    if (!session) throw new Error('GameSession cannot be null');
    this.sessionMap.set(gameId, session);
    session.touch();
  }

  public terminateSession(gameId: string): void {
    if (!gameId) throw new Error('Game ID cannot be null');
    this.sessionMap.delete(gameId);
  }

  public cleanupStaleSessions(): void {
    const now = Date.now();
    const threshold = 3600000; // 1 hour
    for (const [id, session] of this.sessionMap.entries()) {
      if (now - session.getLastAccessedTime() > threshold) {
        this.sessionMap.delete(id);
      }
    }
  }

  public destroy(): void {
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
      this.cleanupInterval = null;
    }
  }
}
