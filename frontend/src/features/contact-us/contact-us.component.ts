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

export interface ContactTopic {
  title: string;
  description: string;
}

export const SUPPORT_EMAIL = 'support@kazhudhaclub.com';

export const CONTACT_TOPICS: readonly ContactTopic[] = [
  {
    title: 'Gameplay & Bug Reports',
    description:
      'Found a card rule issue, visual glitch, or match disconnect? Let us know what happened and which device or browser you used.',
  },
  {
    title: 'Account & Profile Support',
    description:
      'Need help with Google Sign-In, player name rules, avatar unlocks, XP, or virtual coin balances?',
  },
  {
    title: 'Privacy & Data Deletion',
    description:
      'Email us to request access to, correction of, or deletion of your Kazhudha Club profile and associated records.',
  },
  {
    title: 'General & Policy Inquiries',
    description:
      'Questions about our Terms & Conditions, Privacy Policy, fair play guidelines, or partnership inquiries.',
  },
];

@Component({
  selector: 'app-contact-us',
  standalone: true,
  imports: [CommonModule, RouterLink, ButtonComponent],
  templateUrl: './contact-us.component.html',
  styleUrls: ['./contact-us.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ContactUsComponent implements OnInit {
  private readonly router = inject(Router, { optional: true });
  private readonly location = inject(Location, { optional: true });
  private readonly titleService = inject(Title, { optional: true });
  private readonly metaService = inject(Meta, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly supportEmail = SUPPORT_EMAIL;
  readonly topics = CONTACT_TOPICS;

  ngOnInit(): void {
    this.titleService?.setTitle('Contact Us — Kazhudha Club');
    this.metaService?.updateTag({
      name: 'description',
      content:
        'Contact the Kazhudha Club support team for gameplay help, bug reports, account or privacy requests, and general inquiries.',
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
