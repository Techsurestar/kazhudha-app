import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { HomeComponent } from './home.component';
import { AuthService } from '../../core/services/auth.service';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let mockAuthService: {
    isAuthenticated: any;
    displayName: any;
    avatarUrl: any;
    currentUser: any;
    client?: any;
    signInWithGoogle: any;
    signOut: any;
  };

  beforeEach(async () => {
    mockAuthService = {
      isAuthenticated: signal(false),
      displayName: signal('Guest Player'),
      avatarUrl: signal('/avatar/guest_avatar.webp'),
      currentUser: signal(null),
      client: null,
      signInWithGoogle: vi.fn().mockResolvedValue(undefined),
      signOut: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create HomeComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should display "Continue with Google" and "Play as Guest" without "Game Guideline" when user is unauthenticated', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Continue with Google');
    expect(el.textContent).toContain('Play as Guest');
    expect(el.textContent).not.toContain('Game Guideline');
  });

  it('should call authService.signInWithGoogle when Google button is clicked', async () => {
    const el = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(el.querySelectorAll('button'));
    const googleButton = buttons.find(b => b.textContent?.includes('Continue with Google'));
    expect(googleButton).toBeTruthy();

    googleButton?.click();
    expect(mockAuthService.signInWithGoogle).toHaveBeenCalled();
  });

  it('should display authenticated options when user is signed in', () => {
    mockAuthService.isAuthenticated.set(true);
    mockAuthService.displayName.set('Alex Dev');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Play Game');
    expect(el.textContent).not.toContain('Game Guideline');
    expect(el.textContent).not.toContain('Sign Out');
    expect(el.textContent).not.toContain('Continue with Google');
  });

  it('should not render Game Guideline button in guest mode', () => {
    const el = fixture.nativeElement as HTMLElement;
    const buttons = Array.from(el.querySelectorAll('button'));
    const guidelineButton = buttons.find(b => b.textContent?.includes('Game Guideline'));
    expect(guidelineButton).toBeUndefined();
  });

  it('should navigate to /guest-profile when unauthenticated user clicks profile tab', () => {
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    mockAuthService.isAuthenticated.set(false);
    component.setActiveTab('profile');

    expect(navSpy).toHaveBeenCalledWith(['/guest-profile']);
  });

  it('should navigate to /profile when authenticated user clicks profile tab', () => {
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    mockAuthService.isAuthenticated.set(true);
    component.setActiveTab('profile');

    expect(navSpy).toHaveBeenCalledWith(['/profile']);
  });

  it('should render Quick Links section below the action buttons with 3 items', () => {
    const el = fixture.nativeElement as HTMLElement;
    const quickLinks = el.querySelector('section[aria-label="Quick Links"]');
    expect(quickLinks).not.toBeNull();
    expect(quickLinks?.textContent).toContain('Quick Links');
    expect(quickLinks?.textContent).toContain('Privacy');
    expect(quickLinks?.textContent).toContain('Policy');
    expect(quickLinks?.textContent).toContain('Terms &');
    expect(quickLinks?.textContent).toContain('Conditions');
    expect(quickLinks?.textContent).toContain('Contact');
    expect(quickLinks?.textContent).toContain('Us');
    expect(quickLinks?.textContent).not.toContain('About Us');

    const privacyLink = quickLinks?.querySelector('a[href="/privacy"]');
    const termsLink = quickLinks?.querySelector('a[href="/terms"]');
    const contactLink = quickLinks?.querySelector('a[href="/contact"]');
    expect(privacyLink).not.toBeNull();
    expect(termsLink).not.toBeNull();
    expect(contactLink).not.toBeNull();
  });

  it('should render Explore Kazhudha section above Quick Links with all 4 cards', () => {
    const el = fixture.nativeElement as HTMLElement;
    const explore = el.querySelector('section[aria-label="Explore Kazhudha"]');
    const quickLinks = el.querySelector('section[aria-label="Quick Links"]');
    expect(explore).not.toBeNull();
    expect(quickLinks).not.toBeNull();

    // Ensure Explore Kazhudha appears before Quick Links in DOM order
    const positionMask = explore!.compareDocumentPosition(quickLinks!);
    expect(positionMask & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(explore?.textContent).toContain('Explore Kazhudha');
    expect(explore?.textContent).toContain('How to Play');
    expect(explore?.textContent).toContain('Learn the basics and start playing');
    expect(explore?.textContent).toContain('Game Rules');
    expect(explore?.textContent).toContain('Know the rules and scoring');
    expect(explore?.textContent).toContain('About Kazhudha');
    expect(explore?.textContent).toContain('Our game and community');
    expect(explore?.textContent).toContain('FAQ');
    expect(explore?.textContent).toContain('Find answers to common questions');

    const howToPlayLink = explore?.querySelector('a[href="/how-to-play"]');
    const guidelineLink = explore?.querySelector('a[href="/guideline"]');
    const aboutLink = explore?.querySelector('a[href="/about"]');
    const faqLink = explore?.querySelector('a[href="/faq"]');
    expect(howToPlayLink).not.toBeNull();
    expect(guidelineLink).not.toBeNull();
    expect(aboutLink).not.toBeNull();
    expect(faqLink).not.toBeNull();
  });
});
