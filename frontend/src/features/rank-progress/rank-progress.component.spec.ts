import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Router } from '@angular/router';
import { RankProgressComponent } from './rank-progress.component';
import { RankProgressionService } from './services/rank-progression.service';
import { RANK_TIERS } from './models/rank-progress.model';
import { AuthService } from '../../core/services/auth.service';

describe('RankProgressComponent & RankProgressionService', () => {
  let component: RankProgressComponent;
  let fixture: ComponentFixture<RankProgressComponent>;
  let rankService: RankProgressionService;
  let mockAuthService: any;
  let mockRouter: any;

  beforeEach(async () => {
    mockAuthService = {
      currentUser: vi.fn().mockReturnValue(null),
      userProfile: vi.fn().mockReturnValue(null),
      client: null
    };

    mockRouter = {
      navigate: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [RankProgressComponent],
      providers: [
        RankProgressionService,
        { provide: Router, useValue: mockRouter },
        { provide: AuthService, useValue: mockAuthService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(RankProgressComponent);
    component = fixture.componentInstance;
    rankService = TestBed.inject(RankProgressionService);
    fixture.detectChanges();
  });

  describe('RankProgressionService Math & Tiers', () => {
    it('should provide exactly 6 ordered rank tiers', () => {
      const tiers = rankService.getTiers();
      expect(tiers.length).toBe(6);
      expect(tiers.map((t) => t.name)).toEqual([
        'Rookie',
        'Amateur',
        'Skilled',
        'Expert',
        'Master',
        'Grandmaster'
      ]);
    });

    it('should correctly calculate progress for 0 XP (initial Rookie)', () => {
      const p = rankService.getProgress(0);
      expect(p.currentRank.name).toBe('Rookie');
      expect(p.nextRank?.name).toBe('Amateur');
      expect(p.currentXp).toBe(0);
      expect(p.tierMinXp).toBe(0);
      expect(p.tierTargetXp).toBe(300);
      expect(p.progressPercentage).toBe(0);
      expect(p.remainingXp).toBe(300);
      expect(p.isMaxRank).toBe(false);
    });

    it('should correctly calculate progress for 150 XP (mockup state: 50% Rookie to Amateur)', () => {
      const p = rankService.getProgress(150);
      expect(p.currentRank.name).toBe('Rookie');
      expect(p.nextRank?.name).toBe('Amateur');
      expect(p.currentXp).toBe(150);
      expect(p.tierTargetXp).toBe(300);
      expect(p.progressPercentage).toBe(50);
      expect(p.remainingXp).toBe(150);
      expect(p.isMaxRank).toBe(false);
    });

    it('should correctly transition to Amateur tier at 300 XP', () => {
      const p = rankService.getProgress(300);
      expect(p.currentRank.name).toBe('Amateur');
      expect(p.nextRank?.name).toBe('Skilled');
      expect(p.progressPercentage).toBe(0);
      expect(p.remainingXp).toBe(400); // 700 - 300
    });

    it('should correctly calculate progress for Skilled (700 XP)', () => {
      const p = rankService.getProgress(700);
      expect(p.currentRank.name).toBe('Skilled');
      expect(p.nextRank?.name).toBe('Expert');
      expect(p.remainingXp).toBe(800); // 1500 - 700
    });

    it('should correctly calculate progress for Expert (1,500 XP)', () => {
      const p = rankService.getProgress(1500);
      expect(p.currentRank.name).toBe('Expert');
      expect(p.nextRank?.name).toBe('Master');
      expect(p.remainingXp).toBe(1500); // 3000 - 1500
    });

    it('should correctly calculate progress for Master (3,000 XP)', () => {
      const p = rankService.getProgress(3000);
      expect(p.currentRank.name).toBe('Master');
      expect(p.nextRank?.name).toBe('Grandmaster');
      expect(p.remainingXp).toBe(2000); // 5000 - 3000
    });

    it('should correctly cap at Grandmaster max rank at 5,000+ XP', () => {
      const p = rankService.getProgress(5500);
      expect(p.currentRank.name).toBe('Grandmaster');
      expect(p.nextRank).toBeNull();
      expect(p.isMaxRank).toBe(true);
      expect(p.progressPercentage).toBe(100);
      expect(p.remainingXp).toBe(0);
    });

    it('should accurately return tier status (completed, current, locked)', () => {
      const rookie = RANK_TIERS[0];
      const amateur = RANK_TIERS[1];
      const skilled = RANK_TIERS[2];

      // At 150 XP
      expect(rankService.getTierStatus(rookie, 150)).toBe('current');
      expect(rankService.getTierStatus(amateur, 150)).toBe('locked');
      expect(rankService.getTierStatus(skilled, 150)).toBe('locked');

      // At 450 XP (Amateur)
      expect(rankService.getTierStatus(rookie, 450)).toBe('completed');
      expect(rankService.getTierStatus(amateur, 450)).toBe('current');
      expect(rankService.getTierStatus(skilled, 450)).toBe('locked');
    });
  });

  describe('RankProgressComponent UI & Interactivity', () => {
    it('should create the component', () => {
      expect(component).toBeTruthy();
    });

    it('should default to 150 XP, Player123, and Rookie matching the mockup when unprovided', () => {
      expect(component.effectiveXp()).toBe(150);
      expect(component.effectiveDisplayName()).toBe('Player123');
      expect(component.progress().currentRank.name).toBe('Rookie');
      expect(component.progress().nextRank?.name).toBe('Amateur');
      expect(component.progress().progressPercentage).toBe(50);
    });

    it('should render player display name and current rank pill in hero section', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('Player123');
      expect(el.textContent).toContain('Rookie');
    });

    it('should render level progress card with 50% and 150 XP to reach Amateur', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('Rookie');
      expect(el.textContent).toContain('Amateur');
      expect(el.textContent).toContain('150 XP / 300 XP');
      expect(el.textContent).toContain('50%');
      expect(el.textContent).toContain('150 XP to reach Amateur');

      const fill: HTMLElement | null = el.querySelector('.progress-fill');
      expect(fill).not.toBeNull();
      expect(fill?.style.width).toBe('50%');
    });

    it('should display all 6 rank ladder levels and highlight Rookie as Current Rank', () => {
      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('Rank Levels');
      expect(el.textContent).toContain('Rookie');
      expect(el.textContent).toContain('Amateur');
      expect(el.textContent).toContain('Skilled');
      expect(el.textContent).toContain('Expert');
      expect(el.textContent).toContain('Master');
      expect(el.textContent).toContain('Grandmaster');

      // Check Current Rank badge
      const currentBadge = el.querySelector('.current-tier-row');
      expect(currentBadge).not.toBeNull();
      expect(currentBadge?.textContent).toContain('Current Rank');
    });

    it('should update display when custom inputs are passed', () => {
      fixture.componentRef.setInput('xp', 850);
      fixture.componentRef.setInput('displayName', 'VelsamyAce');
      fixture.detectChanges();

      expect(component.effectiveXp()).toBe(850);
      expect(component.effectiveDisplayName()).toBe('VelsamyAce');
      expect(component.progress().currentRank.name).toBe('Skilled');
      expect(component.progress().nextRank?.name).toBe('Expert');

      const el: HTMLElement = fixture.nativeElement;
      expect(el.textContent).toContain('VelsamyAce');
      expect(el.textContent).toContain('Skilled');
      expect(el.textContent).toContain('Expert');
    });

    it('should toggle XP Guide modal when "How to Earn XP?" card is clicked and close on dismissal', () => {
      const howToEarnSpy = vi.fn();
      component.howToEarnClick.subscribe(howToEarnSpy);

      expect(component.showXpGuideModal()).toBe(false);

      // Click card
      const guideCard: HTMLElement | null = fixture.nativeElement.querySelector('[aria-label="How to Earn XP information"]');
      expect(guideCard).not.toBeNull();
      guideCard?.click();
      fixture.detectChanges();

      expect(component.showXpGuideModal()).toBe(true);
      expect(howToEarnSpy).toHaveBeenCalledOnce();

      // Verify modal content is rendered
      const modal = fixture.nativeElement.querySelector('.fixed.inset-0 h3');
      expect(modal?.textContent).toContain('How to Earn XP');

      // Click close button
      const closeBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('button[aria-label="Close XP Guide"]');
      expect(closeBtn).not.toBeNull();
      closeBtn?.click();
      fixture.detectChanges();

      expect(component.showXpGuideModal()).toBe(false);
    });

    describe('bottom action buttons (Home & Back to Profile)', () => {
      it('should render both Home and Back to Profile buttons in the same row using app-button with size="sm"', () => {
        const el: HTMLElement = fixture.nativeElement;
        const container = el.querySelector('[aria-label="Screen navigation actions"]');
        expect(container).not.toBeNull();
        expect(container?.classList.contains('grid-cols-2')).toBe(true);

        const buttons = container?.querySelectorAll('app-button');
        expect(buttons?.length).toBe(2);

        // Home button (Secondary, small scale)
        const homeBtn = buttons?.[0];
        expect(homeBtn?.textContent).toContain('Home');
        expect(homeBtn?.getAttribute('variant')).toBe('secondary');
        expect(homeBtn?.getAttribute('size')).toBe('sm');
        expect(homeBtn?.querySelector('home-icon')).not.toBeNull();

        // Back to Profile button (Primary, small scale)
        const profileBtn = buttons?.[1];
        expect(profileBtn?.textContent).toContain('Back to Profile');
        expect(profileBtn?.getAttribute('variant')).toBe('primary');
        expect(profileBtn?.getAttribute('size')).toBe('sm');
        expect(profileBtn?.querySelector('user-icon')).not.toBeNull();
      });

      it('should emit home and navigate to "/" when Home button is clicked', () => {
        const homeSpy = vi.fn();
        component.home.subscribe(homeSpy);

        const homeBtn = fixture.nativeElement.querySelector('app-button[aria-label="Home"] button') as HTMLButtonElement;
        expect(homeBtn).not.toBeNull();
        homeBtn.click();

        expect(homeSpy).toHaveBeenCalledOnce();
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
      });

      it('should emit backToProfile and navigate to "/profile" when Back to Profile button is clicked', () => {
        const profileSpy = vi.fn();
        component.backToProfile.subscribe(profileSpy);

        const profileBtn = fixture.nativeElement.querySelector('app-button[aria-label="Back to Profile"] button') as HTMLButtonElement;
        expect(profileBtn).not.toBeNull();
        profileBtn.click();

        expect(profileSpy).toHaveBeenCalledOnce();
        expect(mockRouter.navigate).toHaveBeenCalledWith(['/profile']);
      });
    });
  });
});
