import { Component, ChangeDetectionStrategy, input, output, computed, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import type { HandResult, MatchRewardsSummaryDTO } from '../../../../core/services/game-state.service';
import { AuthService } from '../../../../core/services/auth.service';
import { GameplayIconComponent } from '../../../shared/icon/gameplay-icon.component';
import { ButtonComponent } from '../../../shared/button/button.component';
import { HomeIconComponent } from '../../../shared/icon/home-icon.component';

export interface GameResultPlayer {
  id: string;
  name: string;
}

@Component({
  selector: 'app-game-result',
  standalone: true,
  imports: [CommonModule, GameplayIconComponent, ButtonComponent, HomeIconComponent],
  templateUrl: './game-result.component.html',
  styleUrls: ['./game-result.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GameResultComponent {
  private readonly authService = inject(AuthService, { optional: true });
  private readonly router = inject(Router, { optional: true });

  /** List of participating players */
  readonly players = input<GameResultPlayer[]>([]);

  /** History of completed hand results */
  readonly hands = input<HandResult[]>([]);

  /** Whether the full tournament has completed */
  readonly tournamentOver = input<boolean>(false);

  /** Kazhudha player ID for the round if applicable */
  readonly kazhudhaPlayerId = input<string | null>(null);

  /** Whether the current player is playing as a guest (if omitted, falls back to AuthService) */
  readonly isGuest = input<boolean | undefined>(undefined);

  /** Backend-computed rewards summary for display only */
  readonly rewards = input<MatchRewardsSummaryDTO | null>(null);

  /** Emitted when the restart/deal button is triggered */
  readonly restart = output<void>();

  /** Emitted for compatibility with GameOverModalComponent onRestart */
  readonly onRestart = output<void>();

  /** Emitted when the home button is clicked upon tournament completion */
  readonly home = output<void>();

  /** Effective guest status (hides rewards accumulated card when true) */
  readonly isGuestPlayer = computed<boolean>(() => {
    const explicit = this.isGuest();
    if (explicit !== undefined) {
      return explicit;
    }
    if (this.authService) {
      return !this.authService.isAuthenticated();
    }
    return false;
  });

  /** Effective list of players (falls back to standard 4-seat setup) */
  readonly playerList = computed<GameResultPlayer[]>(() => {
    const custom = this.players();
    if (custom && custom.length > 0) {
      return custom;
    }
    return [
      { id: 'human', name: 'You' },
      { id: 'bot1', name: 'Bot 1' },
      { id: 'bot2', name: 'Bot 2' },
      { id: 'bot3', name: 'Bot 3' }
    ];
  });

  getPlayerTotalScore(playerId: string): number {
    return this.hands().reduce((sum, hand) => sum + (hand.scores?.[playerId] || 0), 0);
  }

  getPlayerHandScore(hand: HandResult, playerId: string): number {
    return hand.scores?.[playerId] !== undefined ? hand.scores[playerId] : 0;
  }

  getPlayerName(id: string | null | undefined): string {
    if (!id) return '';
    const p = this.playerList().find(player => player.id === id);
    if (!p) return id === 'human' ? 'You' : id;
    return p.id === 'human' ? 'You' : p.name;
  }

  getCurrentHandWinnerName(): string {
    const list = this.hands();
    if (!list || list.length === 0) return '';
    const currentHand = list[list.length - 1];
    return this.getPlayerName(currentHand.winnerId);
  }

  getCurrentHandNumber(): number {
    const list = this.hands();
    return list && list.length > 0 ? list.length : 1;
  }

  getTournamentWinnerId(): string {
    const list = this.hands();
    if (!list || list.length === 0) return '';
    let highestScore = -1;
    let winnerId = '';
    this.playerList().forEach(p => {
      const total = this.getPlayerTotalScore(p.id);
      if (total > highestScore) {
        highestScore = total;
        winnerId = p.id;
      }
    });
    return winnerId;
  }

  getTournamentWinnerName(): string {
    const winnerId = this.getTournamentWinnerId();
    return winnerId ? this.getPlayerName(winnerId) : '';
  }

  /** Whether the human player is the winner of the current hand or tournament */
  readonly isHumanWinner = computed<boolean>(() => {
    if (this.tournamentOver()) {
      return this.getTournamentWinnerId() === 'human';
    }
    const currentHand = this.latestHand();
    return currentHand?.winnerId === 'human';
  });

  /** Latest completed hand */
  readonly latestHand = computed<HandResult | null>(() => {
    const list = this.hands();
    return list && list.length > 0 ? list[list.length - 1] : null;
  });

  /** Human player's total game points across completed hands */
  readonly totalGamePoints = computed<number>(() => this.getPlayerTotalScore('human'));

  /** Total XP earned as provided by the backend */
  readonly xpEarned = computed<number>(() => this.rewards()?.totalXp ?? 0);

  /** Total coins earned as provided by the backend */
  readonly coinsEarned = computed<number>(() => this.rewards()?.totalCoins ?? 0);

  handleRestart(): void {
    this.restart.emit();
    this.onRestart.emit();
  }

  handleHome(): void {
    this.home.emit();
    if (this.router) {
      this.router.navigate(['/']);
    }
  }
}
