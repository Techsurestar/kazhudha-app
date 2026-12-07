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
  { path: '', component: HomeComponent },
  { path: 'game', component: CardTableComponent },
  { path: 'card-table', redirectTo: 'game', pathMatch: 'full' },
  { path: 'table', redirectTo: 'game', pathMatch: 'full' },
  { path: 'how-to-play', component: HowToPlayComponent },
  { path: 'leaderboard', component: LeaderboardComponent },
  { path: 'profile', component: ProfileComponent, canActivate: [authProfileGuard] },
  { path: 'edit-avatar', component: EditAvatarComponent, canActivate: [authProfileGuard] },
  { path: 'edit-player-name', component: EditPlayerNameComponent, canActivate: [authProfileGuard] },
  { path: 'guest-profile', component: GuestProfileComponent, canActivate: [guestProfileGuard] },
  { path: 'rank-progress', component: RankProgressComponent },
  { path: 'rank', redirectTo: 'rank-progress', pathMatch: 'full' },
  { path: 'feedback', component: FeedbackComponent },
  { path: 'share-feedback', redirectTo: 'feedback', pathMatch: 'full' },
  { path: 'feedback-received', component: FeedbackSuccessModalComponent },
  { path: 'feedback-success', redirectTo: 'feedback-received', pathMatch: 'full' },
  { path: 'match-abandoned', component: MatchAbandonedComponent },
  { path: 'abandoned', redirectTo: 'match-abandoned', pathMatch: 'full' }
];
