import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HumanHandComponent, HandCard } from './human-hand.component';

describe('HumanHandComponent', () => {
  let component: HumanHandComponent;
  let fixture: ComponentFixture<HumanHandComponent>;

  const mockCards: HandCard[] = [
    { rank: '4', suit: 'CLUBS' },
    { rank: 'A', suit: 'HEARTS' },
    { rank: 'K', suit: 'SPADES' }
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [HumanHandComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(HumanHandComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    vi.useRealTimers();
    fixture.destroy();
  });

  it('should create the HumanHandComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should render player name and score correctly', () => {
    fixture.componentRef.setInput('name', 'Player One');
    fixture.componentRef.setInput('score', 42);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Player One');
    expect(el.textContent).toContain('42 pts');
  });

  it('should accept player object input', () => {
    fixture.componentRef.setInput('player', {
      name: 'CustomPlayer',
      score: 18,
      cardCount: 5,
      isCurrentTurn: true
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('CustomPlayer');
    expect(el.textContent).toContain('18 pts');
    expect(el.textContent).toContain('5 Cards');

    const nameplate = el.querySelector('.human-nameplate');
    expect(nameplate?.classList.contains('human-turn-active')).toBe(true);
  });

  it('should render a small square avatar icon with /avatar/avatar.webp in the nameplate', () => {
    fixture.componentRef.setInput('name', 'You');
    fixture.componentRef.setInput('score', 25);
    fixture.componentRef.setInput('cards', mockCards);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const avatarBox = el.querySelector('.nameplate-avatar-box');
    expect(avatarBox).not.toBeNull();

    const avatar = el.querySelector('.nameplate-avatar-box img') as HTMLImageElement;
    expect(avatar).not.toBeNull();
    expect(avatar.getAttribute('src')).toBe('/avatar/avatar.webp');

    const usernameBar = el.querySelector('.nameplate-username-bar');
    expect(usernameBar?.textContent).toContain('You');

    const statBars = el.querySelectorAll('.nameplate-stat-bar');
    expect(statBars[0]?.textContent).toContain('3 Cards');
    expect(statBars[1]?.textContent).toContain('25 pts');
  });

  it('should render cards in the hand using CardComponent', () => {
    fixture.componentRef.setInput('cards', mockCards);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const cardButtons = el.querySelectorAll('button');
    expect(cardButtons.length).toBe(3);

    const appCards = el.querySelectorAll('app-card');
    expect(appCards.length).toBe(3);

    expect(el.textContent).toContain('4');
    expect(el.textContent).toContain('A');
    expect(el.textContent).toContain('K');
  });

  it('should emit cardPlay when a card is clicked', () => {
    fixture.componentRef.setInput('cards', mockCards);
    fixture.detectChanges();

    let playedCard: HandCard | undefined;
    component.cardPlay.subscribe((c) => {
      playedCard = c;
    });

    const buttons = fixture.nativeElement.querySelectorAll('button');
    buttons[1].click();

    expect(playedCard).toEqual(mockCards[1]);
  });

  it('should not emit cardPlay when disabled', () => {
    fixture.componentRef.setInput('cards', mockCards);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    let emitted = false;
    component.cardPlay.subscribe(() => {
      emitted = true;
    });

    const buttons = fixture.nativeElement.querySelectorAll('button');
    buttons[0].click();

    expect(emitted).toBe(false);
  });

  it('should show Skip Game button when cards array is empty and emit skipGame on click', () => {
    fixture.componentRef.setInput('cards', []);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Skip Game');

    let skipped = false;
    component.skipGame.subscribe(() => {
      skipped = true;
    });

    const skipButton = el.querySelector('button.skip-game-btn') as HTMLButtonElement;
    expect(skipButton).not.toBeNull();
    skipButton.click();

    expect(skipped).toBe(true);
  });

  it('should not show Skip Game button when canSkip is false even if cards array is empty', () => {
    fixture.componentRef.setInput('cards', []);
    fixture.componentRef.setInput('canSkip', false);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).not.toContain('Skip Game');
    const skipButton = el.querySelector('button.skip-game-btn');
    expect(skipButton).toBeNull();
  });

  describe('Turn countdown timer (60 seconds)', () => {
    it('should start countdown from 60 seconds when active turn and disabled is false', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(60);
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).not.toBeNull();
      expect(timerBadge?.textContent).toContain('60s');
      expect(timerBadge?.classList.contains('timer-normal')).toBe(true);
    });

    it('should display orange color when time is between 30 and 15 seconds', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      // 30s elapsed -> 30s remaining (threshold)
      vi.advanceTimersByTime(30000);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(30);
      expect(component.timerColorClass()).toBe('timer-orange');
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge?.classList.contains('timer-orange')).toBe(true);

      // Advance to 15s remaining
      vi.advanceTimersByTime(15000);
      fixture.detectChanges();
      expect(component.remainingSeconds()).toBe(15);
      expect(component.timerColorClass()).toBe('timer-orange');
      expect(timerBadge?.classList.contains('timer-orange')).toBe(true);
    });

    it('should display red color when time goes below 15 seconds', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      // Advance 46s -> 14s remaining (< 15)
      vi.advanceTimersByTime(46000);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(14);
      expect(component.timerColorClass()).toBe('timer-red');
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge?.classList.contains('timer-red')).toBe(true);
    });

    it('should emit timeUp when countdown reaches 0 seconds', () => {
      vi.useFakeTimers();
      let timeUpEmitted = false;
      component.timeUp.subscribe(() => {
        timeUpEmitted = true;
      });

      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      // Advance full 60 seconds
      vi.advanceTimersByTime(60000);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(0);
      expect(timeUpEmitted).toBe(true);
    });

    it('should stop timer when a card is clicked', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('cards', mockCards);
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(60);
      const cardButtons = fixture.nativeElement.querySelectorAll('button');
      cardButtons[0].click();

      expect(component.remainingSeconds()).toBeNull();
    });

    it('should stop timer when skip game is clicked', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('cards', []);
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(60);
      const skipButton = fixture.nativeElement.querySelector('button.skip-game-btn') as HTMLButtonElement;
      skipButton.click();

      expect(component.remainingSeconds()).toBeNull();
    });

    it('should not start timer when disabled is true', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', true);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBeNull();
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).toBeNull();
    });
  });

  describe('isDev flag (dev purpose timer off)', () => {
    it('should run countdown timer normally when isDev is false (default)', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.isDev()).toBe(false);
      expect(component.remainingSeconds()).toBe(60);
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).not.toBeNull();
      expect(timerBadge?.textContent).toContain('60s');
    });

    it('should turn the timer off when isDev is true', () => {
      vi.useFakeTimers();
      let timeUpEmitted = false;
      component.timeUp.subscribe(() => {
        timeUpEmitted = true;
      });

      fixture.componentRef.setInput('isDev', true);
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.isDev()).toBe(true);
      expect(component.remainingSeconds()).toBeNull();
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).toBeNull();

      // Advancing time past 60s should not emit timeUp because timer is off
      vi.advanceTimersByTime(65000);
      fixture.detectChanges();
      expect(timeUpEmitted).toBe(false);
    });

    it('should stop active timer when isDev changes dynamically from false to true', () => {
      vi.useFakeTimers();
      let timeUpEmitted = false;
      component.timeUp.subscribe(() => {
        timeUpEmitted = true;
      });

      fixture.componentRef.setInput('isDev', false);
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(60);

      // Turn on isDev (set timer off)
      fixture.componentRef.setInput('isDev', true);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBeNull();
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).toBeNull();

      vi.advanceTimersByTime(65000);
      fixture.detectChanges();
      expect(timeUpEmitted).toBe(false);
    });

    it('should start timer when isDev changes dynamically from true to false during active turn', () => {
      vi.useFakeTimers();
      fixture.componentRef.setInput('isDev', true);
      fixture.componentRef.setInput('isCurrentTurn', true);
      fixture.componentRef.setInput('disabled', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBeNull();

      // Turn off isDev (timer enabled)
      fixture.componentRef.setInput('isDev', false);
      fixture.detectChanges();

      expect(component.remainingSeconds()).toBe(60);
      const timerBadge = fixture.nativeElement.querySelector('.turn-timer-badge');
      expect(timerBadge).not.toBeNull();
      expect(timerBadge?.textContent).toContain('60s');

      vi.advanceTimersByTime(5000);
      fixture.detectChanges();
      expect(component.remainingSeconds()).toBe(55);
    });
  });

  describe('Playable Hand Fan justification based on card count', () => {
    const generateCards = (count: number): HandCard[] => {
      const suits: Array<'SPADES' | 'HEARTS' | 'DIAMONDS' | 'CLUBS'> = ['SPADES', 'HEARTS', 'DIAMONDS', 'CLUBS'];
      const ranks = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
      const cards: HandCard[] = [];
      for (let i = 0; i < count; i++) {
        cards.push({
          rank: ranks[i % ranks.length],
          suit: suits[i % suits.length],
        });
      }
      return cards;
    };

    it('should apply justify-center and not justify-start when card count is less than 14', () => {
      fixture.componentRef.setInput('cards', generateCards(13));
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const fanContainer = el.querySelector('.overflow-x-auto');
      expect(fanContainer).not.toBeNull();
      expect(fanContainer?.classList.contains('justify-center')).toBe(true);
      expect(fanContainer?.classList.contains('justify-start')).toBe(false);
    });

    it('should apply justify-start and not justify-center when card count is exactly 14', () => {
      fixture.componentRef.setInput('cards', generateCards(14));
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const fanContainer = el.querySelector('.overflow-x-auto');
      expect(fanContainer).not.toBeNull();
      expect(fanContainer?.classList.contains('justify-start')).toBe(true);
      expect(fanContainer?.classList.contains('justify-center')).toBe(false);
    });

    it('should apply justify-start and not justify-center when card count is greater than 14', () => {
      fixture.componentRef.setInput('cards', generateCards(18));
      fixture.detectChanges();

      const el: HTMLElement = fixture.nativeElement;
      const fanContainer = el.querySelector('.overflow-x-auto');
      expect(fanContainer).not.toBeNull();
      expect(fanContainer?.classList.contains('justify-start')).toBe(true);
      expect(fanContainer?.classList.contains('justify-center')).toBe(false);
    });
  });
});
