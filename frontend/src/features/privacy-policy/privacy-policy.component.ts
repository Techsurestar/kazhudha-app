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

export interface PrivacyBullet {
  label?: string;
  text: string;
}

export interface PrivacySection {
  id: string;
  number: string;
  title: string;
  paragraphs?: string[];
  bullets?: PrivacyBullet[];
  links?: Array<{ label: string; url: string }>;
}

export const PRIVACY_EFFECTIVE_DATE = 'December 7, 2026';

export const PRIVACY_SECTIONS: readonly PrivacySection[] = [
  {
    id: 'information-collected',
    number: '1',
    title: 'Information We Collect',
    paragraphs: [
      'When you visit or play Kazhudha Club—whether in Guest Mode or as a signed-in player—we collect only the information needed to operate gameplay, accounts, and diagnostics:',
    ],
    bullets: [
      {
        label: 'Google Sign-In Data',
        text: 'If you sign in with Google OAuth, we receive your authentication identifier (user ID) and email address via Supabase Auth. We do not display your Google display name or Google photo as your public player identity.',
      },
      {
        label: 'Game Profile Data',
        text: 'We store your chosen player name (username), selected avatar, XP, rank level, virtual coin balance, match counts, and unlocked store items.',
      },
      {
        label: 'Match & Leaderboard Records',
        text: 'Match outcomes, hand scores, and leaderboard standings linked to your account.',
      },
      {
        label: 'Feedback & Diagnostics',
        text: 'If you submit feedback, we store your rating, category, optional message, optional contact email, and basic device/environment metadata (browser user agent, screen size, platform, timestamp, and IP address on backend API requests).',
      },
      {
        label: 'Local Browser Storage',
        text: 'We use localStorage (including kazhudha_profile_cache and authentication session tokens) to restore your login state and profile quickly across refreshes.',
      },
    ],
  },
  {
    id: 'how-we-use-data',
    number: '2',
    title: 'How We Use Your Information',
    paragraphs: ['We use collected information to:'],
    bullets: [
      {
        text: 'Operate Kazhudha Club card gameplay, match persistence, and leaderboards.',
      },
      {
        text: 'Authenticate signed-in players and protect accounts against cheating or unauthorized access.',
      },
      {
        text: 'Track XP, rank progression, virtual coins, and unlocked avatars or store items.',
      },
      {
        text: 'Review bug reports, suggestions, and support inquiries submitted via feedback or email.',
      },
      {
        text: 'Serve advertisements where enabled to keep Kazhudha Club free to play, and comply with legal obligations.',
      },
    ],
  },
  {
    id: 'cookies-and-adsense',
    number: '3',
    title: 'Cookies, Local Storage & Google AdSense',
    bullets: [
      {
        label: 'Essential Storage',
        text: 'Kazhudha Club uses browser localStorage and session tokens necessary to maintain your authenticated session and cache profile data.',
      },
      {
        label: 'Google AdSense Advertising',
        text: 'Third-party vendors, including Google, use cookies or similar identifiers to serve ads based on your prior visits to this website or other websites on the internet.',
      },
      {
        label: 'Advertising Cookies',
        text: 'Google’s use of advertising cookies enables it and its partners to serve personalized or non-personalized ads to you based on your visit to Kazhudha Club and other sites across the web.',
      },
      {
        label: 'Opting Out',
        text: 'You may opt out of personalized advertising at any time via Google Ads Settings or industry opt-out portals.',
      },
    ],
    links: [
      { label: 'Google Ads Settings', url: 'https://www.google.com/settings/ads' },
      { label: 'AboutAds Choices', url: 'https://www.aboutads.info/choices/' },
    ],
  },
  {
    id: 'third-party-sharing',
    number: '4',
    title: 'Third-Party Services & Data Sharing',
    paragraphs: [
      'We do not sell your personal information. Data is shared only with service providers required to run Kazhudha Club and for public leaderboard features:',
    ],
    bullets: [
      {
        label: 'Supabase',
        text: 'Provides user authentication, PostgreSQL database storage, and Row Level Security enforcement.',
      },
      {
        label: 'Google (OAuth & AdSense)',
        text: 'Provides optional Google Sign-In authentication and third-party advertising.',
      },
      {
        label: 'Hosting Providers',
        text: 'Host our frontend static assets and backend game APIs.',
      },
      {
        label: 'Public Leaderboards',
        text: 'Signed-in players’ chosen in-game usernames, avatars, XP/ranks, and match scores may appear on public leaderboards. Your email address and Google account details are never shown publicly.',
      },
      {
        label: 'Legal Compliance',
        text: 'We may disclose information if required by law or to protect the safety and integrity of the Service.',
      },
    ],
  },
  {
    id: 'guest-mode',
    number: '5',
    title: 'Guest Mode',
    bullets: [
      {
        text: 'You can play Kazhudha Club in Guest Mode without signing in or providing an email address.',
      },
      {
        text: 'Guest Mode does not create a persistent user profile, and local session progress may be lost if you clear browser data or end your session.',
      },
    ],
  },
  {
    id: 'data-retention',
    number: '6',
    title: 'Data Retention',
    bullets: [
      {
        text: 'We retain your account profile, match history, and virtual progression for as long as your account remains active or as needed to operate the Service.',
      },
      {
        text: 'Feedback submissions are retained as needed for product improvement, bug tracking, and support follow-up.',
      },
      {
        text: 'You may request deletion of your account and profile data at any time using the contact details below.',
      },
    ],
  },
  {
    id: 'childrens-privacy',
    number: '7',
    title: 'Children’s Privacy',
    bullets: [
      {
        text: 'Kazhudha Club is not directed to children under 13 years old (or the higher minimum digital-consent age in your jurisdiction).',
      },
      {
        text: 'We do not knowingly collect personal information from children below the applicable minimum age. If you believe a child has provided personal data, please contact us so we can remove it.',
      },
    ],
  },
  {
    id: 'security',
    number: '8',
    title: 'Security',
    bullets: [
      {
        text: 'We use HTTPS transport encryption, verified JWT authentication, and database Row Level Security (RLS) policies to safeguard your account and game records.',
      },
      {
        text: 'No method of internet transmission or electronic storage is 100% secure, and we cannot guarantee absolute security.',
      },
    ],
  },
  {
    id: 'your-rights',
    number: '9',
    title: 'Your Rights & Choices',
    bullets: [
      {
        label: 'Access & Update',
        text: 'Update your in-game player name and avatar directly in your Profile settings.',
      },
      {
        label: 'Sign Out & Browser Cleanup',
        text: 'Sign out from your Profile page or clear browser cookies and localStorage at any time.',
      },
      {
        label: 'Deletion Requests',
        text: 'Depending on your jurisdiction (including GDPR, UK GDPR, or CCPA/CPRA), you may request access to, correction of, or deletion of your personal data by contacting us.',
      },
      {
        label: 'Ad Personalization',
        text: 'Manage personalized ad preferences through Google Ads Settings.',
      },
    ],
  },
  {
    id: 'policy-updates',
    number: '10',
    title: 'Changes to This Privacy Policy',
    bullets: [
      {
        text: 'We may update this Privacy Policy periodically by revising the Effective / Last Updated date at the top of this page.',
      },
      {
        text: 'Continued use of Kazhudha Club after updates are posted indicates your acknowledgment of the updated Privacy Policy.',
      },
    ],
  },
  {
    id: 'contact',
    number: '11',
    title: 'Contact Us',
    paragraphs: [
      'If you have questions about this Privacy Policy or want to request account or data deletion, please reach out via the in-app Share Feedback page or email support@kazhudhaclub.com.',
    ],
  },
];

@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './privacy-policy.component.html',
  styleUrls: ['./privacy-policy.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PrivacyPolicyComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly document = inject(DOCUMENT, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly effectiveDate = PRIVACY_EFFECTIVE_DATE;
  readonly sections = PRIVACY_SECTIONS;

  ngOnInit(): void {
    this.titleService?.setTitle('Privacy Policy — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Read the Privacy Policy for Kazhudha Club, detailing Google Sign-In, gameplay and profile data, cookies, Google AdSense advertising, and your privacy rights.',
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
