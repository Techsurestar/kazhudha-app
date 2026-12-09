import type { Card, Suit } from './card.js';
import { Player, type PlayerSnapshot } from './player.js';

export interface PlayedCard {
  playerId: string;
  card: Card;
}

export interface GameEvent {
  eventType: string;
  playerId: string;
  card: Card | null;
  description: string;
}

export interface GameStateSnapshot {
  players: PlayerSnapshot[];
  tablePile: PlayedCard[];
  playerSuitVoids: Record<string, Suit[]>;
  escapedPlayerIds: string[];
  currentTurnPlayerId: string | null;
  activeRoundSuit: Suit | null;
}

export class GameState {
  private readonly players: Player[];
  private readonly playerMap: Map<string, Player>;
  private readonly tablePile: PlayedCard[];
  private readonly playerSuitVoids: Map<string, Set<Suit>>;
  private readonly escapedPlayerIds: string[];
  private currentTurnPlayerId: string | null = null;
  private activeRoundSuit: Suit | null = null;

  constructor(players: readonly Player[]) {
    this.players = [...players];
    this.playerMap = new Map();
    for (const p of players) {
      this.playerMap.set(p.getId(), p);
    }
    this.tablePile = [];
    this.playerSuitVoids = new Map();
    this.escapedPlayerIds = [];
    for (const p of players) {
      this.playerSuitVoids.set(p.getId(), new Set<Suit>());
    }
  }

  public getPlayers(): readonly Player[] {
    return this.players;
  }

  public getPlayer(playerId: string): Player | undefined {
    return this.playerMap.get(playerId);
  }

  public getTablePile(): readonly PlayedCard[] {
    return this.tablePile;
  }

  public addToTablePile(playedCard: PlayedCard): void {
    this.tablePile.push(playedCard);
  }

  public clearTablePile(): void {
    this.tablePile.length = 0;
  }

  public getCurrentTurnPlayerId(): string | null {
    return this.currentTurnPlayerId;
  }

  public setCurrentTurnPlayerId(currentTurnPlayerId: string | null): void {
    this.currentTurnPlayerId = currentTurnPlayerId;
  }

  public getActiveRoundSuit(): Suit | null {
    return this.activeRoundSuit;
  }

  public setActiveRoundSuit(activeRoundSuit: Suit | null): void {
    this.activeRoundSuit = activeRoundSuit;
  }

  public getPlayerSuitVoids(): Map<string, Set<Suit>> {
    return this.playerSuitVoids;
  }

  public getEscapedPlayerIds(): string[] {
    return this.escapedPlayerIds;
  }

  public clearEscapedPlayerIds(): void {
    this.escapedPlayerIds.length = 0;
  }

  public toSnapshot(): GameStateSnapshot {
    const suitVoids: Record<string, Suit[]> = {};
    for (const [playerId, suits] of this.playerSuitVoids.entries()) {
      suitVoids[playerId] = Array.from(suits);
    }

    return {
      players: this.players.map((p) => p.toSnapshot()),
      tablePile: this.tablePile.map((pc) => ({
        playerId: pc.playerId,
        card: { ...pc.card },
      })),
      playerSuitVoids: suitVoids,
      escapedPlayerIds: [...this.escapedPlayerIds],
      currentTurnPlayerId: this.currentTurnPlayerId,
      activeRoundSuit: this.activeRoundSuit,
    };
  }

  public static fromSnapshot(snapshot: GameStateSnapshot): GameState {
    const players = snapshot.players.map((p) => Player.fromSnapshot(p));
    const state = new GameState(players);

    for (const pc of snapshot.tablePile ?? []) {
      state.addToTablePile({
        playerId: pc.playerId,
        card: { ...pc.card },
      });
    }

    for (const [playerId, suits] of Object.entries(snapshot.playerSuitVoids ?? {})) {
      const targetSet = state.playerSuitVoids.get(playerId) ?? new Set<Suit>();
      targetSet.clear();
      for (const suit of suits ?? []) {
        targetSet.add(suit);
      }
      state.playerSuitVoids.set(playerId, targetSet);
    }

    for (const escapedId of snapshot.escapedPlayerIds ?? []) {
      state.escapedPlayerIds.push(escapedId);
    }

    state.setCurrentTurnPlayerId(snapshot.currentTurnPlayerId ?? null);
    state.setActiveRoundSuit(snapshot.activeRoundSuit ?? null);

    return state;
  }
}
