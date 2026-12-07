import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { CommonModule, Location, isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, RouterLink } from '@angular/router';
import { ButtonComponent } from '../shared/button/button.component';

export interface AboutHighlight {
  title: string;
  description: string;
}

export const ABOUT_HIGHLIGHTS: readonly AboutHighlight[] = [
  {
    title: 'Classic Kazhudha Strategy',
    description:
      'Built on the beloved South Asian shedding card game: follow the active suit, time your Vettu cuts wisely, and empty your hand before your rivals do.',
  },
  {
    title: 'Play Your Way',
    description:
      'Jump straight into a 4-seat table in Guest Mode with zero setup, or sign in with Google to save your match history and progression.',
  },
  {
    title: 'Ranks, XP & Avatars',
    description:
      'Earn XP and virtual Coins every hand and tournament—climbing from Novice to Grandmaster and unlocking collectible Kazhudha avatars.',
  },
  {
    title: 'Pure Entertainment, Zero Gambling',
    description:
      'Kazhudha Club is 100% free to play for fun. Virtual Coins, XP, and ranks are purely for in-game progression and carry no cash value.',
  },
];

@Component({
  selector: 'app-about-kazhudha',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent],
  templateUrl: './about-kazhudha.component.html',
  styleUrls: ['./about-kazhudha.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AboutKazhudhaComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly highlights = ABOUT_HIGHLIGHTS;

  ngOnInit(): void {
    this.titleService?.setTitle('About Kazhudha — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Learn about Kazhudha Club, the digital card game inspired by the traditional Kazhudha (Donkey) shedding game, our fair-play values, ranks, and community.',
    });
    this.metaService?.updateTag({
      name: 'robots',
      content: 'index, follow',
    });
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
