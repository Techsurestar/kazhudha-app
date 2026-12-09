import {
  Component,
  ChangeDetectionStrategy,
  OnInit,
  PLATFORM_ID,
  inject,
} from '@angular/core';
import { CommonModule, DOCUMENT, Location, isPlatformBrowser } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';

export interface TermsSection {
  id: string;
  number: string;
  title: string;
  paragraphs?: string[];
  bullets?: Array<{ label?: string; text: string }>;
}

export const TERMS_EFFECTIVE_DATE = 'December 7, 2026';

export const TERMS_SECTIONS: readonly TermsSection[] = [
  {
    id: 'eligibility',
    number: '1',
    title: 'Eligibility',
    bullets: [
      {
        text: 'You must be at least 13 years old (or the minimum age of digital consent in your country, if higher) to access or use Kazhudha Club.',
      },
      {
        text: 'If you are under 18 (or the age of majority in your jurisdiction), you confirm that you have your parent or legal guardian’s permission to use the Service.',
      },
    ],
  },
  {
    id: 'service-description',
    number: '2',
    title: 'Description of the Service',
    bullets: [
      {
        text: 'Kazhudha Club is a casual digital card game inspired by the traditional Kazhudha (Donkey) card game, provided solely for entertainment purposes.',
      },
      {
        text: 'You may play in Guest Mode without creating an account, or sign in with Google OAuth to save match history, XP, ranks, virtual coins, unlocked avatars, and leaderboard standings.',
      },
      {
        text: 'Matches may include automated computer opponents ("Bots") alongside your seat.',
      },
    ],
  },
  {
    id: 'no-gambling',
    number: '3',
    title: 'No Real-Money Gambling',
    bullets: [
      {
        label: 'Entertainment Only',
        text: 'Kazhudha Club is not a gambling platform and does not offer real-money wagering or betting.',
      },
      {
        label: 'No Cash Payouts',
        text: 'The Service does not provide cash payouts, prizes with monetary value, or any opportunity to win real money or tangible goods from game outcomes.',
      },
      {
        text: 'All in-game scores, rankings, XP, and virtual coins exist strictly for entertainment and in-app progression.',
      },
    ],
  },
  {
    id: 'accounts-and-names',
    number: '4',
    title: 'Accounts, Player Names & Security',
    bullets: [
      {
        label: 'Google Sign-In',
        text: 'When you sign in with Google, we create a player profile linked to your authenticated user ID. Your Google display name and photo are not shown publicly; you are assigned a default in-game name and avatar that you can customize.',
      },
      {
        label: 'Player Names',
        text: 'Player names must be 3–20 characters long, unique, and contain only letters, numbers, and underscores (_). You agree not to choose a name that is offensive, hateful, sexually explicit, misleading, or impersonates another person.',
      },
      {
        label: 'Account Responsibility',
        text: 'You are responsible for keeping your Google account secure when accessing Kazhudha Club.',
      },
      {
        label: 'Moderation',
        text: 'We reserve the right to rename, suspend, or terminate any profile or access if we reasonably believe you violated these Terms, exploited bugs, or engaged in abusive conduct.',
      },
    ],
  },
  {
    id: 'virtual-items',
    number: '5',
    title: 'Virtual Coins, XP, Ranks & Store Items',
    bullets: [
      {
        label: 'No Monetary Value',
        text: 'Virtual Coins, XP, Rank tiers (Novice, Rookie, Amateur, Pro, Expert, Grandmaster), and unlockable avatars or store items have no cash or real-world monetary value.',
      },
      {
        label: 'Non-Transferable',
        text: 'Virtual Coins and unlocked items cannot be exchanged for real currency, refunded, sold, or transferred between accounts.',
      },
      {
        label: 'Rebalancing',
        text: 'We may modify, update, or discontinue virtual rewards, XP rules, store prices, or catalog items at any time, including correcting balances affected by technical errors or abuse.',
      },
    ],
  },
  {
    id: 'acceptable-use',
    number: '6',
    title: 'Acceptable Use & Fair Play',
    paragraphs: ['While using Kazhudha Club, you agree that you will not:'],
    bullets: [
      {
        text: 'Exploit bugs, glitches, or unintended mechanics to obtain unfair XP, Coins, wins, or leaderboard rankings.',
      },
      {
        text: 'Use scripts, bots, modified clients, or automated tools to manipulate gameplay, API requests, or match results.',
      },
      {
        text: 'Attempt to bypass authentication, database security policies, rate limits, or access another player’s account data.',
      },
      {
        text: 'Submit spam, unlawful material, or abusive content through player names or the in-app feedback form.',
      },
    ],
  },
  {
    id: 'feedback',
    number: '7',
    title: 'User Feedback & Submissions',
    bullets: [
      {
        text: 'If you submit ratings, bug reports, or suggestions through our feedback feature, you grant us a non-exclusive, worldwide, royalty-free right to review and use that feedback to improve Kazhudha Club without compensation.',
      },
      {
        text: 'If you opt in to follow-up contact, we may use the email you provide solely to respond regarding your submission.',
      },
    ],
  },
  {
    id: 'intellectual-property',
    number: '8',
    title: 'Intellectual Property',
    bullets: [
      {
        text: 'All software, game rules engine code, UI layouts, badges, card artwork, avatar illustrations, and written content in Kazhudha Club (excluding third-party libraries and Google trademarks) belong to or are licensed by the Kazhudha Club operators.',
      },
      {
        text: 'We grant you a limited, non-exclusive, non-transferable, revocable license to use Kazhudha Club for personal, non-commercial entertainment.',
      },
    ],
  },
  {
    id: 'third-party-services',
    number: '9',
    title: 'Third-Party Services & Advertising',
    bullets: [
      {
        text: 'Kazhudha Club integrates third-party services including Google (authentication and advertising) and Supabase / cloud hosting providers (database, authentication, and backend APIs).',
      },
      {
        text: 'Your use of third-party services is also governed by their respective terms and privacy policies. We are not responsible for outages or changes in third-party platforms.',
      },
    ],
  },
  {
    id: 'availability',
    number: '10',
    title: 'Service Availability & Modifications',
    bullets: [
      {
        text: 'Kazhudha Club is provided on an "AS IS" and "AS AVAILABLE" basis without guarantees of uninterrupted uptime or permanent retention of Guest Mode state.',
      },
      {
        text: 'We may update, suspend, or discontinue features or the Service at any time.',
      },
    ],
  },
  {
    id: 'liability',
    number: '11',
    title: 'Disclaimer & Limitation of Liability',
    bullets: [
      {
        text: 'To the fullest extent permitted by law, we disclaim all express or implied warranties, including merchantability, fitness for a particular purpose, and non-infringement.',
      },
      {
        text: 'To the fullest extent permitted by law, the operators of Kazhudha Club shall not be liable for any indirect, incidental, special, consequential, or punitive damages, or loss of data or virtual items arising from your use of the Service.',
      },
    ],
  },
  {
    id: 'changes-and-law',
    number: '12',
    title: 'Updates to Terms & Governing Law',
    bullets: [
      {
        label: 'Updates',
        text: 'We may revise these Terms periodically by updating the Effective / Last Updated date at the top of this page. Continued use of Kazhudha Club after updates constitutes acceptance of the revised Terms.',
      },
      {
        label: 'Governing Law',
        text: 'These Terms are governed by applicable local laws without regard to conflict-of-law principles.',
      },
    ],
  },
  {
    id: 'contact',
    number: '13',
    title: 'Contact Us',
    paragraphs: [
      'If you have questions or concerns about these Terms and Conditions, please reach out via the in-app Share Feedback page or email support@kazhudhaclub.com.',
    ],
  },
];

@Component({
  selector: 'app-terms-and-conditions',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './terms-and-conditions.component.html',
  styleUrls: ['./terms-and-conditions.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TermsAndConditionsComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly effectiveDate = TERMS_EFFECTIVE_DATE;
  readonly sections = TERMS_SECTIONS;

  ngOnInit(): void {
    this.titleService?.setTitle('Terms & Conditions — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Read the official Terms and Conditions for Kazhudha Club, covering eligibility, fair play, virtual coins and XP, accounts, and no real-money gambling disclosures.',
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
    const target = this.document.getElementById(sectionId);
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
