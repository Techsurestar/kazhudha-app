import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { CommonModule, DOCUMENT, Location, isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent } from '../shared/button/button.component';
import { CardComponent } from '../shared/card/card.component';

export interface GuidelineSectionNav {
  id: string;
  label: string;
}

export interface CardRankGuideline {
  rank: string;
  suit: 'SPADES' | 'HEARTS' | 'CLUBS' | 'DIAMONDS';
  power: number;
  note?: string;
}

export interface ScoringTier {
  placement: string;
  badge: string;
  points: string;
  description: string;
}

export const GUIDELINE_SECTIONS: readonly GuidelineSectionNav[] = [
  { id: 'setup', label: '1. Deal & Goal' },
  { id: 'card-power', label: '2. Card Power' },
  { id: 'follow-suit', label: '3. Follow Suit' },
  { id: 'vettu', label: '4. Strike (Vettu)' },
  { id: 'scoring', label: '5. Scoring' },
];

export const CARD_RANK_GUIDELINES: readonly CardRankGuideline[] = [
  { rank: 'A', suit: 'SPADES', power: 14, note: 'Highest' },
  { rank: 'K', suit: 'HEARTS', power: 13 },
  { rank: 'Q', suit: 'CLUBS', power: 12 },
  { rank: 'J', suit: 'DIAMONDS', power: 11 },
  { rank: '10', suit: 'SPADES', power: 10 },
  { rank: '9', suit: 'HEARTS', power: 9 },
  { rank: '8', suit: 'CLUBS', power: 8 },
  { rank: '7', suit: 'DIAMONDS', power: 7 },
  { rank: '6', suit: 'SPADES', power: 6 },
  { rank: '5', suit: 'HEARTS', power: 5 },
  { rank: '4', suit: 'CLUBS', power: 4 },
  { rank: '3', suit: 'DIAMONDS', power: 3 },
  { rank: '2', suit: 'SPADES', power: 2, note: 'Lowest' },
];

export const SCORING_TIERS: readonly ScoringTier[] = [
  {
    placement: '1st Player Out',
    badge: '1st',
    points: '+20 pts',
    description: 'First player to empty all cards from their hand.',
  },
  {
    placement: '2nd Player Out',
    badge: '2nd',
    points: '+15 pts',
    description: 'Second player to successfully escape the round.',
  },
  {
    placement: '3rd Player Out',
    badge: '3rd',
    points: '+10 pts',
    description: 'Third player to clear their remaining cards.',
  },
  {
    placement: 'Last Player (Kazhudha)',
    badge: 'Last',
    points: '0 pts',
    description: 'Left holding cards at the end of the round.',
  },
];

@Component({
  selector: 'app-game-guideline',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent, CardComponent],
  templateUrl: './game-guideline.component.html',
  styleUrls: ['./game-guideline.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GameGuidelineComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly sections = GUIDELINE_SECTIONS;
  readonly cardRanks = CARD_RANK_GUIDELINES;
  readonly scoringTiers = SCORING_TIERS;

  ngOnInit(): void {
    this.titleService?.setTitle('Game Guideline — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Official Kazhudha Club game guideline covering the 52-card deal, Ace of Spades lead, card power rankings, following suit, Vettu strikes, and 100-point tournament scoring.',
    });
    this.metaService?.updateTag({
      name: 'robots',
      content: 'index, follow',
    });
  }

  scrollToSection(sectionId: string): void {
    if (!isPlatformBrowser(this.platformId) || !this.document) {
      return;
    }

    const element = this.document.getElementById(sectionId);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  goBack(): void {
    if (
      isPlatformBrowser(this.platformId) &&
      typeof window !== 'undefined' &&
      window.history.length > 1 &&
      this.location
    ) {
      this.location.back();
      return;
    }

    if (this.router) {
      void this.router.navigate(['/']);
    }
  }
}
