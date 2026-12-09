import { Component, signal, computed, viewChild, input, AfterViewInit, inject, DestroyRef } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { GameStateService, Card, PlayedCard, GameViewDTO, GameEvent, MatchRewardsSummaryDTO } from '../../core/services/game-state.service';
import { AdBannerComponent } from '../shared/ad-banner/ad-banner.component';
import { OpponentSeatComponent, RankChip } from './components/opponent-seat/opponent-seat.component';
import { HumanHandComponent, HandCard } from './components/human-hand/human-hand.component';
import { CenterTrickPileComponent, TrickCard } from './components/center-trick-pile/center-trick-pile.component';
import { ActionBarComponent } from './components/action-bar/action-bar.component';
import { CardFlightLayerComponent, FlightItem } from './components/card-flight-layer/card-flight-layer.component';
import { GameResultComponent, GameResultPlayer } from './components/game-result/game-result.component';
import { CustomLoaderComponent } from '../shared/custom-loader/custom-loader.component';
import { AuthService } from '../../core/services/auth.service';

export interface PlayerSeatState {
  id: string;
  name: string;
  score: number;
  cardCount: number;
  isCurrentTurn: boolean;
  position: 'top' | 'left' | 'right' | 'bottom';
}

export interface PlayedCardItem {
  playerId: string;
  rank: string;
  suit: 'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS';
  position: 'top' | 'left' | 'right' | 'bottom';
}

@Component({
  selector: 'app-card-table',
  imports: [
    AdBannerComponent,
    OpponentSeatComponent,
    HumanHandComponent,
    CenterTrickPileComponent,
    ActionBarComponent,
    CardFlightLayerComponent,
    GameResultComponent,
    CustomLoaderComponent
  ],
  templateUrl: './card-table.component.html',
  styleUrls: ['./card-table.component.css']
})
export class CardTableComponent implements AfterViewInit {
  private readonly gameStateService = inject(GameStateService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private isDestroyed = false;

  readonly flightLayer = viewChild(CardFlightLayerComponent);

  /** Whether the active player is playing in guest mode */
  readonly isGuest = computed<boolean>(() => !this.authService.isAuthenticated());

  /** Whether to automatically start dealing cards on page load (defaults to true) */
  readonly autoDeal = input<boolean>(true);

  /** Whether the custom 3D card loader overlay is actively displayed */
  readonly isLoading = signal<boolean>(false);

  /** Loading message displayed beneath the animated cards */
  readonly loadingText = signal<string>('Shuffling deck...');

  /** Minimum display duration for the shuffle loader in ms (defaults to 2000ms) */
  readonly shuffleDelayMs = input<number>(2000);

  /** Height in pixels allocated for the top ad banner (between 50px and 60px) */
  readonly adSlotHeight = 54;

  /** Pause duration in ms after all players have played their card in a trick before clearing the pile */
  readonly TRICK_COMPLETION_PAUSE_MS = 1200;

  /** Session ID for the active game session */
  sessionId = this.createSessionId();

  private createSessionId(): string {
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    return `session_${Date.now()}_${rand}`;
  }

  /** Whether a 52-card deal animation is actively in progress */
  readonly isDealing = signal<boolean>(false);

  /** Whether the cards have finished being dealt for the active round */
  readonly hasDealt = signal<boolean>(false);

  /** Whether event animations (bot plays, vettu flash, escapes) are actively running */
  readonly isReplaying = signal<boolean>(false);

  /** Remaining cards in the center deck stack during new game dealing */
  readonly remainingDeck = signal<number>(0);

  /** Active player turn ID ('human', 'bot1', 'bot2', 'bot3') */
  readonly currentTurnPlayerId = signal<string | null>(null);

  /** Card counts for all players tracked during visual animations */
  readonly visualCardCounts = signal<Record<string, number>>({
    human: 0,
    bot1: 0,
    bot2: 0,
    bot3: 0
  });

  /** Active cards currently played on the center trick pile */
  readonly centerCards = signal<PlayedCardItem[]>([]);

  /** Human player's hand cards */
  readonly humanCards = signal<HandCard[]>([]);

  /** Temporary toast alert message */
  readonly toastMessage = signal<string | null>(null);

  /** Temporary toast alert message for action bar text badge */
  readonly toastBadgeText = signal<string>('');

  /** Vettu strike alert notification message */
  readonly vettuAlertMessage = signal<string | null>(null);

  /** Text currently displayed in the action bar text badge */
  readonly actionBadgeText = computed<string>(() => {
    return this.vettuAlertMessage() || this.toastBadgeText();
  });

  /** Whether a vettu flash effect is actively animating on the center table */
  readonly isVettuFlashing = signal<boolean>(false);

  /** Order of players who have successfully escaped (shed all cards) */
  readonly escapedOrder = signal<string[]>([]);
  /** Players who shed their last card during the active trick, pending confirmation upon trick resolution */
  pendingEscapes: string[] = [];

  /** Whether the game result modal is visible */
  readonly showGameResultModal = signal<boolean>(false);

  /** Raw reactive game state signal from backend service */
  readonly gameState = computed(() => this.gameStateService.gameState());

  /** Hand history list for results scoreboard */
  readonly hands = computed(() => this.gameState()?.hands || []);

  /** Whether the tournament has completed */
  readonly tournamentOver = computed(() => this.gameState()?.tournamentOver || false);

  /** Backend-computed rewards summary for display */
  readonly rewards = computed<MatchRewardsSummaryDTO | null>(() => this.gameState()?.rewards ?? null);

  /** Kazhudha player ID for the round if applicable */
  readonly kazhudhaPlayerId = computed(() => this.gameState()?.kazhudhaPlayerId || null);

  /** Whether the human player has finished cards and can skip remaining bot turns */
  readonly canSkip = computed<boolean>(() => {
    return (
      !this.isDealing() &&
      this.hasDealt() &&
      this.humanCards().length === 0 &&
      !this.showGameResultModal()
    );
  });

  /** Players list for scoreboard */
  readonly playersList = computed<GameResultPlayer[]>(() => [
    { id: 'human', name: 'You' },
    { id: 'bot1', name: this.getPlayerName('bot1') },
    { id: 'bot2', name: this.getPlayerName('bot2') },
    { id: 'bot3', name: this.getPlayerName('bot3') }
  ]);

  /** Leading suit for the active trick */
  readonly activeRoundSuit = computed(() => this.gameState()?.activeRoundSuit || null);

  private eventQueue: GameEvent[] = [];
  private lastProcessedState: GameViewDTO | null = null;

  /** Top player (Opponent: bot2) */
  readonly topPlayer = computed<PlayerSeatState>(() => ({
    id: 'bot2',
    name: this.getPlayerName('bot2'),
    score: this.getPlayerTotalScore('bot2'),
    cardCount: this.visualCardCounts()['bot2'] ?? 0,
    isCurrentTurn: this.currentTurnPlayerId() === 'bot2',
    position: 'top'
  }));

  /** Left player (Opponent: bot1) */
  readonly leftPlayer = computed<PlayerSeatState>(() => ({
    id: 'bot1',
    name: this.getPlayerName('bot1'),
    score: this.getPlayerTotalScore('bot1'),
    cardCount: this.visualCardCounts()['bot1'] ?? 0,
    isCurrentTurn: this.currentTurnPlayerId() === 'bot1',
    position: 'left'
  }));

  /** Right player (Opponent: bot3) */
  readonly rightPlayer = computed<PlayerSeatState>(() => ({
    id: 'bot3',
    name: this.getPlayerName('bot3'),
    score: this.getPlayerTotalScore('bot3'),
    cardCount: this.visualCardCounts()['bot3'] ?? 0,
    isCurrentTurn: this.currentTurnPlayerId() === 'bot3',
    position: 'right'
  }));

  /** Bottom player (Human: You) */
  readonly humanPlayer = computed<PlayerSeatState>(() => ({
    id: 'human',
    name: 'You',
    score: this.getPlayerTotalScore('human'),
    cardCount: this.humanCards().length,
    isCurrentTurn: this.currentTurnPlayerId() === 'human',
    position: 'bottom'
  }));

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
    });
  }

  ngAfterViewInit(): void {
    if (this.route?.snapshot?.queryParamMap?.get('loader') === 'true') {
      this.isLoading.set(true);
      return;
    }

    if (this.autoDeal()) {
      this.isLoading.set(true);
      setTimeout(() => {
        if (!this.isDestroyed) {
          this.startNewGameDeal();
        }
      }, 0);
    }
  }

  getPlayerName(id: string): string {
    if (id === 'human') return 'You';
    const player = this.gameState()?.otherPlayers?.find((p) => p.id === id);
    if (player && player.name && !player.name.startsWith('Bot ')) {
      return player.name;
    }
    switch (id) {
      case 'bot1': return 'Jenny';
      case 'bot2': return 'Leo';
      case 'bot3': return 'Sofia';
      default: return id;
    }
  }

  getPlayerPosition(id: string): 'top' | 'left' | 'right' | 'bottom' {
    switch (id) {
      case 'bot1': return 'left';
      case 'bot2': return 'top';
      case 'bot3': return 'right';
      case 'human': return 'bottom';
      default: return 'bottom';
    }
  }

  getPlayerTotalScore(playerId: string): number {
    const hands = this.gameState()?.hands || [];
    return hands.reduce((sum, h) => sum + (h.scores[playerId] || 0), 0);
  }

  /** Number of active players participating in the currently ongoing trick */
  private activeTrickPlayerCount: number = 4;

  /** Updates the active trick player count based on players who have already escaped */
  updateActiveTrickPlayerCount(): void {
    const escaped = this.escapedOrder().length;
    this.activeTrickPlayerCount = Math.max(2, 4 - escaped);
  }

  getActivePlayersCount(): number {
    if (this.centerCards().length === 0) {
      const escaped = this.escapedOrder().length;
      return Math.max(2, 4 - escaped);
    }
    return this.activeTrickPlayerCount;
  }

  getTrickWinner(cards: PlayedCardItem[]): { playerId: string; name: string } | null {
    if (cards.length === 0) return null;
    const leadSuit = cards[0].suit;
    const rankVals: Record<string, number> = {
      '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
      'J': 11, 'Q': 12, 'K': 13, 'A': 14,
      'TWO': 2, 'THREE': 3, 'FOUR': 4, 'FIVE': 5, 'SIX': 6, 'SEVEN': 7, 'EIGHT': 8,
      'NINE': 9, 'TEN': 10, 'JACK': 11, 'QUEEN': 12, 'KING': 13, 'ACE': 14
    };
    let highestVal = -1;
    let winnerId = cards[0].playerId;
    for (const c of cards) {
      if (c.suit === leadSuit) {
        const val = rankVals[c.rank] || 0;
        if (val > highestVal) {
          highestVal = val;
          winnerId = c.playerId;
        }
      }
    }
    return { playerId: winnerId, name: this.getPlayerName(winnerId) };
  }

  getRankChip(playerId: string): RankChip | null {
    const order = this.escapedOrder();
    const idx = order.indexOf(playerId);
    if (idx === 0) return { label: '1st', type: 'gold' };
    if (idx === 1) return { label: '2nd', type: 'silver' };
    if (idx === 2) return { label: '3rd', type: 'bronze' };
    return null;
  }

  confirmEscape(playerId: string): void {
    if (!this.escapedOrder().includes(playerId)) {
      this.escapedOrder.update(order => [...order, playerId]);
      this.showToast(`🎉 ${this.getPlayerName(playerId)} escaped!`);
    }
  }

  commitPendingEscapes(): void {
    if (this.pendingEscapes.length === 0) return;
    const escapes = [...this.pendingEscapes];
    this.pendingEscapes = [];
    for (const playerId of escapes) {
      this.confirmEscape(playerId);
    }
  }

  getSuitSymbol(suit: string): string {
    switch (suit) {
      case 'SPADES': return '♠';
      case 'HEARTS': return '♥';
      case 'DIAMONDS': return '♦';
      case 'CLUBS': return '♣';
      default: return '♠';
    }
  }

  isRedSuit(suit: string): boolean {
    return suit === 'HEARTS' || suit === 'DIAMONDS';
  }

  sortCards(cards: HandCard[]): HandCard[] {
    const suitOrder: Record<string, number> = { 'SPADES': 0, 'HEARTS': 1, 'CLUBS': 2, 'DIAMONDS': 3 };
    const rankOrder: Record<string, number> = {
      '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
      'J': 11, 'Q': 12, 'K': 13, 'A': 14,
      'TWO': 2, 'THREE': 3, 'FOUR': 4, 'FIVE': 5, 'SIX': 6, 'SEVEN': 7, 'EIGHT': 8,
      'NINE': 9, 'TEN': 10, 'JACK': 11, 'QUEEN': 12, 'KING': 13, 'ACE': 14
    };
    return [...cards].sort((a, b) => {
      const sDiff = (suitOrder[a.suit] ?? 0) - (suitOrder[b.suit] ?? 0);
      if (sDiff !== 0) return sDiff;
      return (rankOrder[a.rank] ?? 0) - (rankOrder[b.rank] ?? 0);
    });
  }

  generateDeck(): Array<{ rank: string; suit: 'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS' }> {
    const suits: Array<'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS'> = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
    const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
    const deck: Array<{ rank: string; suit: 'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS' }> = [];
    for (const suit of suits) {
      for (const rank of ranks) {
        deck.push({ rank, suit });
      }
    }
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  showToast(message: string, durationMs: number = 2200): void {
    this.toastMessage.set(message);
    this.toastBadgeText.set(message);

    setTimeout(() => {
      if (this.toastMessage() === message) {
        this.toastMessage.set(null);
      }
      if (this.toastBadgeText() === message) {
        this.toastBadgeText.set('');
      }
    }, durationMs);
  }

  onSkipGame(): void {
    if (this.isDealing() || this.isDestroyed) return;

    // Clear active playback queue and reset animations
    this.eventQueue = [];
    this.centerCards.set([]);
    this.isVettuFlashing.set(false);
    this.vettuAlertMessage.set(null);
    this.isReplaying.set(false);
    this.updateActiveTrickPlayerCount();

    // Apply latest game state from backend
    const finalState = this.lastProcessedState || this.gameState();
    if (finalState) {
      this.currentTurnPlayerId.set(finalState.currentTurnPlayerId);
      this.humanCards.set(this.sortCards(finalState.humanHand as HandCard[]));

      const finalCounts: Record<string, number> = {
        human: finalState.humanHand.length,
        bot1: finalState.otherPlayers.find(p => p.id === 'bot1')?.handSize ?? 0,
        bot2: finalState.otherPlayers.find(p => p.id === 'bot2')?.handSize ?? 0,
        bot3: finalState.otherPlayers.find(p => p.id === 'bot3')?.handSize ?? 0
      };
      this.visualCardCounts.set(finalCounts);

      for (const bot of finalState.otherPlayers) {
        const isInActiveTrick = finalState.tablePile.some(pc => pc.playerId === bot.id);
        if (
          bot.hasGottenAway &&
          !isInActiveTrick &&
          !this.pendingEscapes.includes(bot.id) &&
          !this.escapedOrder().includes(bot.id)
        ) {
          this.escapedOrder.update(order => [...order, bot.id]);
        }
      }
      const humanInActiveTrick = finalState.tablePile.some(pc => pc.playerId === 'human');
      if (
        finalState.humanHand.length === 0 &&
        !humanInActiveTrick &&
        !this.pendingEscapes.includes('human') &&
        finalState.kazhudhaPlayerId !== 'human' &&
        !this.escapedOrder().includes('human')
      ) {
        this.escapedOrder.update(order => [...order, 'human']);
      }

      if (finalState.gameOver) {
        this.showGameResultModal.set(true);
      }
    }
  }

  /**
   * Handles timeout when the human player fails to play a card within the 20-second turn timer.
   * Marks the match as abandoned in the backend and navigates to the Match Abandoned page.
   */
  onHumanTurnTimeout(): void {
    if (this.isDestroyed) return;
    this.gameStateService.abandonMatch(this.sessionId).subscribe({
      error: (err) => console.warn('Error abandoning match on timeout:', err)
    });
    this.router.navigate(['/match-abandoned']);
  }

  onRestartGame(): void {
    this.showGameResultModal.set(false);
    const isTournamentComplete = this.tournamentOver();
    // Continue match for next hand if tournament is still ongoing; start fresh tournament only when complete
    this.startNewGameDeal(isTournamentComplete);
  }

  /**
   * Triggers the custom loader overlay for preview or manual shuffling.
   */
  triggerLoader(durationMs: number = 3000, text: string = 'Shuffling deck...'): void {
    this.loadingText.set(text);
    this.isLoading.set(true);
    setTimeout(() => {
      if (!this.isDestroyed) {
        this.isLoading.set(false);
      }
    }, durationMs);
  }

  async startNewGameDeal(isFreshSession: boolean = false): Promise<void> {
    if (this.isDealing() || this.isDestroyed) return;

    this.isDealing.set(true);
    this.isLoading.set(true);
    this.loadingText.set('Shuffling deck...');

    if (isFreshSession) {
      this.sessionId = this.createSessionId();
    }

    // Reset table state for new deal
    this.hasDealt.set(false);
    this.centerCards.set([]);
    this.humanCards.set([]);
    this.eventQueue = [];
    this.pendingEscapes = [];
    this.isReplaying.set(false);
    this.toastMessage.set(null);
    this.toastBadgeText.set('');
    this.vettuAlertMessage.set(null);
    this.showGameResultModal.set(false);
    this.visualCardCounts.set({ bot1: 0, bot2: 0, bot3: 0, human: 0 });
    this.currentTurnPlayerId.set(null);
    this.updateActiveTrickPlayerCount();

    // Call backend service to start/deal new game
    let initialState: GameViewDTO;
    try {
      initialState = await new Promise<GameViewDTO>((resolve, reject) => {
        this.gameStateService.startGame(this.sessionId).subscribe({
          next: state => resolve(state),
          error: err => reject(err)
        });
      });
    } catch (err) {
      console.error('Failed to start game via backend:', err);
      this.isDealing.set(false);
      this.isLoading.set(false);
      this.hasDealt.set(false);
      return;
    }

    if (this.isDestroyed) return;

    const delay = this.autoDeal() ? this.shuffleDelayMs() : 0;
    if (delay > 0) {
      await new Promise(resolve => setTimeout(resolve, delay));
    }
    if (this.isDestroyed) return;

    this.isLoading.set(false);

    // Reset escape sequence if new tournament or empty escape state
    if (!initialState.gameOver) {
      this.escapedOrder.set([]);
      this.pendingEscapes = [];
    }

    // Stack full 52-card deck in center
    this.remainingDeck.set(52);

    const initialHumanHand = [...initialState.humanHand];
    const targets: Array<'left' | 'top' | 'right' | 'bottom'> = ['left', 'top', 'right', 'bottom'];

    // Distribute cards round-robin from center deck (pitching 52 cards)
    let humanCardIndex = 0;
    for (let i = 0; i < 52; i++) {
      if (this.isDestroyed) return;

      const target = targets[i % 4];
      const isHumanTarget = target === 'bottom';
      const card = isHumanTarget ? initialHumanHand[humanCardIndex++] : undefined;

      this.flightLayer()?.triggerFlight({
        id: `deal-${i}-${Date.now()}`,
        rank: card?.rank,
        suit: card?.suit,
        from: 'bottom',
        to: target,
        mode: 'deal',
        isFaceDown: true,
        durationMs: 200
      });

      this.remainingDeck.update(c => Math.max(0, c - 1));
      await new Promise(resolve => setTimeout(resolve, 45));
    }

    // Wait for final card to land
    await new Promise(resolve => setTimeout(resolve, 220));
    if (this.isDestroyed) return;

    // Hand populated from backend state & sorted cleanly
    this.humanCards.set(this.sortCards(initialHumanHand as HandCard[]));

    // Initialize player hand counts
    this.visualCardCounts.set({
      bot1: 13,
      bot2: 13,
      bot3: 13,
      human: initialHumanHand.length
    });

    this.isDealing.set(false);
    this.hasDealt.set(true);

    // Process initial turn and any bot plays if bot started with Ace of Spades
    this.processNewState(initialState);
  }

  async onCardPlayed(card: HandCard): Promise<void> {
    if (this.isDealing() || this.isReplaying() || this.isDestroyed) return;

    if (this.currentTurnPlayerId() !== 'human') {
      this.showToast('It is not your turn!');
      return;
    }

    // Check suit following rule
    const activeSuit = this.activeRoundSuit();
    if (this.centerCards().length > 0 && activeSuit && card.suit !== activeSuit) {
      const hasActiveSuit = this.humanCards().some(c => c.suit === activeSuit);
      if (hasActiveSuit) {
        this.showToast(`Must follow active suit (${activeSuit})!`);
        return;
      }
    }

    this.isReplaying.set(true);

    // Remove played card from human visual hand immediately
    this.humanCards.update(cards => cards.filter(c => !(c.rank === card.rank && c.suit === card.suit)));
    this.visualCardCounts.update(counts => ({
      ...counts,
      human: Math.max(0, (counts['human'] || 0) - 1)
    }));

    if (this.humanCards().length === 0) {
      if (!this.pendingEscapes.includes('human') && !this.escapedOrder().includes('human')) {
        this.pendingEscapes.push('human');
      }
    }

    // Trigger flight animation from bottom to table center and await its landing (linear slow motion)
    await this.flightLayer()?.triggerFlight({
      id: 'play-human-' + Date.now(),
      rank: card.rank,
      suit: card.suit,
      from: 'bottom',
      durationMs: 800
    });

    if (this.isDestroyed) return;

    // Place the card in the center trick pile upon landing
    const currentPile = this.centerCards();
    const alreadyPlayed = currentPile.some(c => c.playerId === 'human');
    if (currentPile.length === 0 || alreadyPlayed) {
      this.updateActiveTrickPlayerCount();
    }
    const nextPile = alreadyPlayed ? [] : [...currentPile];
    nextPile.push({
      playerId: 'human',
      rank: card.rank,
      suit: card.suit as any,
      position: 'bottom'
    });
    this.centerCards.set(nextPile);

    // If this play is a Vettu strike, let the Vettu event handler process the penalty and pile clearing
    const isVettuPlay = currentPile.length > 0 && activeSuit && card.suit !== activeSuit;

    // If all active players have played a card in this trick, pause before clearing
    if (!isVettuPlay && nextPile.length >= this.getActivePlayersCount()) {
      const winner = this.getTrickWinner(nextPile);
      if (winner) {
        this.showToast(`👑 ${winner.name} will lead the next turn!`, 1200);
      }
      await new Promise(r => setTimeout(r, this.TRICK_COMPLETION_PAUSE_MS));
      if (this.isDestroyed) return;
      this.centerCards.set([]);
      this.updateActiveTrickPlayerCount();
      this.commitPendingEscapes();
      await new Promise(r => setTimeout(r, 200));
    }

    // Call backend engine to process card play
    const engineCard: Card = { rank: card.rank as any, suit: card.suit as any };
    this.gameStateService.playCard('human', engineCard, this.sessionId).subscribe({
      next: (newState: GameViewDTO) => {
        // Human card is already landed; filter out initial human play event from replay queue
        const remainingEvents = [...newState.events];
        if (remainingEvents.length > 0 && remainingEvents[0].eventType === 'PLAY' && remainingEvents[0].playerId === 'human') {
          remainingEvents.shift();
        }
        this.lastProcessedState = newState;
        this.eventQueue = remainingEvents;
        this.runNextEvent(newState);
      },
      error: (err: any) => {
        console.error('Error playing card:', err);
        this.isReplaying.set(false);
        const backendMessage = err?.error?.error || err?.message || 'Invalid card play!';
        if (
          typeof backendMessage === 'string' &&
          backendMessage.toLowerCase().includes('session not found')
        ) {
          this.showToast('Session expired — starting a new table...', 2000);
          void this.startNewGameDeal(true);
          return;
        }
        this.showToast(backendMessage);
        // Restore hand from current backend state
        const current = this.gameState();
        if (current) {
          this.humanCards.set(this.sortCards(current.humanHand as HandCard[]));
        }
      }
    });
  }

  onFlightComplete(result: { flightId: string; item: FlightItem }): void {
    // Handling dealt card landing into a player's hand during deal mode
    if (result.item.mode === 'deal') {
      const target = result.item.to || 'bottom';
      switch (target) {
        case 'left':
          this.visualCardCounts.update(c => ({ ...c, bot1: (c['bot1'] || 0) + 1 }));
          break;
        case 'top':
          this.visualCardCounts.update(c => ({ ...c, bot2: (c['bot2'] || 0) + 1 }));
          break;
        case 'right':
          this.visualCardCounts.update(c => ({ ...c, bot3: (c['bot3'] || 0) + 1 }));
          break;
        case 'bottom':
          if (result.item.rank && result.item.suit) {
            this.humanCards.update(cards => [
              ...cards,
              { rank: result.item.rank!, suit: result.item.suit as any }
            ]);
          }
          this.visualCardCounts.update(c => ({ ...c, human: (c['human'] || 0) + 1 }));
          break;
      }
      return;
    }
  }

  private processNewState(state: GameViewDTO): void {
    if (this.lastProcessedState === state) return;
    this.lastProcessedState = state;

    // Queue up events from backend
    this.eventQueue = [...state.events];

    if (!this.isReplaying()) {
      this.runNextEvent(state);
    }
  }

  private async runNextEvent(finalState: GameViewDTO): Promise<void> {
    if (this.isDestroyed) return;

    if (this.eventQueue.length === 0) {
      this.isReplaying.set(false);

      // Synchronize visual state with final state
      this.currentTurnPlayerId.set(finalState.currentTurnPlayerId);
      this.humanCards.set(this.sortCards(finalState.humanHand as HandCard[]));

      const finalCounts: Record<string, number> = {
        human: finalState.humanHand.length,
        bot1: finalState.otherPlayers.find(p => p.id === 'bot1')?.handSize ?? 0,
        bot2: finalState.otherPlayers.find(p => p.id === 'bot2')?.handSize ?? 0,
        bot3: finalState.otherPlayers.find(p => p.id === 'bot3')?.handSize ?? 0
      };
      this.visualCardCounts.set(finalCounts);

      // Sync trick pile: if table pile is empty, clear it
      if (finalState.tablePile.length === 0) {
        if (this.centerCards().length >= this.getActivePlayersCount()) {
          const winner = this.getTrickWinner(this.centerCards());
          if (winner) {
            this.showToast(`👑 ${winner.name} will lead the next turn!`, 1200);
          }
          await new Promise(r => setTimeout(r, this.TRICK_COMPLETION_PAUSE_MS));
          if (this.isDestroyed) return;
        }
        this.centerCards.set([]);
        this.updateActiveTrickPlayerCount();
        this.commitPendingEscapes();
      } else {
        this.centerCards.set(
          finalState.tablePile.map(pc => ({
            playerId: pc.playerId,
            rank: pc.card.rank,
            suit: pc.card.suit,
            position: this.getPlayerPosition(pc.playerId)
          }))
        );
      }

      // Check for escaped players
      for (const bot of finalState.otherPlayers) {
        const isInActiveTrick = finalState.tablePile.some(pc => pc.playerId === bot.id);
        if (
          bot.hasGottenAway &&
          !isInActiveTrick &&
          !this.pendingEscapes.includes(bot.id) &&
          !this.escapedOrder().includes(bot.id)
        ) {
          this.escapedOrder.update(order => [...order, bot.id]);
        }
      }
      const humanInActiveTrick = finalState.tablePile.some(pc => pc.playerId === 'human');
      if (
        finalState.humanHand.length === 0 &&
        !humanInActiveTrick &&
        !this.pendingEscapes.includes('human') &&
        finalState.kazhudhaPlayerId !== 'human' &&
        !this.escapedOrder().includes('human')
      ) {
        this.escapedOrder.update(order => [...order, 'human']);
      }

      // Show Game Result modal if round or tournament is complete
      if (finalState.gameOver) {
        this.showGameResultModal.set(true);
      }

      return;
    }

    this.isReplaying.set(true);
    const event = this.eventQueue.shift()!;

    if (event.eventType === 'PLAY' && event.card) {
      this.currentTurnPlayerId.set(event.playerId);

      if (event.playerId === 'human') {
        // Human card flight was already executed upon user click; ensure pile reflects it
        const currentPile = this.centerCards();
        const alreadyInPile = currentPile.some(c => c.playerId === 'human');
        if (currentPile.length === 0) {
          this.updateActiveTrickPlayerCount();
        }
        let nextPile = currentPile;
        if (!alreadyInPile) {
          nextPile = [
            ...currentPile,
            {
              playerId: 'human',
              rank: event.card.rank,
              suit: event.card.suit,
              position: 'bottom'
            }
          ];
          this.centerCards.set(nextPile);
        }

        if (nextPile.length >= this.getActivePlayersCount()) {
          const winner = this.getTrickWinner(nextPile);
          if (winner) {
            this.showToast(`👑 ${winner.name} will lead the next turn!`, 1200);
          }
          await new Promise(r => setTimeout(r, this.TRICK_COMPLETION_PAUSE_MS));
          if (this.isDestroyed) return;
          this.centerCards.set([]);
          this.updateActiveTrickPlayerCount();
          this.commitPendingEscapes();
          await new Promise(r => setTimeout(r, 200));
        }

        await new Promise(r => setTimeout(r, 150));
        this.runNextEvent(finalState);
      } else {
        // Bot turn!
        // 1. Thinking delay so player can track the game flow
        await new Promise(r => setTimeout(r, 550));
        if (this.isDestroyed) return;

        // 2. Launch flight animation from bot seat to table center (linear slow motion)
        const position = this.getPlayerPosition(event.playerId);
        await this.flightLayer()?.triggerFlight({
          id: `bot-play-${Date.now()}`,
          rank: event.card.rank,
          suit: event.card.suit,
          from: position,
          durationMs: 600
        });

        // 3. Add to center trick pile
        const currentPile = this.centerCards();
        const alreadyPlayed = currentPile.some(c => c.playerId === event.playerId);
        if (currentPile.length === 0 || alreadyPlayed) {
          this.updateActiveTrickPlayerCount();
        }
        const nextPile = alreadyPlayed ? [] : [...currentPile];
        nextPile.push({
          playerId: event.playerId,
          rank: event.card.rank,
          suit: event.card.suit,
          position
        });
        this.centerCards.set(nextPile);

        // 4. Decrement bot's visual card count
        this.visualCardCounts.update(counts => ({
          ...counts,
          [event.playerId]: Math.max(0, (counts[event.playerId] || 0) - 1)
        }));

        // If trick completed by this bot play, pause before clearing
        if (nextPile.length >= this.getActivePlayersCount()) {
          const winner = this.getTrickWinner(nextPile);
          if (winner) {
            this.showToast(`👑 ${winner.name} will lead the next turn!`, 1200);
          }
          await new Promise(r => setTimeout(r, this.TRICK_COMPLETION_PAUSE_MS));
          if (this.isDestroyed) return;
          this.centerCards.set([]);
          this.updateActiveTrickPlayerCount();
          this.commitPendingEscapes();
          await new Promise(r => setTimeout(r, 200));
        } else {
          await new Promise(r => setTimeout(r, 250));
        }
        this.runNextEvent(finalState);
      }

    } else if (event.eventType === 'VETTU' && event.card) {
      this.currentTurnPlayerId.set(event.playerId);

      const isHumanVettu = event.playerId === 'human';

      if (!isHumanVettu) {
        await new Promise(r => setTimeout(r, 550));
        if (this.isDestroyed) return;

        // Fly the cutting card to the center trick pile (linear slow motion)
        const position = this.getPlayerPosition(event.playerId);
        await this.flightLayer()?.triggerFlight({
          id: `vettu-play-${Date.now()}`,
          rank: event.card.rank,
          suit: event.card.suit,
          from: position,
          durationMs: 800
        });

        const currentPile = this.centerCards();
        const nextPile: PlayedCardItem[] = [...currentPile, {
          playerId: event.playerId,
          rank: event.card.rank,
          suit: event.card.suit,
          position
        }];
        this.centerCards.set(nextPile);

        // Decrement cutter's count
        this.visualCardCounts.update(counts => ({
          ...counts,
          [event.playerId]: Math.max(0, (counts[event.playerId] || 0) - 1)
        }));
      } else {
        // Human Vettu: flight animation, hand decrement, and card placement were ALREADY executed on user click!
        // Ensure pile contains the human card without duplicating
        const currentPile = this.centerCards();
        const alreadyInPile = currentPile.some(c => c.playerId === 'human');
        if (!alreadyInPile) {
          const nextPile: PlayedCardItem[] = [...currentPile, {
            playerId: 'human',
            rank: event.card.rank,
            suit: event.card.suit,
            position: 'bottom'
          }];
          this.centerCards.set(nextPile);
        }
      }

      // Calculate penalized player (highest card of lead round suit)
      const currentPile = this.centerCards();
      const leadSuit = currentPile[0]?.suit;
      let penalizedPlayerId: string | null = null;
      if (leadSuit) {
        let maxRankVal = -1;
        const rankVals: Record<string, number> = {
          '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10,
          'J': 11, 'Q': 12, 'K': 13, 'A': 14,
          'TWO': 2, 'THREE': 3, 'FOUR': 4, 'FIVE': 5, 'SIX': 6, 'SEVEN': 7, 'EIGHT': 8,
          'NINE': 9, 'TEN': 10, 'JACK': 11, 'QUEEN': 12, 'KING': 13, 'ACE': 14
        };
        for (const pc of currentPile) {
          if (pc.suit === leadSuit) {
            const val = rankVals[pc.rank] || 0;
            if (val > maxRankVal) {
              maxRankVal = val;
              penalizedPlayerId = pc.playerId;
            }
          }
        }
      }

      if (penalizedPlayerId) {
        const pileSize = currentPile.length;
        this.visualCardCounts.update(counts => ({
          ...counts,
          [penalizedPlayerId!]: (counts[penalizedPlayerId!] || 0) + pileSize
        }));
        // Remove from escaped if penalized
        this.escapedOrder.update(order => order.filter(id => id !== penalizedPlayerId));
        this.pendingEscapes = this.pendingEscapes.filter(id => id !== penalizedPlayerId);
      }

      // Trigger Vettu flash and message banner
      this.isVettuFlashing.set(true);
      const cutterName = this.getPlayerName(event.playerId);
      const nextLeadId = penalizedPlayerId || finalState.currentTurnPlayerId || event.playerId;
      const nextLeadName = nextLeadId ? this.getPlayerName(nextLeadId) : '';
      const leadText = nextLeadName ? ` ${nextLeadName} will lead the next turn!` : '';
      this.vettuAlertMessage.set(`💥 Vettu! ${cutterName} strikes!${leadText}`);

      await new Promise(r => setTimeout(r, 1600));
      if (this.isDestroyed) return;

      this.centerCards.set([]);
      this.updateActiveTrickPlayerCount();
      this.commitPendingEscapes();
      this.isVettuFlashing.set(false);
      this.vettuAlertMessage.set(null);

      this.runNextEvent(finalState);

    } else if (event.eventType === 'ESCAPE') {
      this.visualCardCounts.update(counts => ({
        ...counts,
        [event.playerId]: 0
      }));

      if (this.centerCards().length > 0) {
        // Trick is still in progress: defer escape confirmation until trick resolves
        if (!this.pendingEscapes.includes(event.playerId) && !this.escapedOrder().includes(event.playerId)) {
          this.pendingEscapes.push(event.playerId);
        }
      } else {
        this.confirmEscape(event.playerId);
      }

      await new Promise(r => setTimeout(r, 400));
      this.runNextEvent(finalState);

    } else {
      this.runNextEvent(finalState);
    }
  }
}
