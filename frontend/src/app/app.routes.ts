import { Routes, Router } from '@angular/router';
import { inject } from '@angular/core';
import { HomeComponent } from '../features/home/home.component';
import { HowToPlayComponent } from '../features/how-to-play/how-to-play.component';
import { CardTableComponent } from '../features/card-table/card-table.component';
import { GuestProfileComponent } from '../features/home/components/guest-profile/guest-profile.component';
import { ProfileComponent } from '../features/profile/profile.component';
import { EditAvatarComponent } from '../features/edit-avatar/edit-avatar.component';
import { EditPlayerNameComponent } from '../features/edit-player-name/edit-player-name.component';
import { LeaderboardComponent } from '../features/leaderboard/leaderboard.component';
import { MatchAbandonedComponent } from '../features/card-table/components/match-abandoned/match-abandoned.component';
import { RankProgressComponent } from '../features/rank-progress/rank-progress.component';
import { FeedbackComponent } from '../features/feedback/feedback.component';
import { FeedbackSuccessModalComponent } from '../features/feedback/feedback-success-modal/feedback-success-modal.component';
import { TermsAndConditionsComponent } from '../features/terms-and-conditions/terms-and-conditions.component';
import { PrivacyPolicyComponent } from '../features/privacy-policy/privacy-policy.component';
import { ContactUsComponent } from '../features/contact-us/contact-us.component';
import { AboutKazhudhaComponent } from '../features/about-kazhudha/about-kazhudha.component';
import { GameGuidelineComponent } from '../features/game-guideline/game-guideline.component';
import { FaqComponent } from '../features/faq/faq.component';
import { AuthService } from '../core/services/auth.service';

/**
 * Route guard for /profile:
 * Unauthenticated or signed-out users are automatically redirected to /guest-profile.
 */
export const authProfileGuard = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.waitForAuthReady();
  if (!auth.isAuthenticated()) {
    return router.parseUrl('/guest-profile');
  }
  return true;
};

/**
 * Route guard for /guest-profile:
 * Authenticated users are automatically redirected to /profile.
 */
export const guestProfileGuard = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.waitForAuthReady();
  if (auth.isAuthenticated()) {
    return router.parseUrl('/profile');
  }
  return true;
};

export const routes: Routes = [
  { path: '', component: HomeComponent, title: 'Kazhudha Club — Classic Card Game' },
  { path: 'game', component: CardTableComponent, title: 'Play — Kazhudha Club' },
  { path: 'card-table', redirectTo: 'game', pathMatch: 'full' },
  { path: 'table', redirectTo: 'game', pathMatch: 'full' },
  { path: 'how-to-play', component: HowToPlayComponent, title: 'How to Play — Kazhudha Club' },
  { path: 'leaderboard', component: LeaderboardComponent, title: 'Leaderboard — Kazhudha Club' },
  { path: 'profile', component: ProfileComponent, canActivate: [authProfileGuard], title: 'Profile — Kazhudha Club' },
  { path: 'edit-avatar', component: EditAvatarComponent, canActivate: [authProfileGuard], title: 'Edit Avatar — Kazhudha Club' },
  { path: 'edit-player-name', component: EditPlayerNameComponent, canActivate: [authProfileGuard], title: 'Edit Name — Kazhudha Club' },
  { path: 'guest-profile', component: GuestProfileComponent, canActivate: [guestProfileGuard], title: 'Guest Profile — Kazhudha Club' },
  { path: 'rank-progress', component: RankProgressComponent, title: 'Rank Progress — Kazhudha Club' },
  { path: 'rank', redirectTo: 'rank-progress', pathMatch: 'full' },
  { path: 'feedback', component: FeedbackComponent, title: 'Feedback — Kazhudha Club' },
  { path: 'share-feedback', redirectTo: 'feedback', pathMatch: 'full' },
  { path: 'feedback-received', component: FeedbackSuccessModalComponent, title: 'Feedback Received — Kazhudha Club' },
  { path: 'feedback-success', redirectTo: 'feedback-received', pathMatch: 'full' },
  { path: 'match-abandoned', component: MatchAbandonedComponent, title: 'Match Abandoned — Kazhudha Club' },
  { path: 'abandoned', redirectTo: 'match-abandoned', pathMatch: 'full' },
  {
    path: 'terms',
    component: TermsAndConditionsComponent,
    title: 'Terms & Conditions — Kazhudha Club',
  },
  { path: 'terms-and-conditions', redirectTo: 'terms', pathMatch: 'full' },
  { path: 'tos', redirectTo: 'terms', pathMatch: 'full' },
  {
    path: 'privacy',
    component: PrivacyPolicyComponent,
    title: 'Privacy Policy — Kazhudha Club',
  },
  { path: 'privacy-policy', redirectTo: 'privacy', pathMatch: 'full' },
  {
    path: 'contact',
    component: ContactUsComponent,
    title: 'Contact Us — Kazhudha Club',
  },
  { path: 'contact-us', redirectTo: 'contact', pathMatch: 'full' },
  {
    path: 'about',
    component: AboutKazhudhaComponent,
    title: 'About Kazhudha — Kazhudha Club',
  },
  { path: 'about-kazhudha', redirectTo: 'about', pathMatch: 'full' },
  { path: 'about-us', redirectTo: 'about', pathMatch: 'full' },
  {
    path: 'guideline',
    component: GameGuidelineComponent,
    title: 'Game Guideline — Kazhudha Club',
  },
  { path: 'game-guideline', redirectTo: 'guideline', pathMatch: 'full' },
  { path: 'rules', redirectTo: 'guideline', pathMatch: 'full' },
  {
    path: 'faq',
    component: FaqComponent,
    title: 'FAQ — Kazhudha Club',
  },
  { path: 'faqs', redirectTo: 'faq', pathMatch: 'full' },
  { path: 'frequently-asked-questions', redirectTo: 'faq', pathMatch: 'full' }
];
