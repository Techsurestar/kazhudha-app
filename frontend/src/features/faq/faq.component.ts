import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule, Location, isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent } from '../shared/button/button.component';

export type FaqCategory = 'all' | 'gameplay' | 'account' | 'fair-play';

export interface FaqCategoryTab {
  id: FaqCategory;
  label: string;
}

export interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabel: string;
  question: string;
  answer: string;
}

export const FAQ_CATEGORIES: readonly FaqCategoryTab[] = [
  { id: 'all', label: 'All Topics' },
  { id: 'gameplay', label: 'Gameplay & Rules' },
  { id: 'account', label: 'Accounts & Guest Mode' },
  { id: 'fair-play', label: 'Coins & Fair Play' },
];

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'what-is-kazhudha',
    category: 'gameplay',
    categoryLabel: 'Gameplay & Rules',
    question: 'What is Kazhudha and what is the goal of the game?',
    answer:
      'Kazhudha (Donkey) is a 4-player trick-shedding card game played with a standard 52-card deck (13 cards per player, no Jokers). Your goal is to empty your entire hand as early as possible and avoid finishing last with cards remaining.',
  },
  {
    id: 'opening-lead',
    category: 'gameplay',
    categoryLabel: 'Gameplay & Rules',
    question: 'Who plays first at the start of a round?',
    answer:
      'Whoever holds the Ace of Spades (A♠) automatically leads the very first trick of the round. For later tricks, the player who played the highest card of the lead suit (or the player who picked up a Vettu pile) leads next.',
  },
  {
    id: 'what-is-vettu',
    category: 'gameplay',
    categoryLabel: 'Gameplay & Rules',
    question: 'What is a Strike ("Vettu") and who picks up the cards?',
    answer:
      'If you have zero cards matching the lead suit, you can play any card from another suit as a Strike (Vettu). Play stops immediately, and all cards currently on the table are picked up by the player who played the highest card of the original lead suit.',
  },
  {
    id: 'scoring-and-win',
    category: 'gameplay',
    categoryLabel: 'Gameplay & Rules',
    question: 'How does scoring work and how do you win a match?',
    answer:
      'Players earn escape points at the end of each round: 1st out gets +20 points, 2nd out gets +15 points, 3rd out gets +10 points, and the last player left holding cards gets 0 points. Matches continue across rounds until one or more players reach 100 points or more; the highest total score wins.',
  },
  {
    id: 'guest-mode',
    category: 'account',
    categoryLabel: 'Accounts & Guest Mode',
    question: 'Can I play Kazhudha Club without signing in?',
    answer:
      'Yes! Select "Play as Guest" on the home screen to jump straight into a 4-seat table with zero registration required.',
  },
  {
    id: 'google-signin',
    category: 'account',
    categoryLabel: 'Accounts & Guest Mode',
    question: 'What extra benefits do I get when I sign in with Google?',
    answer:
      'Signing in with Google saves your player profile, custom username, unlocked collectible avatars, XP, rank tier, and leaderboard stats securely across devices and sessions.',
  },
  {
    id: 'customize-profile',
    category: 'account',
    categoryLabel: 'Accounts & Guest Mode',
    question: 'How do I update my player name or avatar?',
    answer:
      'Tap your profile card at the top of the home screen (or open Profile from the bottom navigation bar) to edit your player name and browse or equip Kazhudha avatars.',
  },
  {
    id: 'no-gambling',
    category: 'fair-play',
    categoryLabel: 'Coins & Fair Play',
    question: 'Are virtual Coins or Ranks real money or gambling?',
    answer:
      'No. Kazhudha Club is 100% free to play purely for entertainment. Virtual Coins, XP, and Rank titles are strictly for in-game progression and carry zero real-world monetary value.',
  },
  {
    id: 'contact-feedback',
    category: 'fair-play',
    categoryLabel: 'Coins & Fair Play',
    question: 'How do I report a bug or contact support?',
    answer:
      'You can submit gameplay suggestions or bug reports through the Feedback page, or get in touch directly using the Contact Us page linked in our footer and Quick Links.',
  },
];

@Component({
  selector: 'app-faq',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent],
  templateUrl: './faq.component.html',
  styleUrls: ['./faq.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FaqComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly categories = FAQ_CATEGORIES;
  readonly activeCategory = signal<FaqCategory>('all');
  readonly openIds = signal<ReadonlySet<string>>(new Set([FAQ_ITEMS[0].id]));

  readonly filteredFaqs = computed(() => {
    const selected = this.activeCategory();
    if (selected === 'all') {
      return FAQ_ITEMS;
    }
    return FAQ_ITEMS.filter((item) => item.category === selected);
  });

  readonly allVisibleOpen = computed(() => {
    const visible = this.filteredFaqs();
    const open = this.openIds();
    return visible.length > 0 && visible.every((item) => open.has(item.id));
  });

  ngOnInit(): void {
    this.titleService?.setTitle('FAQ — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Frequently asked questions about Kazhudha Club: rules, Vettu strikes, 100-point scoring, Guest Mode, Google Sign-In, virtual Coins, and player support.',
    });
    this.metaService?.updateTag({
      name: 'robots',
      content: 'index, follow',
    });
  }

  selectCategory(category: FaqCategory): void {
    this.activeCategory.set(category);
  }

  isOpen(id: string): boolean {
    return this.openIds().has(id);
  }

  toggleItem(id: string): void {
    const next = new Set(this.openIds());
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    this.openIds.set(next);
  }

  toggleAllVisible(): void {
    const visible = this.filteredFaqs();
    const next = new Set(this.openIds());

    if (this.allVisibleOpen()) {
      for (const item of visible) {
        next.delete(item.id);
      }
    } else {
      for (const item of visible) {
        next.add(item.id);
      }
    }

    this.openIds.set(next);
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
