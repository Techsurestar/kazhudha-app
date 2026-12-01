import { describe, it, expect } from 'vitest';
import { GameController } from '../controllers/game.controller.js';
import { Player, GameState } from '@kazhudha/shared';
import { GameSessionManager } from '../services/session-manager.js';

describe('GameController', () => {
  it('should start a game and return GameViewDTO', async () => {
    const controller = new GameController();
    const view = await controller.startGame('test-session-1');

    expect(view).toBeDefined();
    expect(view.humanHand.length).toBeGreaterThan(0);
    expect(view.otherPlayers.length).toBe(3);
    expect(view.currentTurnPlayerId).toBeDefined();
    expect(view.gameOver).toBe(false);
  });

  it('should execute human play step following active suit rules', async () => {
    const controller = new GameController();
    const view = await controller.startGame('test-session-2');

    if (view.currentTurnPlayerId === 'human' && !view.gameOver) {
      const activeSuit = view.activeRoundSuit;
      // Must follow suit if active suit is present and player has it
      const validCard =
        (activeSuit && view.humanHand.find((c) => c.suit === activeSuit)) ||
        view.humanHand[0];

      const initialHandSize = view.humanHand.length;
      const nextView = await controller.playCard('test-session-2', {
        playerId: 'human',
        card: validCard,
      });

      expect(nextView).toBeDefined();
      const humanPlayedEvent = nextView.events.some(
        (e) => (e.eventType === 'PLAY' || e.eventType === 'VETTU') && e.playerId === 'human'
      );
      expect(humanPlayedEvent).toBe(true);
    }
  });

  it('should not end trick prematurely when a middle bot sheds its last card, yielding turn to human', async () => {
    const sessionManager = new GameSessionManager();
    const controller = new GameController(undefined, undefined, undefined, sessionManager);

    // Setup 4 players in order: bot1 -> bot2 -> bot3 -> human
    const bot1 = new Player('bot1', 'Bot 1', true);
    const bot2 = new Player('bot2', 'Bot 2', true);
    const bot3 = new Player('bot3', 'Bot 3', true);
    const human = new Player('human', 'Human', false);

    bot1.addCard({ suit: 'SPADES', rank: 'ACE' });
    bot1.addCard({ suit: 'SPADES', rank: 'KING' });

    // bot2 has ONLY 1 card (their last card!)
    bot2.addCard({ suit: 'SPADES', rank: 'SEVEN' });

    bot3.addCard({ suit: 'SPADES', rank: 'FOUR' });
    bot3.addCard({ suit: 'SPADES', rank: 'FIVE' });

    human.addCard({ suit: 'SPADES', rank: 'TWO' });
    human.addCard({ suit: 'SPADES', rank: 'THREE' });

    const players = [human, bot1, bot2, bot3];
    const state = new GameState(players);
    // bot1 leads
    state.setCurrentTurnPlayerId('bot1');

    const session = sessionManager.createSession('mid-trick-shed-test', state, players);

    const events: any[] = [];
    (controller as any).runBotTurnsIfApplicable(session, events);

    const view = (controller as any).mapToView(session, events);

    // CRITICAL: Must be human's turn!
    expect(view.currentTurnPlayerId).toBe('human');
    // Table pile must have 3 cards waiting for human
    expect(view.tablePile.length).toBe(3);
    expect(bot2.getHand().length).toBe(0);
    expect(bot2.hasGottenAway()).toBe(true);

    // Human plays their 2 of Spades
    const nextView = await controller.playCard('mid-trick-shed-test', {
      playerId: 'human',
      card: { suit: 'SPADES', rank: 'TWO' },
    });

    // The completed trick with 4 cards was resolved.
    // Since Bot1 won the trick, Bot1 led the next trick and Bot3 followed,
    // bringing the turn back to human for the next round!
    expect(nextView.currentTurnPlayerId).toBe('human');
    expect(nextView.tablePile.length).toBe(2); // Bot1 lead + Bot3 follow in next trick
  });

  it('should ensure 4th player plays when human in 3rd seat sheds their last card', async () => {
    const sessionManager = new GameSessionManager();
    const controller = new GameController(undefined, undefined, undefined, sessionManager);

    // Order: human (0) -> bot1 (1) -> bot2 (2) -> bot3 (3)
    // Trick order: bot1 (P1) -> bot2 (P2) -> human (P3) -> bot3 (P4)
    const human = new Player('human', 'Human', false);
    const bot1 = new Player('bot1', 'Bot 1', true);
    const bot2 = new Player('bot2', 'Bot 2', true);
    const bot3 = new Player('bot3', 'Bot 3', true);

    bot1.addCard({ suit: 'SPADES', rank: 'ACE' });
    bot1.addCard({ suit: 'SPADES', rank: 'KING' });

    bot2.addCard({ suit: 'SPADES', rank: 'SEVEN' });
    bot2.addCard({ suit: 'SPADES', rank: 'EIGHT' });

    // Human has ONLY 1 card (4 of Spades)
    human.addCard({ suit: 'SPADES', rank: 'FOUR' });

    bot3.addCard({ suit: 'SPADES', rank: 'FIVE' });
    bot3.addCard({ suit: 'SPADES', rank: 'SIX' });

    const players = [human, bot1, bot2, bot3];
    const state = new GameState(players);
    // bot2 leads so trick order is: bot2 (1st) -> bot3 (2nd) -> human (3rd) -> bot1 (4th)
    state.setCurrentTurnPlayerId('bot2');

    const session = sessionManager.createSession('human-3rd-shed-test', state, players);

    // 1. bot1 leads A of Spades, bot2 plays 7 of Spades
    // Then turn stops at human!
    (controller as any).runBotTurnsIfApplicable(session, []);

    const view = (controller as any).mapToView(session, []);
    expect(view.currentTurnPlayerId).toBe('human');
    expect(view.tablePile.length).toBe(2);

    // 2. Human plays 4 of Spades (their LAST card!)
    const nextView = await controller.playCard('human-3rd-shed-test', {
      playerId: 'human',
      card: { suit: 'SPADES', rank: 'FOUR' },
    });

    // Verify events:
    // 1. Human plays 4 of Spades
    // 2. Human escapes
    // 3. Bot1 (4th seat) MUST play in this trick before it resolves!
    const playEvents = nextView.events.filter(e => e.eventType === 'PLAY');
    const firstBotAfterHuman = playEvents.find(e => e.playerId === 'bot1');
    expect(firstBotAfterHuman).toBeDefined();
    expect(firstBotAfterHuman?.description).toContain('Bot 1 played');
  });

  it('should include backend-computed coin rewards in GameViewDTO mid-match and on tournament completion', async () => {
    const sessionManager = new GameSessionManager();
    const mockPersistence: any = {
      initMatch: async () => null,
      recordHandResult: async () => null,
      completeMatch: async () => {},
      abandonMatch: async () => {},
    };
    const controller = new GameController(
      undefined,
      undefined,
      undefined,
      sessionManager,
      mockPersistence
    );

    const human = new Player('human', 'Human', false);
    const bot1 = new Player('bot1', 'Bot 1', true);
    const bot2 = new Player('bot2', 'Bot 2', true);
    const bot3 = new Player('bot3', 'Bot 3', true);

    const players = [human, bot1, bot2, bot3];
    const state = new GameState(players);
    const session = sessionManager.createSession('rewards-dto-test', state, players);

    // Mid-match: 2 hands completed, not yet >= 100
    session.hands.push(
      {
        handNumber: 1,
        winnerId: 'human',
        kazhudhaPlayerId: 'bot3',
        scores: { human: 20, bot1: 15, bot2: 10, bot3: 0 },
      },
      {
        handNumber: 2,
        winnerId: 'bot1',
        kazhudhaPlayerId: 'bot3',
        scores: { human: 10, bot1: 20, bot2: 15, bot3: 0 },
      }
    );

    const midView = (controller as any).mapToView(session, []);
    expect(midView.tournamentOver).toBe(false);
    // 20 (8) + 10 (3) = 11 handCoins/handXp, 0 matchBonus
    expect(midView.rewards).toEqual({
      handCoins: 11,
      matchBonusCoins: 0,
      totalCoins: 11,
      handXp: 11,
      matchBonusXp: 0,
      totalXp: 11,
    });

    // Tournament completion: add hands so human finishes Rank 1 (total 110 >= 100)
    for (let h = 3; h <= 6; h++) {
      session.hands.push({
        handNumber: h,
        winnerId: 'human',
        kazhudhaPlayerId: 'bot3',
        scores: { human: 20, bot1: 15, bot2: 10, bot3: 0 },
      });
    }

    const finalView = (controller as any).mapToView(session, []);
    expect(finalView.tournamentOver).toBe(true);
    // 11 + (4 * 8) = 43 handCoins/handXp, + 50 Rank 1 matchBonus = 93
    expect(finalView.rewards).toEqual({
      handCoins: 43,
      matchBonusCoins: 50,
      totalCoins: 93,
      handXp: 43,
      matchBonusXp: 50,
      totalXp: 93,
    });
  });

  it('should not end game when last active bot leads Ace of Spades and human holds 3 non-spade cards, allowing human to Vettu', async () => {
    const sessionManager = new GameSessionManager();
    const mockPersistence: any = {
      initMatch: async () => null,
      recordHandResult: async () => null,
      completeMatch: async () => {},
      abandonMatch: async () => {},
    };
    const controller = new GameController(
      undefined,
      undefined,
      undefined,
      sessionManager,
      mockPersistence
    );

    const human = new Player('human', 'Human', false);
    const bot1 = new Player('bot1', 'Bot 1', true);
    const bot2 = new Player('bot2', 'Bot 2', true);
    const bot3 = new Player('bot3', 'Bot 3', true);

    bot2.setHasGottenAway(true);
    bot3.setHasGottenAway(true);
    bot1.addCard({ suit: 'SPADES', rank: 'ACE' });
    human.addCards([
      { suit: 'HEARTS', rank: 'KING' },
      { suit: 'DIAMONDS', rank: 'SEVEN' },
      { suit: 'CLUBS', rank: 'FOUR' },
    ]);

    const players = [human, bot1, bot2, bot3];
    const state = new GameState(players);
    state.getEscapedPlayerIds().push('bot2', 'bot3');
    state.setCurrentTurnPlayerId('bot1');

    const session = sessionManager.createSession('last-bot-ace-spade-vettu', state, players);

    // 1. Bot 1 plays its single Ace of Spades
    const events: any[] = [];
    (controller as any).runBotTurnsIfApplicable(session, events);
    const viewAfterBotLead = (controller as any).mapToView(session, events);

    expect(viewAfterBotLead.gameOver).toBe(false);
    expect(viewAfterBotLead.currentTurnPlayerId).toBe('human');
    expect(viewAfterBotLead.activeRoundSuit).toBe('SPADES');
    expect(viewAfterBotLead.tablePile).toEqual([
      { playerId: 'bot1', card: { suit: 'SPADES', rank: 'ACE' } },
    ]);
    expect(viewAfterBotLead.humanHand).toHaveLength(3);

    // 2. Human plays a non-spade card (King of Hearts) -> Vettu on Bot 1
    const viewAfterHumanCut = await controller.playCard('last-bot-ace-spade-vettu', {
      playerId: 'human',
      card: { suit: 'HEARTS', rank: 'KING' },
    });

    expect(viewAfterHumanCut.gameOver).toBe(false);
    expect(viewAfterHumanCut.events.some((e) => e.eventType === 'VETTU' && e.playerId === 'human')).toBe(true);
    expect(bot1.hasGottenAway()).toBe(false);
    expect(viewAfterHumanCut.humanHand).toHaveLength(2);
    // Bot 1 received the 2-card pile (A♠, K♥) and immediately led 1 card in the next trick
    expect(viewAfterHumanCut.currentTurnPlayerId).toBe('human');
    expect(viewAfterHumanCut.tablePile).toHaveLength(1);
    const bot1Dto = viewAfterHumanCut.otherPlayers.find((p) => p.id === 'bot1');
    expect(bot1Dto?.hasGottenAway).toBe(false);
    expect(bot1Dto?.handSize).toBe(1);
  });
});
