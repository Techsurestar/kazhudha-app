import type {
  Card,
  GameEvent,
  GameViewDTO,
  PlayerHandSizeDTO,
  PlayRequest,
  PlayedCard,
  Suit,
} from '@kazhudha/shared';
import {
  Player,
  GameState,
  DealerService,
  GameRuleEngine,
  BotService,
  InvalidMoveException,
  SessionNotFoundException,
  RANK_VALUES,
  isGameOver,
  shuffleBotSeats,
} from '@kazhudha/shared';
import {
  GameSession,
  GameSessionManager,
  type GameSessionStore,
  type UserSessionMetadata,
} from '../services/session-manager.js';
import { MatchPersistenceService } from '../services/match-persistence.service.js';
import {
  calculatePlayerMatchRewards,
  rankPlayersByTotalScore,
} from '../services/coin-reward.service.js';

function cardToString(card: Card): string {
  return `${card.rank} of ${card.suit}`;
}

export interface GameCommandExecutor {
  startGame(
    sessionId?: string,
    userMetadata?: UserSessionMetadata
  ): Promise<GameViewDTO>;
  playCard(sessionId: string, request: PlayRequest): Promise<GameViewDTO>;
  abandonGame(sessionId: string): Promise<{ success: boolean; message: string }>;
}

export class GameController implements GameCommandExecutor {
  private readonly dealerService: DealerService;
  private readonly gameRuleEngine: GameRuleEngine;
  private readonly botService: BotService;
  private readonly sessionManager: GameSessionStore;
  private readonly persistenceService: MatchPersistenceService;

  constructor(
    dealerService?: DealerService,
    gameRuleEngine?: GameRuleEngine,
    botService?: BotService,
    sessionManager?: GameSessionStore,
    persistenceService?: MatchPersistenceService
  ) {
    this.dealerService = dealerService ?? new DealerService();
    this.gameRuleEngine = gameRuleEngine ?? new GameRuleEngine();
    this.botService = botService ?? new BotService();
    this.sessionManager = sessionManager ?? new GameSessionManager();
    this.persistenceService = persistenceService ?? new MatchPersistenceService();
  }

  public async startGame(
    sessionId = 'default',
    userMetadata?: UserSessionMetadata
  ): Promise<GameViewDTO> {
    let session: GameSession | null = null;
    let hasExisting = false;

    try {
      session = this.sessionManager.getSession(sessionId);
      hasExisting = true;
    } catch (e) {
      if (e instanceof SessionNotFoundException) {
        session = null;
      } else {
        throw e;
      }
    }

    if (hasExisting && session && !session.isTournamentOver()) {
      session.resetForNextHand(this.dealerService);
      const executionEvents: GameEvent[] = [];
      this.runBotTurnsIfApplicable(session, executionEvents);
      this.sessionManager.updateSession(sessionId, session);
      return this.mapToView(session, executionEvents);
    }

    const botSeats = shuffleBotSeats();
    const humanName = userMetadata?.displayName || 'Player 1 (You)';
    const p1 = new Player('human', humanName, false);
    const p2 = new Player('bot1', botSeats[0], true);
    const p3 = new Player('bot2', botSeats[1], true);
    const p4 = new Player('bot3', botSeats[2], true);

    const players = [p1, p2, p3, p4];
    this.dealerService.shuffleAndDeal(players);
    const startingPlayerId = this.dealerService.determineStartingPlayer(players);

    const state = new GameState(players);
    state.setCurrentTurnPlayerId(startingPlayerId);

    session = this.sessionManager.createSession(sessionId, state, players);
    session.startingPlayerId = startingPlayerId;
    session.userMetadata = userMetadata;

    // Persist tournament initialization in database
    await this.persistenceService.initMatch(session, userMetadata);

    const executionEvents: GameEvent[] = [];
    this.runBotTurnsIfApplicable(session, executionEvents);
    this.sessionManager.updateSession(sessionId, session);
    return this.mapToView(session, executionEvents);
  }

  public async playCard(
    sessionId: string,
    request: PlayRequest
  ): Promise<GameViewDTO> {
    let session: GameSession;
    try {
      session = this.sessionManager.getSession(sessionId);
    } catch (e) {
      if (e instanceof SessionNotFoundException) {
        throw new InvalidMoveException('Session not found. Please start a new game.');
      }
      throw e;
    }

    const state = session.getGameState();

    if (isGameOver(state)) {
      throw new InvalidMoveException('The game is already over.');
    }

    const executionEvents: GameEvent[] = [];

    const symbolMap: Record<string, Suit> = {
      '♠': 'SPADES',
      '♥': 'HEARTS',
      '♦': 'DIAMONDS',
      '♣': 'CLUBS',
    };
    const suit = (symbolMap[request.card.suit] || request.card.suit) as Suit;
    const card: Card = { ...request.card, suit };

    try {
      this.executePlayStep(
        session,
        request.playerId,
        card,
        executionEvents
      );
      this.runBotTurnsIfApplicable(session, executionEvents);

      if (isGameOver(state)) {
        session.recordCurrentHand();
        // Persist hand scores
        await this.persistenceService.recordHandResult(session);

        // If tournament reached threshold, finalize match & profile stats
        if (session.isTournamentOver()) {
          await this.persistenceService.completeMatch(session);
        }
      }
      this.sessionManager.updateSession(sessionId, session);
    } catch (e: any) {
      throw new InvalidMoveException(e.message);
    }

    return this.mapToView(session, executionEvents);
  }

  public async abandonGame(
    sessionId: string
  ): Promise<{ success: boolean; message: string }> {
    let session: GameSession;
    try {
      session = this.sessionManager.getSession(sessionId);
    } catch (e) {
      if (e instanceof SessionNotFoundException) {
        return { success: false, message: 'Session not found' };
      }
      throw e;
    }
    await this.persistenceService.abandonMatch(session);
    this.sessionManager.terminateSession(sessionId);
    return { success: true, message: 'Match abandoned successfully' };
  }

  private executePlayStep(
    session: GameSession,
    playerId: string,
    card: Card,
    events: GameEvent[]
  ): void {
    const state = session.getGameState();
    const discardedHistory = session.getDiscardedHistory();
    const wasEmptyBefore = state.getTablePile().length === 0;
    const activeSuit = state.getActiveRoundSuit();
    let isVettu = false;

    if (!wasEmptyBefore && card.suit !== activeSuit) {
      const player = state.getPlayer(playerId);
      const hasActiveSuit = player
        ?.getHand()
        .some((c) => c.suit === activeSuit);
      if (!hasActiveSuit) {
        isVettu = true;
      }
    }

    let highestPlayedBeforeVettu: PlayedCard | null = null;
    if (isVettu && activeSuit) {
      const matching = state
        .getTablePile()
        .filter((pc) => pc.card.suit === activeSuit);
      if (matching.length > 0) {
        highestPlayedBeforeVettu = matching.reduce((max, pc) =>
          RANK_VALUES[pc.card.rank] > RANK_VALUES[max.card.rank] ? pc : max
        );
      }
    }

    this.gameRuleEngine.validateAndPlayCard(state, playerId, card);

    const currentPlayer = state.getPlayer(playerId);
    const playerName = currentPlayer ? currentPlayer.getName() : playerId;

    if (isVettu && highestPlayedBeforeVettu) {
      const vulnerablePlayer = state.getPlayer(
        highestPlayedBeforeVettu.playerId
      );
      const vulnName = vulnerablePlayer
        ? vulnerablePlayer.getName()
        : highestPlayedBeforeVettu.playerId;
      const desc = `${playerName} broke suit (Vettu) playing ${cardToString(
        card
      )}! ${vulnName} (highest active card ${cardToString(
        highestPlayedBeforeVettu.card
      )}) inherits the table pile.`;
      events.push({
        eventType: 'VETTU',
        playerId,
        card,
        description: desc,
      });

      // Record vettu in session stats
      session.recordVettu(playerId, highestPlayedBeforeVettu.playerId);
    } else {
      events.push({
        eventType: 'PLAY',
        playerId,
        card,
        description: `${playerName} played ${cardToString(card)}`,
      });
    }

    for (const p of state.getPlayers()) {
      if (p.getHand().length === 0 && p.hasGottenAway()) {
        const alreadyLogged = events.some(
          (ev) => ev.eventType === 'ESCAPE' && ev.playerId === p.getId()
        );
        if (!alreadyLogged) {
          events.push({
            eventType: 'ESCAPE',
            playerId: p.getId(),
            card: null,
            description: `${p.getName()} ran out of cards and successfully escaped!`,
          });
        }
      }
    }

    const vettuOccurred =
      state.getActiveRoundSuit() === null && !wasEmptyBefore;
    if (vettuOccurred) {
      return;
    }

    const playedPlayerIds = new Set(
      state.getTablePile().map((pc) => pc.playerId)
    );
    const unplayedActivePlayers = state
      .getPlayers()
      .filter((p) => !p.hasGottenAway() && !playedPlayerIds.has(p.getId()));

    if (unplayedActivePlayers.length === 0) {
      this.gameRuleEngine.resolveCompletedTrick(
        state,
        discardedHistory,
        state.getPlayers()
      );
    } else {
      this.gameRuleEngine.advanceTurn(state, state.getPlayers());
    }
  }

  private runBotTurnsIfApplicable(
    session: GameSession,
    events: GameEvent[]
  ): void {
    const state = session.getGameState();

    while (!isGameOver(state)) {
      const currentTurnId = state.getCurrentTurnPlayerId();
      if (!currentTurnId) break;

      const currentPlayer = state.getPlayer(currentTurnId);
      if (!currentPlayer || !currentPlayer.isBot) break;

      const botCard = this.botService.calculateBotMove(
        state,
        currentPlayer,
        state.getPlayers(),
        session.getDiscardedHistory()
      );
      this.executePlayStep(
        session,
        currentTurnId,
        botCard,
        events
      );
    }
  }

  private mapToView(
    session: GameSession,
    events: GameEvent[]
  ): GameViewDTO {
    const state = session.getGameState();
    const human = state.getPlayers().find((p) => !p.isBot);
    if (!human) {
      throw new Error('No human player found');
    }

    const otherPlayers: PlayerHandSizeDTO[] = state
      .getPlayers()
      .filter((p) => p.isBot)
      .map((p) => ({
        id: p.getId(),
        name: p.getName(),
        handSize: p.getHand().length,
        isBot: p.isBot,
        hasGottenAway: p.hasGottenAway(),
      }));

    const gameOver = isGameOver(state);
    let kazhudhaPlayerId: string | null = null;
    if (gameOver) {
      const loser = state.getPlayers().find((p) => !p.hasGottenAway());
      kazhudhaPlayerId = loser ? loser.getId() : null;
    }

    const hands = [...session.getHands()];
    const tournamentOver = session.isTournamentOver();
    let humanRank: number | undefined;
    if (tournamentOver) {
      const standings = rankPlayersByTotalScore(session.getPlayers(), hands);
      humanRank = standings.find(
        (s) => s.player.getId() === human.getId()
      )?.rank;
    }
    const rewards = calculatePlayerMatchRewards(hands, human.getId(), humanRank);

    return {
      tablePile: [...state.getTablePile()],
      activeRoundSuit: state.getActiveRoundSuit(),
      currentTurnPlayerId: state.getCurrentTurnPlayerId() ?? '',
      humanHand: [...human.getHand()],
      otherPlayers,
      gameOver,
      kazhudhaPlayerId,
      events,
      hands,
      tournamentOver,
      rewards,
    };
  }
}
