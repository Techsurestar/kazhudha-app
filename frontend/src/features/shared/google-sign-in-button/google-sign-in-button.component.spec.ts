import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from '../../../core/services/auth.service';
import { GoogleSignInButtonComponent } from './google-sign-in-button.component';

describe('GoogleSignInButtonComponent', () => {
  let component: GoogleSignInButtonComponent;
  let fixture: ComponentFixture<GoogleSignInButtonComponent>;
  let mockAuthService: {
    mountGoogleSignInButton: ReturnType<typeof vi.fn>;
    signInWithGoogle: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    mockAuthService = {
      mountGoogleSignInButton: vi.fn().mockResolvedValue(false),
      signInWithGoogle: vi.fn().mockResolvedValue(undefined),
    };

    await TestBed.configureTestingModule({
      imports: [GoogleSignInButtonComponent],
      providers: [{ provide: AuthService, useValue: mockAuthService }],
    }).compileComponents();

    fixture = TestBed.createComponent(GoogleSignInButtonComponent);
    component = fixture.componentInstance;
  });

  it('should render fallback Continue with Google button when GIS is unavailable and invoke signInWithGoogle on click', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isGoogleButtonReady()).toBe(false);
    const btn = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(btn?.textContent).toContain('Continue with Google');

    btn.click();
    expect(mockAuthService.signInWithGoogle).toHaveBeenCalled();
  });

  it('should switch to GIS container when mountGoogleSignInButton succeeds and emit signedIn callback', async () => {
    let capturedOpts: any;
    mockAuthService.mountGoogleSignInButton.mockImplementation(
      async (_el: HTMLElement, opts: any) => {
        capturedOpts = opts;
        return true;
      }
    );

    const signedInSpy = vi.fn();
    component.signedIn.subscribe(signedInSpy);

    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.isGoogleButtonReady()).toBe(true);
    expect(fixture.nativeElement.querySelector('button')).toBeNull();

    capturedOpts.onStart();
    expect(component.isSigningIn()).toBe(true);

    capturedOpts.onSuccess();
    expect(component.isSigningIn()).toBe(false);
    expect(signedInSpy).toHaveBeenCalled();
  });

  it('should emit signInError when GIS authentication reports an error', async () => {
    let capturedOpts: any;
    mockAuthService.mountGoogleSignInButton.mockImplementation(
      async (_el: HTMLElement, opts: any) => {
        capturedOpts = opts;
        return true;
      }
    );

    const errorSpy = vi.fn();
    component.signInError.subscribe(errorSpy);

    fixture.detectChanges();
    await fixture.whenStable();

    capturedOpts.onStart();
    capturedOpts.onError('Nonce validation failed');

    expect(component.isSigningIn()).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith('Nonce validation failed');
  });
});
