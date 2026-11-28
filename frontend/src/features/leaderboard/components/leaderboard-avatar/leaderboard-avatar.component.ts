import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-leaderboard-avatar',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './leaderboard-avatar.component.html',
  styleUrls: ['./leaderboard-avatar.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LeaderboardAvatarComponent {
  avatarUrl = input<string>('/avatar/avatar.jpeg');
  rank = input<number | undefined>(undefined);
  size = input<number>(44);
  crownUrl = input<string | undefined>(undefined);
  showRankBadge = input<boolean>(false);

  readonly resolvedBorderClass = computed(() => {
    const r = this.rank();
    if (r === 1 || r === 2 || r === 3) {
      return 'border-2 border-[#384c35] shadow-md';
    }
    return 'border border-amber-400/40';
  });

  readonly resolvedBadgeBg = computed(() => {
    return 'bg-[#283827] text-white border border-white/15';
  });
}
