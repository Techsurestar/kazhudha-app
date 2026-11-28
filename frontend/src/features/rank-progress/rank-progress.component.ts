import {
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { RankProgressionService } from './services/rank-progression.service';
import { RankTier, UserRankProgress } from './models/rank-progress.model';
import { AuthService } from '../../core/services/auth.service';
import { resolveAvatarUrl } from '../../core/utils/avatar.util';
import { ButtonComponent } from '../shared/button/button.component';
import { HomeIconComponent } from '../shared/icon/home-icon.component';
import { UserIconComponent } from '../shared/icon/user-icon.component';

@Component({
  selector: 'app-rank-progress',
  standalone: true,
  imports: [
    CommonModule,
    ButtonComponent,
    HomeIconComponent,
    UserIconComponent
  ],
  templateUrl: './rank-progress.component.html',
  styleUrls: ['./rank-progress.component.css']
})
export class RankProgressComponent implements OnInit {
  private readonly rankService = inject(RankProgressionService);
  private readonly authService = inject(AuthService, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly route = inject(ActivatedRoute, { optional: true });

  // Optional Inputs for embedding or overriding
  readonly xp = input<number | undefined>(undefined);
  readonly displayName = input<string | undefined>(undefined);
  readonly avatarUrl = input<string | undefined>(undefined);

  // Event Outputs
  readonly howToEarnClick = output<void>();
  readonly home = output<void>();
  readonly backToProfile = output<void>();

  // Internal component state
  readonly internalXp = signal<number>(150);
  readonly internalDisplayName = signal<string>('Player123');
  readonly internalAvatarUrl = signal<string>('assets/avatar/avatar.jpeg');
  readonly showXpGuideModal = signal<boolean>(false);

  // Resolved dynamic values
  readonly effectiveXp = computed<number>(() => {
    const inputVal = this.xp();
    if (typeof inputVal === 'number') {
      return inputVal;
    }
    return this.internalXp();
  });

  readonly effectiveDisplayName = computed<string>(() => {
    const inputName = this.displayName();
    if (inputName && inputName.trim()) {
      return inputName.trim();
    }
    return this.internalDisplayName();
  });

  readonly effectiveAvatarUrl = computed<string>(() => {
    const inputAvatar = this.avatarUrl();
    if (inputAvatar && inputAvatar.trim()) {
      return resolveAvatarUrl(inputAvatar);
    }
    return resolveAvatarUrl(this.internalAvatarUrl());
  });

  // Progression calculation
  readonly progress = computed<UserRankProgress>(() => {
    return this.rankService.getProgress(this.effectiveXp());
  });

  // Rank ladder tiers
  readonly tiers = computed<RankTier[]>(() => {
    return this.rankService.getTiers();
  });

  async ngOnInit(): Promise<void> {
    // 1. Check for query parameter overrides for easy visual previewing (e.g. ?xp=750&name=Ace)
    if (this.route) {
      const qp = this.route.snapshot.queryParamMap;
      const xpParam = qp.get('xp');
      if (xpParam !== null && !isNaN(Number(xpParam))) {
        this.internalXp.set(Number(xpParam));
      }
      const nameParam = qp.get('name') || qp.get('displayName');
      if (nameParam && nameParam.trim()) {
        this.internalDisplayName.set(nameParam.trim());
      }
      const avatarParam = qp.get('avatar') || qp.get('avatarUrl');
      if (avatarParam && avatarParam.trim()) {
        this.internalAvatarUrl.set(avatarParam.trim());
      }
    }

    if (!this.authService) return;

    try {
      const user = this.authService.currentUser();
      const profile = this.authService.userProfile();

      if (profile?.username && !this.route?.snapshot.queryParamMap.get('name')) {
        this.internalDisplayName.set(profile.username);
      }
      if (profile?.avatar_url && !this.route?.snapshot.queryParamMap.get('avatar')) {
        this.internalAvatarUrl.set(profile.avatar_url);
      }

      if (user && this.authService.client) {
        const { data, error } = await this.authService.client
          .from('profiles')
          .select('xp, username, avatar_url')
          .eq('id', user.id)
          .maybeSingle();

        if (!error && data) {
          if (typeof data.xp === 'number' && !this.route?.snapshot.queryParamMap.get('xp')) {
            this.internalXp.set(data.xp);
          }
          if (data.username && !this.route?.snapshot.queryParamMap.get('name')) {
            this.internalDisplayName.set(data.username);
          }
          if (data.avatar_url && !this.route?.snapshot.queryParamMap.get('avatar')) {
            this.internalAvatarUrl.set(data.avatar_url);
          }
        }
      }
    } catch (err) {
      console.warn('RankProgressComponent: could not load profile from Supabase', err);
    }
  }

  openXpGuide(): void {
    this.showXpGuideModal.set(true);
    this.howToEarnClick.emit();
  }

  closeXpGuide(): void {
    this.showXpGuideModal.set(false);
  }

  handleHome(): void {
    this.home.emit();
    if (this.router) {
      this.router.navigate(['/']);
    }
  }

  handleBackToProfile(): void {
    this.backToProfile.emit();
    if (this.router) {
      this.router.navigate(['/profile']);
    }
  }

  getTierStatus(tier: RankTier): 'completed' | 'current' | 'locked' {
    return this.rankService.getTierStatus(tier, this.effectiveXp());
  }

  isCurrentTier(tier: RankTier): boolean {
    return this.progress().currentRank.id === tier.id;
  }
}
