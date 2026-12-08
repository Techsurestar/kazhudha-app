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
    isLoading: any;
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
      isLoading: signal(false),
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

  it('should display "Continue with Google" and "Play as Guest" without action-button "Game Guideline" when user is unauthenticated', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Continue with Google');
    expect(el.textContent).toContain('Play as Guest');
    const actionButtons = Array.from(el.querySelectorAll('button'));
    expect(
      actionButtons.find((b) => b.textContent?.includes('Game Guideline'))
    ).toBeUndefined();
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
    expect(el.textContent).toContain('Play Now');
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

  it('should render Quick Links strip below Explore Kazhudha with Feedback, Terms & Conditions, and Privacy Policy', () => {
    const el = fixture.nativeElement as HTMLElement;
    const quickLinks = el.querySelector('section[aria-label="Quick Links"]');
    expect(quickLinks).not.toBeNull();
    expect(quickLinks?.textContent).toContain('Feedback');
    expect(quickLinks?.textContent).toContain('Terms & Conditions');
    expect(quickLinks?.textContent).toContain('Privacy Policy');
    expect(quickLinks?.textContent).not.toContain('About Us');

    const feedbackLink = quickLinks?.querySelector('a[href="/feedback"]');
    const termsLink = quickLinks?.querySelector('a[href="/terms"]');
    const privacyLink = quickLinks?.querySelector('a[href="/privacy"]');
    expect(feedbackLink).not.toBeNull();
    expect(termsLink).not.toBeNull();
    expect(privacyLink).not.toBeNull();
  });

  it('should render Explore Kazhudha section above Quick Links with navigation cards', () => {
    const el = fixture.nativeElement as HTMLElement;
    const explore = el.querySelector('section[aria-label="Explore Kazhudha"]');
    const quickLinks = el.querySelector('section[aria-label="Quick Links"]');
    expect(explore).not.toBeNull();
    expect(quickLinks).not.toBeNull();

    // Ensure Explore Kazhudha appears before Quick Links in DOM order
    const positionMask = explore!.compareDocumentPosition(quickLinks!);
    expect(positionMask & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    expect(explore?.textContent).toContain('Explore Kazhudha');
    expect(explore?.textContent).toContain('About Kazhudha');
    expect(explore?.textContent).toContain('Game Guideline');
    expect(explore?.textContent).toContain('Game Rules');
    expect(explore?.textContent).toContain('FAQ');
    expect(explore?.textContent).toContain('Contact Us');

    expect(explore?.querySelector('a[href="/about"]')).not.toBeNull();
    expect(explore?.querySelector('a[href="/how-to-play"]')).not.toBeNull();
    expect(explore?.querySelector('a[href="/guideline"]')).not.toBeNull();
    expect(explore?.querySelector('a[href="/faq"]')).not.toBeNull();
    expect(explore?.querySelector('a[href="/contact"]')).not.toBeNull();
  });

  it('should display spinner overlay until auth loading finishes', () => {
    mockAuthService.isLoading.set(true);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="home-loading-spinner"]')).not.toBeNull();
    expect(el.querySelector('app-spinner')).not.toBeNull();

    mockAuthService.isLoading.set(false);
    fixture.detectChanges();

    expect(el.querySelector('[data-testid="home-loading-spinner"]')).toBeNull();
    expect(el.querySelector('app-spinner')).toBeNull();
  });

  it('should display spinner while profile data is loading and hide once ready', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-spinner')).toBeNull();

    component.onProfileLoadingChange(true);
    fixture.detectChanges();

    expect(el.querySelector('app-spinner')).not.toBeNull();

    component.onProfileLoadingChange(false);
    fixture.detectChanges();

    expect(el.querySelector('app-spinner')).toBeNull();
  });
});
