import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, from } from 'rxjs';
import { catchError, shareReplay } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { calculateRankProgress } from '../../rank-progress/services/rank-progression.service';
import type {
  LeaderboardPeriod,
  LeaderboardPlayer,
  LeaderboardPageResult,
  DonkeyAccessory,
} from '../models/leaderboard.model';

/**
 * 10 seeded player profiles matching supabase/migration/009_seed_dummy_profiles.sql
 */
export const SEEDED_DUMMY_PROFILES = [
  { id: '11111111-1111-4000-8000-000000000001', username: 'RoyalDonkey47', avatar_url: '/avatar/avatar.webp', xp: 5200, points: 1240 },
  { id: '11111111-1111-4000-8000-000000000002', username: 'LuckyAce98', avatar_url: '/avatar/avatar.webp', xp: 3600, points: 1080 },
  { id: '11111111-1111-4000-8000-000000000003', username: 'CardMaster21', avatar_url: '/avatar/avatar.webp', xp: 2200, points: 940 },
  { id: '11111111-1111-4000-8000-000000000004', username: 'CleverKazhudha19', avatar_url: '/avatar/avatar.webp', xp: 1800, points: 810 },
  { id: '11111111-1111-4000-8000-000000000005', username: 'JollyJack56', avatar_url: '/avatar/avatar.webp', xp: 1400, points: 770 },
  { id: '11111111-1111-4000-8000-000000000006', username: 'MightyDealer88', avatar_url: '/avatar/avatar.webp', xp: 1200, points: 730 },
  { id: '11111111-1111-4000-8000-000000000007', username: 'GoldenCard73', avatar_url: '/avatar/avatar.webp', xp: 950, points: 690 },
  { id: '11111111-1111-4000-8000-000000000008', username: 'SneakyDonkey33', avatar_url: '/avatar/avatar.webp', xp: 850, points: 650 },
  { id: '11111111-1111-4000-8000-000000000009', username: 'AceBlaster55', avatar_url: '/avatar/avatar.webp', xp: 750, points: 610 },
  { id: '11111111-1111-4000-8000-000000000010', username: 'TurboDonkey11', avatar_url: '/avatar/avatar.webp', xp: 650, points: 580 },
];

@Injectable({
  providedIn: 'root',
})
export class LeaderboardService {
  private readonly http = inject(HttpClient);
  private readonly authService = inject(AuthService);
  private readonly platformId = inject(PLATFORM_ID);

  private readonly baseUrl = environment.apiUrl
    ? environment.apiUrl.replace(/\/game\/?$/, '')
    : 'http://localhost:8080/api';

  /**
   * Helper to attach verified user Bearer token to requests
   */
  private getAuthHeaders(): Record<string, string> {
    const token = this.authService.session()?.access_token;
    if (token) {
      return { Authorization: `Bearer ${token}` };
    }
    return {};
  }

  /**
   * Helper to resolve the active SupabaseClient instance
   */
  public getSupabaseClient() {
    return this.authService.client;
  }

  /**
   * Fetches the leaderboard directly from the Supabase server tables for authenticated users,
   * or routes through the backend Express API (service role key) for guest players to bypass RLS.
   */
  public fetchLeaderboard(
    period: LeaderboardPeriod = 'all-time',
    page: number = 1,
    pageSize: number = 10
  ): Observable<LeaderboardPageResult> {
    const isAuth = this.authService.isAuthenticated();
    const client = this.getSupabaseClient();
    const url = `${this.baseUrl}/leaderboard?period=${period}&page=${page}&pageSize=${pageSize}`;

    // 1. Authenticated users: direct Supabase query has authenticated RLS permissions
    if (isAuth && client) {
      return from(this.fetchFromSupabaseDirect(period, page, pageSize)).pipe(
        catchError((dbErr) => {
          console.warn(
            'Direct Supabase query failed, attempting backend Express API:',
            dbErr
          );
          return this.http.get<LeaderboardPageResult>(url, {
            headers: this.getAuthHeaders(),
          }).pipe(
            catchError(() => of(this.getLeaderboardData(period, page, pageSize)))
          );
        }),
        shareReplay(1)
      );
    }

    // 2. Guest / unauthenticated users (or when client unavailable):
    // Call backend Express API which uses the service role key to query public.profiles securely without RLS limitations
    return this.http
      .get<LeaderboardPageResult>(url, { headers: this.getAuthHeaders() })
      .pipe(
        catchError((err) => {
          console.warn(
            'Backend leaderboard API error, attempting direct Supabase query or fallback:',
            err
          );
          if (client) {
            return from(this.fetchFromSupabaseDirect(period, page, pageSize)).pipe(
              catchError((dbErr) => {
                console.warn(
                  'Direct Supabase query failed, returning fallback dataset:',
                  dbErr
                );
                return of(this.getLeaderboardData(period, page, pageSize));
              })
            );
          }
          return of(this.getLeaderboardData(period, page, pageSize));
        }),
        shareReplay(1)
      );
  }

  /**
   * Direct query to public.profiles and public.match_participants via Supabase client
   */
  public async fetchFromSupabaseDirect(
    period: LeaderboardPeriod,
    page: number,
    pageSize: number
  ): Promise<LeaderboardPageResult> {
    const client = this.getSupabaseClient();
    if (!client) {
      return this.getLeaderboardData(period, page, pageSize);
    }

    try {
      let participantsQuery = client
        .from('match_participants')
        .select('user_id, display_name, player_type, xp_earned, final_score, is_winner, created_at')
        .neq('player_type', 'BOT');

      if (period !== 'all-time') {
        const now = new Date();
        let startDate: Date;
        if (period === 'this-week') {
          const day = now.getUTCDay();
          const diff = (day === 0 ? -6 : 1) - day;
          startDate = new Date(
            Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff)
          );
        } else {
          startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
        }
        participantsQuery = participantsQuery.gte('created_at', startDate.toISOString());
      }

      const [profilesRes, participantsRes] = await Promise.all([
        client
          .from('profiles')
          .select('id, username, avatar_url, xp, coins, level, matches_played, matches_won')
          .limit(200),
        participantsQuery,
      ]);

      const profiles = (!profilesRes.error && Array.isArray(profilesRes.data)) ? profilesRes.data : [];
      const participants = (!participantsRes.error && Array.isArray(participantsRes.data)) ? participantsRes.data : [];

      // If profiles query returned no profiles (e.g. unauthenticated/guest user blocked by RLS),
      // throw an error so fetchLeaderboard falls back to the backend Express API (which uses service role key)
      if (profiles.length === 0) {
        throw new Error('Supabase direct query returned 0 profiles (RLS restriction)');
      }

      return this.buildLeaderboardFromProfilesAndParticipants(
        profiles,
        participants,
        period,
        page,
        pageSize
      );
    } catch (err) {
      console.warn('LeaderboardService: fetchFromSupabaseDirect failed', err);
      throw err;
    }
  }

  /**
   * Builds the leaderboard result from Supabase profiles and match participants
   */
  public buildLeaderboardFromProfilesAndParticipants(
    profiles: any[],
    participants: any[],
    period: LeaderboardPeriod,
    page: number,
    pageSize: number
  ): LeaderboardPageResult {
    const periodMult =
      period === 'this-week' ? 0.35 : period === 'this-month' ? 0.72 : 1.0;

    const authUser = this.authService.currentUser();
    const currentUserId = authUser?.id;

    // Aggregate period/all-time scores from participants (excluding bots)
    // Points reflect matchScore (final_score from match_participants)
    const periodScoresByUserId: Record<string, number> = {};

    for (const p of participants) {
      if (p.player_type?.toUpperCase() === 'BOT') {
        continue;
      }
      const matchScore = Number(p.final_score !== undefined && p.final_score !== null ? p.final_score : (p.xp_earned || 0));
      if (p.user_id) {
        periodScoresByUserId[p.user_id] = (periodScoresByUserId[p.user_id] || 0) + matchScore;
      }
    }

    const realPlayersMap = new Map<string, {
      id: string;
      username: string;
      points: number;
      avatarUrl: string;
      xp?: number;
      isCurrentUser: boolean;
      userBadge?: string;
      isRealUser: boolean;
    }>();

    // Map profiles: for all-time, fall back to profile points/xp if no match score exists
    for (const p of profiles) {
      const isCurrent = currentUserId ? p.id === currentUserId : false;
      const basePts = Number(p.points !== undefined ? p.points : (p.xp || 0));
      const matchScore = periodScoresByUserId[p.id];
      const pts = matchScore !== undefined
        ? matchScore
        : (period === 'all-time' ? basePts : Math.round(basePts * periodMult));

      // Player name strictly from profiles.username (single source of truth)
      const resolvedName = (p.username && p.username.trim())
        ? p.username.trim()
        : (isCurrent ? (this.authService.displayName() || 'Player123') : `Player_${p.id.substring(0, 5)}`);

      const resolvedAvatar =
        (isCurrent && this.authService.avatarUrl())
          ? this.authService.avatarUrl()
          : (p.avatar_url === 'guest_avatar' ? '/avatar/avatar.webp' : (p.avatar_url || '/avatar/avatar.webp'));

      realPlayersMap.set(p.id, {
        id: p.id,
        username: resolvedName,
        points: pts,
        avatarUrl: resolvedAvatar,
        xp: Number(p.xp || pts || 0),
        isCurrentUser: isCurrent,
        userBadge: isCurrent ? 'You' : undefined,
        isRealUser: true,
      });
    }

    // Ensure any human participant with match scores is included
    for (const [userId, score] of Object.entries(periodScoresByUserId)) {
      if (!realPlayersMap.has(userId)) {
        const isCurrent = currentUserId ? userId === currentUserId : false;
        realPlayersMap.set(userId, {
          id: userId,
          username: isCurrent ? (this.authService.displayName() || 'Player123') : `Player_${userId.substring(0, 5)}`,
          points: score,
          avatarUrl: (isCurrent && this.authService.avatarUrl()) ? this.authService.avatarUrl() : '/avatar/avatar.webp',
          xp: score,
          isCurrentUser: isCurrent,
          userBadge: isCurrent ? 'You' : undefined,
          isRealUser: true,
        });
      }
    }

    // If requesting user is authenticated and not in realPlayersMap, add them
    if (currentUserId && !realPlayersMap.has(currentUserId)) {
      realPlayersMap.set(currentUserId, {
        id: currentUserId,
        username: this.authService.displayName() || 'Player123',
        points: periodScoresByUserId[currentUserId] || 0,
        avatarUrl: this.authService.avatarUrl() || '/avatar/avatar.webp',
        xp: 0,
        isCurrentUser: true,
        userBadge: 'You',
        isRealUser: true,
      });
    }

    // Strictly actual database players descending by points (Mock Roster Tier removed)
    const sortedList = Array.from(realPlayersMap.values()).sort((a, b) => b.points - a.points);

    // Accessory styles mapped to ranks
    const rankAccessories: DonkeyAccessory[] = [
      'crown', 'blue-cap', 'purple-fedora', 'green-cap', 'headphones',
      'red-cap', 'purple-hood', 'straw-hat', 'sunglasses', 'blue-cap'
    ];

    // Assign final ranks and accessories
    const rankedPlayers: LeaderboardPlayer[] = sortedList.map((item, idx) => {
      const xp = item.xp ?? Math.max(100, item.points);
      const progress = calculateRankProgress(xp);
      const crownUrl = `/assets/${progress.currentRank.id}_crown.webp`;
      return {
        rank: idx + 1,
        id: item.id,
        username: item.username,
        points: item.points,
        avatarUrl: item.avatarUrl,
        xp,
        crownUrl,
        accessoryType: rankAccessories[idx] || 'sunglasses',
        isCurrentUser: item.isCurrentUser,
        userBadge: item.userBadge,
      };
    });

    const totalPlayers = rankedPlayers.length;
    const totalPages = Math.max(1, Math.ceil(totalPlayers / pageSize));
    const validPage = Math.max(1, Math.min(page, totalPages));

    let currentUser = rankedPlayers.find((p) => p.isCurrentUser);
    if (!currentUser) {
      const userXp = 0;
      const userProgress = calculateRankProgress(userXp);
      currentUser = {
        rank: totalPlayers + 1,
        id: currentUserId || 'guest-current-user',
        username: this.authService.displayName() || (currentUserId ? 'Player123' : 'Guest Player'),
        points: 0,
        avatarUrl: this.authService.avatarUrl() || '/avatar/avatar.webp',
        xp: userXp,
        crownUrl: `/assets/${userProgress.currentRank.id}_crown.webp`,
        accessoryType: 'sunglasses',
        isCurrentUser: !!currentUserId,
        userBadge: currentUserId ? 'You' : undefined,
      };
    }

    const topThree = rankedPlayers.slice(0, 3);
    let pagePlayers: LeaderboardPlayer[] = [];
    if (totalPlayers > 0) {
      if (validPage === 1) {
        pagePlayers = rankedPlayers.slice(3, pageSize);
      } else {
        const start = (validPage - 1) * pageSize;
        const end = start + pageSize;
        pagePlayers = rankedPlayers.slice(start, end);
      }
    }

    const startIndex = totalPlayers === 0 ? 0 : (validPage === 1 ? 1 : (validPage - 1) * pageSize + 1);
    const endIndex = Math.min(validPage * pageSize, totalPlayers);

    return {
      topThree,
      pagePlayers,
      currentUser,
      currentPage: validPage,
      totalPages,
      totalPlayers,
      startIndex,
      endIndex,
    };
  }

  /**
   * Compatibility alias for buildLeaderboardFromProfiles
   */
  public buildLeaderboardFromProfiles(
    profiles: any[],
    period: LeaderboardPeriod = 'all-time',
    page: number = 1,
    pageSize: number = 10
  ): LeaderboardPageResult {
    return this.buildLeaderboardFromProfilesAndParticipants(
      profiles,
      [],
      period,
      page,
      pageSize
    );
  }

  /**
   * Synchronous fallback dataset derived from seeded player profiles
   */
  public getLeaderboardData(
    period: LeaderboardPeriod = 'all-time',
    page: number = 1,
    pageSize: number = 10
  ): LeaderboardPageResult {
    return this.buildLeaderboardFromProfiles(SEEDED_DUMMY_PROFILES, period, page, pageSize);
  }
}
