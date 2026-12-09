import { Injectable, signal, computed, inject, PLATFORM_ID, NgZone, OnDestroy } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Router } from '@angular/router';
import { createClient, SupabaseClient, User, Session, Subscription } from '@supabase/supabase-js';
import { environment } from '../../environments/environment';
import { resolveAvatarUrl } from '../utils/avatar.util';

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsIdApi {
  initialize(config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    nonce?: string;
    use_fedcm_for_prompt?: boolean;
  }): void;
  renderButton(
    parent: HTMLElement,
    options: {
      type?: 'standard' | 'icon';
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    }
  ): void;
  disableAutoSelect?: () => void;
}

export interface GoogleSignInButtonOptions {
  width?: number;
  onStart?: () => void;
  onSuccess?: () => void;
  onError?: (message: string) => void;
}

export interface CachedProfile {
  id: string;
  username?: string | null;
  avatar_url?: string | null;
  xp?: number | null;
}

export const PROFILE_CACHE_KEY = 'kazhudha_profile_cache';

@Injectable({
  providedIn: 'root'
})
export class AuthService implements OnDestroy {
  private readonly router = inject(Router);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly ngZone = inject(NgZone);

  private googleScriptPromise: Promise<GoogleAccountsIdApi | null> | null = null;

  private supabaseClient: SupabaseClient | null = null;
  private authSubscription: Subscription | null = null;

  /** Currently authenticated Supabase user */
  readonly currentUser = signal<User | null>(null);

  /** Active user profile loaded from Supabase profiles table or local cache */
  readonly userProfile = signal<CachedProfile | null>(null);

  /** Active Supabase session */
  readonly session = signal<Session | null>(null);

  /** Whether the initial auth state is loading */
  readonly isLoading = signal<boolean>(true);

  /** Whether a user is currently signed in */
  readonly isAuthenticated = computed(() => !!this.currentUser());

  /** Display name for the user (profiles table > default Player123, never Google info) */
  readonly displayName = computed(() => {
    const user = this.currentUser();
    if (!user) return 'Guest Player';

    // 1. Custom username from profiles table (cached or fetched)
    const profile = this.userProfile();
    if (profile && profile.id === user.id && profile.username && profile.username.trim()) {
      return profile.username.trim();
    }

    // Default in-game name (do NOT use Google metadata)
    return 'Player123';
  });

  /** Avatar image URL (profiles table > default avatar, never Google info) */
  readonly avatarUrl = computed(() => {
    const user = this.currentUser();
    if (!user) return '/avatar/guest_avatar.webp';

    // 1. Custom avatar from profiles table (cached or fetched)
    const profile = this.userProfile();
    if (profile && profile.id === user.id && profile.avatar_url && profile.avatar_url.trim()) {
      return resolveAvatarUrl(profile.avatar_url);
    }

    // Default logged-in game avatar (do NOT use Google metadata)
    return '/avatar/avatar.webp';
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      // Pre-load cached profile synchronously from localStorage
      const cached = this.loadCachedProfile();
      if (cached) {
        this.userProfile.set(cached);
      }

      this.supabaseClient = createClient(environment.supabase.url, environment.supabase.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: 'pkce'
        }
      });

      this.initAuth();
    } else {
      this.isLoading.set(false);
    }
  }

  /**
   * Loads cached profile from localStorage synchronously.
   */
  loadCachedProfile(): CachedProfile | null {
    if (!isPlatformBrowser(this.platformId) || typeof localStorage === 'undefined') {
      return null;
    }
    try {
      const raw = localStorage.getItem(PROFILE_CACHE_KEY);
      if (raw) {
        return JSON.parse(raw) as CachedProfile;
      }
    } catch (e) {
      console.warn('AuthService: Failed to parse cached profile', e);
    }
    return null;
  }

  /**
   * Sets the user profile in signal and syncs with localStorage cache.
   */
  setProfile(profile: CachedProfile | null): void {
    this.userProfile.set(profile);
    if (isPlatformBrowser(this.platformId) && typeof localStorage !== 'undefined') {
      try {
        if (profile) {
          localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(profile));
        } else {
          localStorage.removeItem(PROFILE_CACHE_KEY);
        }
      } catch (e) {
        console.warn('AuthService: Failed to update profile cache', e);
      }
    }
  }

  /**
   * Clears the user profile cache from signal and localStorage.
   */
  clearProfileCache(): void {
    this.setProfile(null);
  }

  /**
   * Fetches the user profile from Supabase profiles table in the background.
   */
  async fetchProfile(): Promise<CachedProfile | null> {
    if (!this.supabaseClient) return null;
    const user = this.currentUser();
    if (!user) {
      this.clearProfileCache();
      return null;
    }

    try {
      const { data, error } = await this.supabaseClient
        .from('profiles')
        .select('id, username, avatar_url, xp')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data) {
        const profile: CachedProfile = {
          id: data.id || user.id,
          username: data.username,
          avatar_url: data.avatar_url,
          xp: data.xp
        };
        this.setProfile(profile);
        return profile;
      }
    } catch (err) {
      console.warn('AuthService: Failed to fetch profile from Supabase', err);
    }
    return this.userProfile();
  }

  /**
   * Initializes session retrieval and registers auth state change listener.
   */
  private async initAuth(): Promise<void> {
    if (!this.supabaseClient) return;

    try {
      // 1. Restore existing session if present
      const { data: { session } } = await this.supabaseClient.auth.getSession();
      this.session.set(session);
      const user = session?.user ?? null;
      this.currentUser.set(user);

      if (user) {
        const cached = this.loadCachedProfile();
        if (cached && cached.id === user.id) {
          this.userProfile.set(cached);
        } else {
          this.clearProfileCache();
        }
        // Background revalidation
        this.fetchProfile().catch(() => {});
      } else {
        this.clearProfileCache();
      }

      // 2. If OAuth returned code/state query parameters, clean them up from the URL bar
      if (typeof window !== 'undefined' && window.location.search.includes('code=')) {
        this.router.navigate([], { replaceUrl: true, queryParams: {} });
      }

      // 3. Listen to auth state transitions
      const { data: { subscription } } = this.supabaseClient.auth.onAuthStateChange(
        (_event, newSession) => {
          this.session.set(newSession);
          const newUser = newSession?.user ?? null;
          this.currentUser.set(newUser);
          if (newUser) {
            const c = this.loadCachedProfile();
            if (c && c.id === newUser.id) {
              this.userProfile.set(c);
            }
            this.fetchProfile().catch(() => {});
          } else {
            this.clearProfileCache();
          }
          this.isLoading.set(false);
        }
      );
      this.authSubscription = subscription;
    } catch (err) {
      console.error('AuthService: Failed to restore session', err);
    } finally {
      this.isLoading.set(false);
    }
  }

  /**
   * Ensures initial session check has completed before evaluating route guards.
   */
  async waitForAuthReady(): Promise<boolean> {
    if (!this.isLoading()) {
      return this.isAuthenticated();
    }
    if (this.supabaseClient) {
      try {
        const { data: { session } } = await this.supabaseClient.auth.getSession();
        this.session.set(session);
        this.currentUser.set(session?.user ?? null);
      } catch (err) {
        console.error('AuthService: waitForAuthReady error', err);
      } finally {
        this.isLoading.set(false);
      }
    }
    return this.isAuthenticated();
  }

  /**
   * Generates a random raw nonce and its SHA-256 hex digest for Google GIS + Supabase verification.
   */
  async generateGoogleNonce(): Promise<{ rawNonce: string; hashedNonce: string }> {
    const rawNonce =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const encoded = new TextEncoder().encode(rawNonce);
    const hashBuffer = await crypto.subtle.digest('SHA-256', encoded);
    const hashedNonce = Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    return { rawNonce, hashedNonce };
  }

  /**
   * Loads Google Identity Services (gsi/client) if running in a browser.
   */
  private loadGoogleIdentityApi(timeoutMs = 4000): Promise<GoogleAccountsIdApi | null> {
    if (!isPlatformBrowser(this.platformId) || typeof window === 'undefined' || typeof document === 'undefined') {
      return Promise.resolve(null);
    }

    const existing = (window as unknown as { google?: { accounts?: { id?: GoogleAccountsIdApi } } }).google?.accounts?.id;
    if (existing) {
      return Promise.resolve(existing);
    }

    if (this.googleScriptPromise) {
      return this.googleScriptPromise;
    }

    this.googleScriptPromise = new Promise<GoogleAccountsIdApi | null>((resolve) => {
      const start = Date.now();
      let scriptEl = document.querySelector<HTMLScriptElement>('script[src*="accounts.google.com/gsi/client"]');
      let settled = false;

      const finish = (api: GoogleAccountsIdApi | null) => {
        if (settled) return;
        settled = true;
        resolve(api);
      };

      const checkReady = () => {
        const api = (window as unknown as { google?: { accounts?: { id?: GoogleAccountsIdApi } } }).google?.accounts?.id;
        if (api) {
          finish(api);
          return true;
        }
        return false;
      };

      if (!scriptEl) {
        scriptEl = document.createElement('script');
        scriptEl.src = 'https://accounts.google.com/gsi/client';
        scriptEl.async = true;
        scriptEl.defer = true;
        document.head.appendChild(scriptEl);
      }

      scriptEl.addEventListener('error', () => finish(null), { once: true });

      const poll = () => {
        if (settled) return;
        if (checkReady()) return;
        if (Date.now() - start >= timeoutMs) {
          finish(null);
          return;
        }
        setTimeout(poll, 50);
      };

      poll();
    });

    return this.googleScriptPromise;
  }

  /**
   * Exchanges a Google ID token + raw nonce for a verified Supabase session without redirecting through supabase.co.
   */
  async signInWithGoogleIdToken(idToken: string, rawNonce?: string): Promise<void> {
    if (!this.supabaseClient) {
      throw new Error('Supabase client is not available');
    }

    const { data, error } = await this.supabaseClient.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      ...(rawNonce ? { nonce: rawNonce } : {}),
    });

    if (error) {
      console.error('AuthService: Google ID token sign-in failed', error.message);
      throw error;
    }

    this.session.set(data.session ?? null);
    this.currentUser.set(data.user ?? null);
    if (data.user) {
      await this.fetchProfile().catch(() => null);
    }
  }

  /**
   * Renders Google's official Identity Services Sign-In button inside `container`,
   * keeping the consent flow on the app's own domain via `signInWithIdToken`.
   */
  async mountGoogleSignInButton(
    container: HTMLElement,
    options: GoogleSignInButtonOptions = {}
  ): Promise<boolean> {
    if (
      !isPlatformBrowser(this.platformId) ||
      !this.supabaseClient ||
      !environment.googleClientId ||
      typeof crypto === 'undefined' ||
      !crypto.subtle
    ) {
      return false;
    }

    const gis = await this.loadGoogleIdentityApi();
    if (!gis) {
      return false;
    }

    let currentNonce = await this.generateGoogleNonce();

    const handleCredentialResponse = (response: GoogleCredentialResponse) => {
      void this.ngZone.run(async () => {
        if (!response?.credential) {
          options.onError?.('Google Sign-In did not return a credential.');
          return;
        }

        options.onStart?.();
        try {
          await this.signInWithGoogleIdToken(response.credential, currentNonce.rawNonce);
          options.onSuccess?.();
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Failed to sign in with Google';
          options.onError?.(msg);
        } finally {
          // Prepare a fresh nonce if the user signs out and retries later
          currentNonce = await this.generateGoogleNonce();
          gis.initialize({
            client_id: environment.googleClientId,
            nonce: currentNonce.hashedNonce,
            use_fedcm_for_prompt: true,
            callback: handleCredentialResponse,
          });
        }
      });
    };

    gis.initialize({
      client_id: environment.googleClientId,
      nonce: currentNonce.hashedNonce,
      use_fedcm_for_prompt: true,
      callback: handleCredentialResponse,
    });

    container.innerHTML = '';
    gis.renderButton(container, {
      type: 'standard',
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      text: 'continue_with',
      logo_alignment: 'left',
      width: options.width ?? 300,
    });

    return container.childElementCount > 0;
  }

  /**
   * Fallback Google OAuth redirect flow via Supabase (used only if Google Identity Services is blocked).
   */
  async signInWithGoogle(redirectTo?: string): Promise<void> {
    if (!this.supabaseClient) {
      throw new Error('Supabase client is not available');
    }

    const callbackUrl = redirectTo || (typeof window !== 'undefined' ? window.location.origin : 'http://localhost:4200');

    const { error } = await this.supabaseClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: callbackUrl
      }
    });

    if (error) {
      console.error('AuthService: Google Sign-In failed', error.message);
      throw error;
    }
  }

  /**
   * Signs the user out and clears local session state.
   */
  async signOut(): Promise<void> {
    try {
      if (this.supabaseClient) {
        const { error } = await this.supabaseClient.auth.signOut();
        if (error) {
          console.error('AuthService: Sign-Out failed', error.message);
          throw error;
        }
      }
    } finally {
      if (isPlatformBrowser(this.platformId) && typeof window !== 'undefined') {
        const gis = (window as unknown as { google?: { accounts?: { id?: GoogleAccountsIdApi } } }).google?.accounts?.id;
        gis?.disableAutoSelect?.();
      }
      this.session.set(null);
      this.currentUser.set(null);
      this.clearProfileCache();
    }
  }

  /**
   * Returns the underlying SupabaseClient instance (if needed for database queries).
   */
  get client(): SupabaseClient | null {
    return this.supabaseClient;
  }

  ngOnDestroy(): void {
    if (this.authSubscription) {
      this.authSubscription.unsubscribe();
      this.authSubscription = null;
    }
  }
}
