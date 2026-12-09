import {
  Component,
  ChangeDetectionStrategy,
  AfterViewInit,
  ElementRef,
  PLATFORM_ID,
  ViewChild,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { ButtonComponent } from '../button/button.component';

@Component({
  selector: 'app-google-sign-in-button',
  standalone: true,
  imports: [CommonModule, ButtonComponent],
  template: `
    <div class="w-full flex flex-col items-center">
      @if (isSigningIn()) {
        <app-button [loading]="true">
          <span>{{ loadingText() }}</span>
        </app-button>
      }

      <div
        #gisContainer
        class="w-full flex justify-center"
        [class.hidden]="!isGoogleButtonReady() || isSigningIn()">
      </div>

      @if (!isGoogleButtonReady() && !isSigningIn()) {
        <app-button (clicked)="onFallbackClick()" [loading]="isSigningIn()">
          <svg viewBox="0 0 48 48" width="22" height="22" class="flex-shrink-0" aria-hidden="true">
            <circle cx="24" cy="24" r="24" fill="#FFFFFF" />
            <g transform="matrix(0.55 0 0 0.55 10.8 10.8)">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
              <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
            </g>
          </svg>
          <span class="truncate">{{ label() }}</span>
        </app-button>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GoogleSignInButtonComponent implements AfterViewInit {
  @ViewChild('gisContainer') gisContainer?: ElementRef<HTMLDivElement>;

  private readonly authService = inject(AuthService, { optional: true });
  private readonly platformId = inject(PLATFORM_ID);

  readonly label = input<string>('Continue with Google');
  readonly loadingText = input<string>('Connecting to Google...');
  readonly width = input<number>(300);

  readonly signedIn = output<void>();
  readonly fallbackClick = output<void>();
  readonly signInError = output<string>();

  readonly isGoogleButtonReady = signal<boolean>(false);
  readonly isSigningIn = signal<boolean>(false);

  async ngAfterViewInit(): Promise<void> {
    if (!isPlatformBrowser(this.platformId)) return;

    const container = this.gisContainer?.nativeElement;
    const auth = this.authService as unknown as {
      mountGoogleSignInButton?: (
        el: HTMLElement,
        opts: {
          width?: number;
          onStart?: () => void;
          onSuccess?: () => void;
          onError?: (msg: string) => void;
        }
      ) => Promise<boolean>;
    } | null;

    if (!container || typeof auth?.mountGoogleSignInButton !== 'function') {
      return;
    }

    try {
      const mounted = await auth.mountGoogleSignInButton(container, {
        width: this.width(),
        onStart: () => {
          this.isSigningIn.set(true);
        },
        onSuccess: () => {
          this.isSigningIn.set(false);
          this.signedIn.emit();
        },
        onError: (message: string) => {
          this.isSigningIn.set(false);
          this.signInError.emit(message);
        },
      });
      this.isGoogleButtonReady.set(mounted);
    } catch {
      this.isGoogleButtonReady.set(false);
    }
  }

  async onFallbackClick(): Promise<void> {
    this.fallbackClick.emit();
    if (!this.authService || typeof this.authService.signInWithGoogle !== 'function') {
      return;
    }

    try {
      this.isSigningIn.set(true);
      await this.authService.signInWithGoogle();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to connect with Google';
      this.signInError.emit(message);
    } finally {
      this.isSigningIn.set(false);
    }
  }
}
