import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { LeaderboardComponent } from './leaderboard.component';
import { LeaderboardService } from './services/leaderboard.service';
import { AuthService } from '../../core/services/auth.service';

describe('LeaderboardComponent', () => {
  let component: LeaderboardComponent;
  let fixture: ComponentFixture<LeaderboardComponent>;
  let leaderboardService: LeaderboardService;
  let mockRouter: any;
  let mockAuthService: any;

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn(),
    };

    mockAuthService = {
      isAuthenticated: signal(true),
      displayName: signal('Player123'),
      avatarUrl: signal('/avatar/avatar.jpeg'),
      session: signal({ access_token: 'test-token' }),
      currentUser: signal({ id: 'current-user-25' }),
      client: null,
    };

    await TestBed.configureTestingModule({
      imports: [LeaderboardComponent],
      providers: [
        LeaderboardService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: mockRouter },
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    leaderboardService = TestBed.inject(LeaderboardService);
    vi.spyOn(leaderboardService, 'fetchLeaderboard').mockImplementation(
      (period = 'all-time', page = 1, pageSize = 10) =>
        of(leaderboardService.getLeaderboardData(period, page, pageSize))
    );

    fixture = TestBed.createComponent(LeaderboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the LeaderboardComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should default to "all-time" period and page 1', () => {
    expect(component.selectedPeriod()).toBe('all-time');
    expect(component.currentPage()).toBe(1);
    expect(component.activeNavTab()).toBe('leaderboard');
  });

  it('should display top 3 players in the top positions section without podium steps', () => {
    const topThree = component.topThree();
    expect(topThree.length).toBe(3);

    const rank1 = component.rankOnePlayer();
    expect(rank1?.username).toBe('RoyalDonkey47');
    expect(rank1?.points).toBe(1240);
    expect(rank1?.rank).toBe(1);

    const rank2 = component.rankTwoPlayer();
    expect(rank2?.username).toBe('LuckyAce98');
    expect(rank2?.points).toBe(1080);
    expect(rank2?.rank).toBe(2);

    const rank3 = component.rankThreePlayer();
    expect(rank3?.username).toBe('CardMaster21');
    expect(rank3?.points).toBe(940);
    expect(rank3?.rank).toBe(3);

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.podium-step-1')).toBeNull();
    expect(el.querySelector('.podium-step-2')).toBeNull();
    expect(el.querySelector('.podium-step-3')).toBeNull();
    expect(el.textContent).toContain('1,240 pts');
    expect(el.textContent).toContain('1,080 pts');
    expect(el.textContent).toContain('940 pts');
  });

  it('should resolve and render earned XP rank crowns for the top 3 players', () => {
    const rank1 = component.rankOnePlayer();
    const rank2 = component.rankTwoPlayer();
    const rank3 = component.rankThreePlayer();

    expect(component.getCrownUrl(rank1)).toBe('/assets/grandmaster_crown.webp');
    expect(component.getCrownUrl(rank2)).toBe('/assets/master_crown.webp');
    expect(component.getCrownUrl(rank3)).toBe('/assets/expert_crown.webp');

    const el = fixture.nativeElement as HTMLElement;
    const crowns = el.querySelectorAll('img[alt="Rank Crown"]');
    expect(crowns.length).toBe(3);
    // Rank 2 is rendered first (left position)
    expect(crowns[0].getAttribute('src')).toBe('/assets/master_crown.webp');
    // Rank 1 is rendered second (center position)
    expect(crowns[1].getAttribute('src')).toBe('/assets/grandmaster_crown.webp');
    // Rank 3 is rendered third (right position)
    expect(crowns[2].getAttribute('src')).toBe('/assets/expert_crown.webp');
  });

  it('should display table players starting from rank 4 on page 1', () => {
    const pagePlayers = component.pagePlayers();
    expect(pagePlayers.length).toBe(7); // Ranks 4 to 10
    expect(pagePlayers[0].rank).toBe(4);
    expect(pagePlayers[0].username).toBe('CleverKazhudha19');
    expect(pagePlayers[0].points).toBe(810);

    expect(pagePlayers[1].rank).toBe(5);
    expect(pagePlayers[1].username).toBe('JollyJack56');
    expect(pagePlayers[1].points).toBe(770);
  });

  it('should display current user highlighted row with "You" badge and rank 11 when not in current page', () => {
    const user = component.currentUser();
    expect(user).toBeDefined();
    expect(user.rank).toBe(11);
    expect(user.userBadge).toBe('You');
    expect(user.points).toBe(0);

    // On Page 1, rank 11 is not on the page (table has ranks 4 to 10)
    expect(component.isCurrentUserInPage()).toBe(false);

    const el = fixture.nativeElement as HTMLElement;
    const userCard = el.querySelector('.current-user-card');
    expect(userCard).not.toBeNull();
    expect(userCard?.textContent).toContain('You');
    expect(userCard?.textContent).toContain('11');
  });

  it('should highlight corresponding row in page and suppress separate bottom row when user position is in current page', () => {
    // Navigate to page 2 where rank 11 is displayed
    component.setPage(2);
    fixture.detectChanges();

    expect(component.isCurrentUserInPage()).toBe(true);

    const el = fixture.nativeElement as HTMLElement;
    const cards = el.querySelectorAll('.current-user-card');
    // Exactly one highlighted row should exist (inside the table, not a duplicate bottom row)
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('11');
    expect(cards[0].textContent).toContain('You');
  });

  it('should not display any highlighted row for guest player', () => {
    mockAuthService.isAuthenticated.set(false);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    // On page 1, guest player should not see any highlighted card
    expect(el.querySelector('.current-user-card')).toBeNull();

    // On page 2, guest player should not see any highlighted card in the table either
    component.setPage(2);
    fixture.detectChanges();
    expect(el.querySelector('.current-user-card')).toBeNull();
  });

  it('should switch periods between all-time, this-week, and this-month', () => {
    component.setPeriod('this-week');
    fixture.detectChanges();
    expect(component.selectedPeriod()).toBe('this-week');
    expect(component.rankOnePlayer()?.points).toBeLessThan(1240);

    component.setPeriod('this-month');
    fixture.detectChanges();
    expect(component.selectedPeriod()).toBe('this-month');

    component.setPeriod('all-time');
    fixture.detectChanges();
    expect(component.rankOnePlayer()?.points).toBe(1240);
  });

  it('should handle pagination changes', () => {
    expect(component.currentPage()).toBe(1);

    component.nextPage();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(2);

    const page2Players = component.pagePlayers();
    expect(page2Players[0].rank).toBe(11);

    component.prevPage();
    fixture.detectChanges();
    expect(component.currentPage()).toBe(1);

    component.setPage(2);
    fixture.detectChanges();
    expect(component.currentPage()).toBe(2);
  });

  it('should not render a back button in the header', () => {
    const el = fixture.nativeElement as HTMLElement;
    const backBtn = el.querySelector('button[aria-label="Back to home"]');
    expect(backBtn).toBeNull();
  });

  it('should only display top 3 players section on page 1 and remove it from page 2 onward', () => {
    const el = fixture.nativeElement as HTMLElement;

    // Page 1: Top 3 Players section must be present
    expect(component.currentPage()).toBe(1);
    expect(el.querySelector('section[aria-label="Top 3 Players"]')).not.toBeNull();

    // Navigate to Page 2: Top 3 Players section must be removed
    component.setPage(2);
    fixture.detectChanges();

    expect(component.currentPage()).toBe(2);
    expect(el.querySelector('section[aria-label="Top 3 Players"]')).toBeNull();

    // Navigate back to Page 1: Top 3 Players section must reappear
    component.setPage(1);
    fixture.detectChanges();

    expect(component.currentPage()).toBe(1);
    expect(el.querySelector('section[aria-label="Top 3 Players"]')).not.toBeNull();
  });

  it('should display the spinner in the rankings table card while loading and hide table rows', () => {
    component.isLoading.set(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const spinner = el.querySelector('app-spinner');
    expect(spinner).not.toBeNull();
    expect(el.textContent).toContain('Loading rankings...');

    // While loading, table rows and bottom current user card should not be displayed
    expect(el.querySelectorAll('.current-user-card').length).toBe(0);

    // After loading completes, spinner disappears and rows render
    component.isLoading.set(false);
    fixture.detectChanges();
    expect(el.querySelector('app-spinner')).toBeNull();
    expect(el.querySelectorAll('.grid-cols-12').length).toBeGreaterThan(0);
  });

  it('should not render table column headers', () => {
    const el = fixture.nativeElement as HTMLElement;
    const tableCard = el.querySelector('.rankings-table-card');
    expect(tableCard).not.toBeNull();
    expect(tableCard?.querySelector('.border-b')).toBeNull();
  });

  it('should toggle info modal dialog', () => {
    expect(component.showInfoModal()).toBe(false);

    component.openInfoModal();
    expect(component.showInfoModal()).toBe(true);

    component.closeInfoModal();
    expect(component.showInfoModal()).toBe(false);
  });

  it('should navigate to routes via bottom navigation bar', () => {
    component.onNavTabClick('home');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);

    component.onNavTabClick('play');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/game']);

    component.onNavTabClick('profile');
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
  });
});
