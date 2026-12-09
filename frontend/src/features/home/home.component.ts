import { Component, ElementRef, ViewChild, AfterViewInit, OnInit, OnDestroy, ChangeDetectionStrategy, PLATFORM_ID, Inject, signal, computed, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { GameplayIconComponent } from '../shared/icon/gameplay-icon.component';
import { HomeProfileMetaComponent } from './components/home-profile-meta/home-profile-meta.component';
import { BottomNavComponent } from '../shared/bottom-nav/bottom-nav.component';
import { ButtonComponent } from '../shared/button/button.component';
import { SpinnerComponent } from '../shared/spinner/spinner.component';
import { GoogleSignInButtonComponent } from '../shared/google-sign-in-button/google-sign-in-button.component';
import { AuthService } from '../../core/services/auth.service';

@Component({
  selector: 'app-home',
  standalone: true,
  imports: [CommonModule, RouterLink, GameplayIconComponent,
            HomeProfileMetaComponent, BottomNavComponent, ButtonComponent, SpinnerComponent, GoogleSignInButtonComponent ],
  templateUrl: './home.component.html',
  styleUrl: './home.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeComponent implements OnInit, AfterViewInit, OnDestroy {
  @ViewChild('heroCanvas') canvasRef!: ElementRef<HTMLCanvasElement>;

  readonly isSigningIn = signal<boolean>(false);
  readonly signInError = signal<string | null>(null);
  readonly isProfileLoading = signal<boolean>(false);
  private readonly forceReady = signal<boolean>(false);

  readonly authService = inject(AuthService);

  readonly isAuthLoading = computed<boolean>(() => {
    const auth = this.authService as unknown as { isLoading?: () => boolean };
    return typeof auth.isLoading === 'function' ? auth.isLoading() : false;
  });

  readonly isPageLoading = computed<boolean>(
    () => !this.forceReady() && (this.isAuthLoading() || this.isProfileLoading())
  );

  private gl: WebGLRenderingContext | null = null;
  private animationFrameId: number | null = null;
  private resizeListener: (() => void) | null = null;
  private observer: IntersectionObserver | null = null;
  private loadingTimeoutId: ReturnType<typeof setTimeout> | null = null;

  constructor(
    @Inject(PLATFORM_ID) private platformId: Object,
    private router: Router
  ) {}

  ngOnInit(): void {
    if (isPlatformBrowser(this.platformId) && this.isPageLoading()) {
      this.loadingTimeoutId = setTimeout(() => {
        this.forceReady.set(true);
      }, 5000);
    }
  }

  onProfileLoadingChange(loading: boolean): void {
    this.isProfileLoading.set(loading);
  }

  openProfile(): void {
    if (this.authService.isAuthenticated()) {
      this.router.navigate(['/profile']);
    } else {
      this.router.navigate(['/guest-profile']);
    }
  }

  setActiveTab(tab: 'home' | 'rules' | 'leaderboard' | 'profile'): void {
    if (tab === 'rules') {
      this.router.navigate(['/how-to-play']);
    } else if (tab === 'leaderboard') {
      this.router.navigate(['/leaderboard']);
    } else if (tab === 'profile') {
      this.openProfile();
    }
  }

  async continueWithGoogle(): Promise<void> {
    try {
      this.isSigningIn.set(true);
      this.signInError.set(null);
      await this.authService.signInWithGoogle();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to connect with Google';
      console.error('HomeComponent: Google Sign-In error', err);
      this.signInError.set(message);
    } finally {
      this.isSigningIn.set(false);
    }
  }

  ngAfterViewInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.initWebGL();
      this.initScrollObserver();
    }
  }

  ngOnDestroy() {
    if (isPlatformBrowser(this.platformId)) {
      if (this.animationFrameId) {
        cancelAnimationFrame(this.animationFrameId);
      }
      if (this.resizeListener) {
        window.removeEventListener('resize', this.resizeListener);
      }
      if (this.observer) {
        this.observer.disconnect();
      }
      if (this.loadingTimeoutId) {
        clearTimeout(this.loadingTimeoutId);
        this.loadingTimeoutId = null;
      }
    }
  }

  scrollToHowToPlay() {
    const section = document.getElementById('how-to-play');
    if (section) {
      section.scrollIntoView({ behavior: 'smooth' });
    }
  }

  private initScrollObserver() {
    if (typeof IntersectionObserver === 'undefined') return;
    const observerOptions = { threshold: 0.1 };
    this.observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('opacity-100', 'translate-y-0');
          entry.target.classList.remove('opacity-0', 'translate-y-10');
        }
      });
    }, observerOptions);

    document.querySelectorAll('section > div').forEach(el => {
      if (!el.classList.contains('animate-float')) {
        el.classList.add('transition-all', 'duration-1000', 'opacity-0', 'translate-y-10');
        this.observer?.observe(el);
      }
    });
  }

  private initWebGL() {
    const canvas = this.canvasRef?.nativeElement;
    if (!canvas) return;
    this.gl = canvas.getContext('webgl');
    if (!this.gl) return;

    const gl = this.gl;

    const vertexShaderSource = `
        attribute vec2 position;
        varying vec2 v_texCoord;
        void main() {
            v_texCoord = position * 0.5 + 0.5;
            gl_Position = vec4(position, 0.0, 1.0);
        }
    `;

    const fragmentShaderSource = `
        precision highp float;
        uniform float u_time;
        uniform vec2 u_resolution;
        varying vec2 v_texCoord;

        vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }
        float snoise(vec2 v){
          const vec4 C = vec4(0.211324865405187, 0.366025403784439,
                   -0.577350269189626, 0.024390243902439);
          vec2 i  = floor(v + dot(v, C.yy) );
          vec2 x0 = v -   i + dot(i, C.xx);
          vec2 i1;
          i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
          vec4 x12 = x0.xyxy + C.xxzz;
          x12.xy -= i1;
          i = mod(i, 289.0);
          vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
          + i.x + vec3(0.0, i1.x, 1.0 ));
          vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
            dot(x12.zw,x12.zw)), 0.0);
          m = m*m ;
          m = m*m ;
          vec3 x = 2.0 * fract(p * C.www) - 1.0;
          vec3 h = abs(x) - 0.5;
          vec3 ox = floor(x + 0.5);
          vec3 a0 = x - ox;
          m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
          vec3 g;
          g.x  = a0.x  * x0.x  + h.x  * x0.y;
          g.yz = a0.yz * x12.xz + h.yz * x12.yw;
          return 130.0 * dot(m, g);
        }

        void main() {
            vec2 uv = v_texCoord;
            vec2 center = vec2(0.5, 0.5);
            vec3 color = vec3(0.039, 0.239, 0.114); 
            float n = snoise(uv * 400.0) * 0.05;
            color += n;
            float dist = distance(uv, center);
            float spotlight = 1.0 - smoothstep(0.0, 0.8, dist);
            color *= spotlight * 1.5;
            float smoke = snoise(uv * 2.0 + u_time * 0.1) * 0.03;
            color += smoke;
            gl_FragColor = vec4(color, 1.0);
        }
    `;

    const createShader = (glContext: WebGLRenderingContext, type: number, source: string): WebGLShader | null => {
        const shader = glContext.createShader(type);
        if (!shader) return null;
        glContext.shaderSource(shader, source);
        glContext.compileShader(shader);
        return shader;
    };

    const program = gl.createProgram();
    if (!program) return;

    const vs = createShader(gl, gl.VERTEX_SHADER, vertexShaderSource);
    const fs = createShader(gl, gl.FRAGMENT_SHADER, fragmentShaderSource);
    if (!vs || !fs) return;

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.useProgram(program);

    const positionBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);

    const positionLocation = gl.getAttribLocation(program, 'position');
    gl.enableVertexAttribArray(positionLocation);
    gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0);

    const timeLocation = gl.getUniformLocation(program, 'u_time');
    const resolutionLocation = gl.getUniformLocation(program, 'u_resolution');

    const resize = () => {
        if (!gl || !canvas) return;
        canvas.width = canvas.clientWidth;
        canvas.height = canvas.clientHeight;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.uniform2f(resolutionLocation, canvas.width, canvas.height);
    };

    this.resizeListener = resize;
    window.addEventListener('resize', resize);
    resize();

    const render = (time: number) => {
        if (!gl) return;
        gl.uniform1f(timeLocation, time * 0.001);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        this.animationFrameId = requestAnimationFrame(render);
    };
    this.animationFrameId = requestAnimationFrame(render);
  }
}
