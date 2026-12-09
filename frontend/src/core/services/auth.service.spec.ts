import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AuthService } from './auth.service';

describe('AuthService Google GIS & ID Token Auth', () => {
  let service: AuthService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
    service = TestBed.inject(AuthService);
  });

  it('should generate a random rawNonce and matching 64-char SHA-256 hex digest', async () => {
    const first = await service.generateGoogleNonce();
    const second = await service.generateGoogleNonce();

    expect(first.rawNonce).toBeTruthy();
    expect(first.rawNonce).not.toBe(second.rawNonce);
    expect(first.hashedNonce).toMatch(/^[a-f0-9]{64}$/);
    expect(first.hashedNonce).not.toBe(first.rawNonce);
  });

  it('should exchange Google ID token and raw nonce via supabase.auth.signInWithIdToken', async () => {
    const fakeUser = { id: 'user-gis-1' };
    const fakeSession = { user: fakeUser, access_token: 'jwt-123' };
    const signInWithIdTokenSpy = vi.fn().mockResolvedValue({
      data: { user: fakeUser, session: fakeSession },
      error: null,
    });

    (service as any).supabaseClient = {
      auth: {
        signInWithIdToken: signInWithIdTokenSpy,
      },
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    };

    await service.signInWithGoogleIdToken('google-id-token-abc', 'raw-nonce-xyz');

    expect(signInWithIdTokenSpy).toHaveBeenCalledWith({
      provider: 'google',
      token: 'google-id-token-abc',
      nonce: 'raw-nonce-xyz',
    });
    expect(service.currentUser()).toEqual(fakeUser as any);
    expect(service.session()).toEqual(fakeSession as any);
    expect(service.isAuthenticated()).toBe(true);
  });
});
