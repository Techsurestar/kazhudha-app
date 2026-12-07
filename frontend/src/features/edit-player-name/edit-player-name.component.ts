import {
  Component,
  ChangeDetectionStrategy,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { resolveAvatarUrl } from '../../core/utils/avatar.util';
import { environment } from '../../environments/environment';
import { ButtonComponent } from '../shared/button/button.component';

export type NameUniquenessStatus = 'idle' | 'checking' | 'unique' | 'taken';

const USERNAME_PATTERN = /^[A-Za-z0-9_]+$/;

@Component({
  selector: 'app-edit-player-name',
  standalone: true,
  imports: [CommonModule, FormsModule, ButtonComponent],
  templateUrl: './edit-player-name.component.html',
  styleUrls: ['./edit-player-name.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class EditPlayerNameComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly http = inject(HttpClient, { optional: true });

  private readonly apiBaseUrl = environment.apiUrl
    ? environment.apiUrl.replace(/\/game\/?$/, '')
    : 'http://localhost:8080/api';

  /** Optional initial player name override */
  readonly initialName = input<string | undefined>(undefined);

  /** Optional avatar URL override */
  readonly avatarUrl = input<string | undefined>(undefined);

  /** Emitted when back arrow is clicked */
  readonly back = output<void>();

  /** Emitted when Cancel is clicked */
  readonly cancelled = output<void>();

  /** Emitted when player name is saved */
  readonly nameSaved = output<string>();

  /** Original persisted player name */
  readonly originalName = signal<string>('Player123');

  /** Editable input signal */
  readonly playerNameInput = signal<string>('Player123');

  /** Loaded avatar URL from profile/auth */
  private readonly loadedAvatarUrl = signal<string>('/avatar/avatar.webp');

  /** Whether user has edited the input since init */
  private hasUserEdited = false;

  /** Whether originalName has been confirmed from DB */
  private hasLoadedDbUsername = false;

  /** Uniqueness check status */
  readonly uniquenessStatus = signal<NameUniquenessStatus>('unique');

  /** Saving in-flight state */
  readonly isSaving = signal<boolean>(false);

  /** Error message when save or uniqueness fails */
  readonly saveError = signal<string | null>(null);

  private uniquenessTimer: ReturnType<typeof setTimeout> | null = null;
  private latestCheckToken = 0;

  /** Effective hero avatar URL */
  readonly effectiveAvatarUrl = computed<string>(() => {
    const override = this.avatarUrl();
    if (override && override.trim()) {
      return resolveAvatarUrl(override);
    }
    return resolveAvatarUrl(this.loadedAvatarUrl());
  });

  /** Trimmed candidate player name */
  readonly trimmedName = computed<string>(() => this.playerNameInput().trim());

  /** Character count shown in `N / 20` counter */
  readonly charCount = computed<number>(() => this.playerNameInput().length);

  /** Rule 1: 3 - 20 characters */
  readonly isLengthValid = computed<boolean>(() => {
    const len = this.trimmedName().length;
    return len >= 3 && len <= 20;
  });

  /** Rule 2: Letters, numbers, underscore (_) only */
  readonly isPatternValid = computed<boolean>(() => {
    const val = this.trimmedName();
    return val.length > 0 && USERNAME_PATTERN.test(val);
  });

  /** Rule 3: Unique status flag */
  readonly isUniqueValid = computed<boolean>(() => {
    return (
      this.isLengthValid() &&
      this.isPatternValid() &&
      this.uniquenessStatus() === 'unique'
    );
  });

  /** Combined form validity */
  readonly isFormValid = computed<boolean>(() => {
    return (
      this.isLengthValid() &&
      this.isPatternValid() &&
      this.uniquenessStatus() !== 'taken' &&
      this.uniquenessStatus() !== 'checking'
    );
  });

  async ngOnInit(): Promise<void> {
    this.seedInitialState();
    await this.loadProfileFromSupabase();
  }

  ngOnDestroy(): void {
    if (this.uniquenessTimer) {
      clearTimeout(this.uniquenessTimer);
      this.uniquenessTimer = null;
    }
  }

  private seedInitialState(): void {
    const inputName = this.initialName();
    const cachedName = this.authService?.userProfile()?.username;
    const authDisplayName = this.authService?.displayName?.();

    const resolvedName =
      (inputName && inputName.trim()) ||
      (cachedName && cachedName.trim()) ||
      (authDisplayName && authDisplayName !== 'Guest Player' ? authDisplayName.trim() : '') ||
      'Player123';

    this.originalName.set(resolvedName);
    this.playerNameInput.set(resolvedName);
    this.uniquenessStatus.set('unique');

    const cachedAvatar =
      this.avatarUrl() ||
      this.authService?.userProfile()?.avatar_url ||
      this.authService?.avatarUrl?.();

    if (cachedAvatar && cachedAvatar !== '/avatar/guest_avatar.webp') {
      this.loadedAvatarUrl.set(resolveAvatarUrl(cachedAvatar));
    }
  }

  async loadProfileFromSupabase(): Promise<void> {
    const client = this.authService?.client;
    if (!client) return;

    try {
      let user = this.authService?.currentUser();
      if (!user && this.authService && typeof (this.authService as any).waitForAuthReady === 'function') {
        await (this.authService as any).waitForAuthReady();
        user = this.authService.currentUser();
      }
      if (!user) return;

      const { data, error } = await client
        .from('profiles')
        .select('username, avatar_url')
        .eq('id', user.id)
        .maybeSingle();

      if (!error && data) {
        if (data.username && data.username.trim()) {
          const clean = data.username.trim();
          this.originalName.set(clean);
          this.hasLoadedDbUsername = true;
          if (!this.hasUserEdited && !this.initialName()) {
            this.playerNameInput.set(clean);
            this.uniquenessStatus.set('unique');
          }
        }
        if (data.avatar_url) {
          this.loadedAvatarUrl.set(resolveAvatarUrl(data.avatar_url));
        }
      }
    } catch (err) {
      console.warn('EditPlayerNameComponent: Failed to load profile from Supabase', err);
    }
  }

  onNameChange(value: string): void {
    this.hasUserEdited = true;
    this.playerNameInput.set(value);
    this.saveError.set(null);

    if (this.uniquenessTimer) {
      clearTimeout(this.uniquenessTimer);
      this.uniquenessTimer = null;
    }

    const trimmed = value.trim();
    if (trimmed.length < 3 || trimmed.length > 20 || !USERNAME_PATTERN.test(trimmed)) {
      this.uniquenessStatus.set('idle');
      return;
    }

    if (trimmed.toLowerCase() === this.originalName().trim().toLowerCase()) {
      this.uniquenessStatus.set('unique');
      return;
    }

    const client = this.authService?.client;
    if (!client) {
      this.uniquenessStatus.set('unique');
      return;
    }

    const token = ++this.latestCheckToken;
    this.uniquenessStatus.set('checking');
    this.uniquenessTimer = setTimeout(() => {
      void this.checkUsernameAvailability(trimmed, token);
    }, 250);
  }

  clearName(): void {
    this.onNameChange('');
  }

  private async checkUsernameAvailability(
    candidate: string,
    token: number
  ): Promise<boolean> {
    const client = this.authService?.client;
    if (!client) {
      if (token === this.latestCheckToken) {
        this.uniquenessStatus.set('unique');
      }
      return true;
    }

    try {
      const userId = this.authService?.currentUser()?.id;
      const escapedCandidate = candidate.replace(/[\\%_]/g, '\\$&');
      let query = client
        .from('profiles')
        .select('id')
        .ilike('username', escapedCandidate);

      if (userId) {
        query = query.neq('id', userId);
      }

      const { data, error } = await query.limit(1);

      if (token !== this.latestCheckToken) {
        return false;
      }

      if (error) {
        this.uniquenessStatus.set('unique');
        return true;
      }

      const isTaken = Array.isArray(data) && data.length > 0;
      this.uniquenessStatus.set(isTaken ? 'taken' : 'unique');
      if (isTaken) {
        this.saveError.set('This player name is already taken.');
      }
      return !isTaken;
    } catch {
      if (token === this.latestCheckToken) {
        this.uniquenessStatus.set('unique');
      }
      return true;
    }
  }

  async saveChanges(): Promise<void> {
    if (!this.isLengthValid() || !this.isPatternValid() || this.isSaving()) {
      return;
    }

    const trimmed = this.trimmedName();
    this.saveError.set(null);

    if (
      this.hasLoadedDbUsername &&
      trimmed === this.originalName().trim()
    ) {
      this.nameSaved.emit(trimmed);
      if (this.router) {
        await this.router.navigate(['/profile']);
      }
      return;
    }

    this.isSaving.set(true);

    try {
      const token = ++this.latestCheckToken;
      const available = await this.checkUsernameAvailability(trimmed, token);
      if (!available) {
        return;
      }

      let user = this.authService?.currentUser() ?? null;
      if (
        !user &&
        this.authService &&
        typeof (this.authService as any).waitForAuthReady === 'function'
      ) {
        await (this.authService as any).waitForAuthReady();
        user = this.authService.currentUser() ?? null;
      }

      const client = this.authService?.client ?? null;
      let savedUsername = trimmed;

      if (this.authService) {
        if (!user) {
          this.saveError.set('Please sign in to save your player name.');
          return;
        }

        const persisted = await this.persistUsernameToDb(user.id, trimmed, client);
        if (!persisted.success) {
          if (persisted.taken) {
            this.uniquenessStatus.set('taken');
          }
          this.saveError.set(
            persisted.errorMessage || 'Could not update player name. Please try again.'
          );
          return;
        }

        if (persisted.username) {
          savedUsername = persisted.username;
        }

        const existingProfile = this.authService.userProfile?.();
        if (typeof this.authService.setProfile === 'function') {
          this.authService.setProfile({
            ...(existingProfile || { id: user.id }),
            id: user.id,
            username: savedUsername,
          });
        }
      }

      this.originalName.set(savedUsername);
      this.hasLoadedDbUsername = true;
      this.nameSaved.emit(savedUsername);
      if (this.router) {
        await this.router.navigate(['/profile']);
      }
    } finally {
      this.isSaving.set(false);
    }
  }

  private async persistUsernameToDb(
    userId: string,
    username: string,
    client: any
  ): Promise<{
    success: boolean;
    username?: string;
    taken?: boolean;
    errorMessage?: string;
  }> {
    let directError: string | null = null;

    if (client) {
      try {
        const updateQuery = client
          .from('profiles')
          .update({
            username,
            updated_at: new Date().toISOString(),
          })
          .eq('id', userId);

        const hasSelect = typeof updateQuery?.select === 'function';
        const response = hasSelect
          ? await updateQuery.select('id, username').maybeSingle()
          : await updateQuery;

        const error = response?.error ?? null;
        const data = response?.data ?? null;

        if (error) {
          if (error.code === '23505') {
            return {
              success: false,
              taken: true,
              errorMessage: 'This player name is already taken.',
            };
          }
          directError = error.message || 'Could not update player name.';
        } else if (!hasSelect || data) {
          return {
            success: true,
            username: data?.username?.trim() || username,
          };
        } else {
          // 0 rows updated (e.g. RLS UPDATE policy missing); try backend service-role endpoint
          directError = 'Profile update did not modify any rows in database.';
        }
      } catch (err: any) {
        directError = err?.message || 'Could not update player name.';
      }
    }

    const backendResult = await this.persistUsernameViaBackend(username, client);
    if (backendResult.attempted) {
      return backendResult.result;
    }

    return {
      success: false,
      errorMessage: directError || 'Could not update player name. Please try again.',
    };
  }

  private async persistUsernameViaBackend(
    username: string,
    client: any
  ): Promise<{
    attempted: boolean;
    result: {
      success: boolean;
      username?: string;
      taken?: boolean;
      errorMessage?: string;
    };
  }> {
    if (!this.http) {
      return {
        attempted: false,
        result: { success: false },
      };
    }

    let accessToken: string | null =
      typeof this.authService?.session === 'function'
        ? this.authService.session()?.access_token ?? null
        : null;

    if (!accessToken && client?.auth && typeof client.auth.getSession === 'function') {
      try {
        const { data } = await client.auth.getSession();
        accessToken = data?.session?.access_token ?? null;
      } catch {
        accessToken = null;
      }
    }

    if (!accessToken) {
      return {
        attempted: false,
        result: { success: false },
      };
    }

    try {
      const response = await firstValueFrom(
        this.http.patch<{
          success: boolean;
          username?: string;
          code?: string;
          message?: string;
        }>(
          `${this.apiBaseUrl}/profile/username`,
          { username },
          { headers: { Authorization: `Bearer ${accessToken}` } }
        )
      );

      if (response?.success) {
        return {
          attempted: true,
          result: {
            success: true,
            username: response.username || username,
          },
        };
      }

      return {
        attempted: true,
        result: {
          success: false,
          taken: response?.code === 'USERNAME_TAKEN',
          errorMessage: response?.message || 'Could not update player name. Please try again.',
        },
      };
    } catch (httpErr: any) {
      const status = httpErr?.status;
      const errBody = httpErr?.error;
      const isTaken = status === 409 || errBody?.code === 'USERNAME_TAKEN';
      return {
        attempted: true,
        result: {
          success: false,
          taken: isTaken,
          errorMessage:
            errBody?.message ||
            (isTaken
              ? 'This player name is already taken.'
              : 'Could not update player name. Please try again.'),
        },
      };
    }
  }

  handleBack(): void {
    this.back.emit();
    if (this.router) {
      this.router.navigate(['/profile']);
    }
  }

  handleCancel(): void {
    this.cancelled.emit();
    if (this.router) {
      this.router.navigate(['/profile']);
    }
  }
}
