import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { CommonModule } from '@angular/common';

export type SpinnerSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
export type SpinnerVariant = 'primary' | 'secondary' | 'accent' | 'white' | 'current' | 'muted';
export type SpinnerLayout = 'vertical' | 'horizontal';
export type SpinnerStroke = 'thin' | 'normal' | 'thick' | number;

@Component({
  selector: 'app-spinner, app-loader',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './spinner.component.html',
  styleUrls: ['./spinner.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.block]': 'fullScreen() || overlay()',
    '[class.inline-flex]': '!fullScreen() && !overlay()',
    '[class.w-full]': 'overlay()',
    '[class.h-full]': 'overlay()'
  }
})
export class SpinnerComponent {
  /**
   * Size of the spinner.
   * Can be 'xs' (14px), 'sm' (18px), 'md' (24px, default), 'lg' (36px), 'xl' (48px), or a custom numeric pixel size.
   */
  readonly size = input<SpinnerSize>('md');

  /**
   * Color theme variant:
   * - 'primary': Kazhudha signature gold (#f5c518) with subtle glow
   * - 'accent': Casino emerald green (#10b981)
   * - 'secondary': Icy cyan/blue (#38bdf8)
   * - 'white': Crisp solid white (#ffffff)
   * - 'current': Inherits currentColor from parent container (ideal for buttons and badges)
   * - 'muted': Subtle slate gray (#94a3b8)
   */
  readonly variant = input<SpinnerVariant>('primary');

  /** Optional caption text displayed alongside or below the spinner (e.g. "Loading rankings...") */
  readonly text = input<string | null>(null);

  /** Layout alignment when text is provided: 'vertical' (stacked) or 'horizontal' (side-by-side) */
  readonly layout = input<SpinnerLayout>('vertical');

  /** Stroke thickness of the spinner arc: 'thin' (2px), 'normal' (3px), 'thick' (4px), or a numeric value */
  readonly strokeWidth = input<SpinnerStroke>('normal');

  /** Whether the spinner behaves as a semi-transparent overlay covering its relative parent */
  readonly overlay = input<boolean>(false);

  /** Whether the spinner behaves as a fullscreen modal backdrop overlay */
  readonly fullScreen = input<boolean>(false);

  /** Screen-reader accessible label (defaults to 'Loading') */
  readonly ariaLabel = input<string>('Loading');

  /** Computes pixel width & height from the size input */
  readonly pixelSize = computed<number>(() => {
    const s = this.size();
    if (typeof s === 'number') {
      return Math.max(10, s);
    }
    switch (s) {
      case 'xs': return 14;
      case 'sm': return 18;
      case 'md': return 24;
      case 'lg': return 36;
      case 'xl': return 48;
      default: return 24;
    }
  });

  /** Computes numeric stroke width */
  readonly strokeValue = computed<number>(() => {
    const sw = this.strokeWidth();
    if (typeof sw === 'number') {
      return Math.max(1, sw);
    }
    switch (sw) {
      case 'thin': return 2;
      case 'normal': return 3;
      case 'thick': return 4;
      default: return 3;
    }
  });

  /** Computes CSS class corresponding to variant */
  readonly variantClass = computed<string>(() => `spinner-variant-${this.variant()}`);

  /** Computes container layout classes */
  readonly containerClasses = computed<string>(() => {
    const classes: string[] = ['spinner-container'];

    if (this.fullScreen()) {
      classes.push('fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 animate-fade-in');
    } else if (this.overlay()) {
      classes.push('absolute inset-0 z-20 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-2 rounded-inherit animate-fade-in');
    } else {
      classes.push('inline-flex items-center justify-center');
    }

    if (this.text()) {
      classes.push(this.layout() === 'horizontal' ? 'flex-row space-x-2.5' : 'flex-col space-y-2');
    }

    return classes.join(' ');
  });

  /** Computes typography sizing classes for caption text */
  readonly textClasses = computed<string>(() => {
    const s = this.size();
    const base = 'spinner-caption font-medium text-center';

    if (s === 'xs') return `${base} text-xs text-slate-300`;
    if (s === 'sm') return `${base} text-xs text-slate-300`;
    if (s === 'md') return `${base} text-sm text-slate-300`;
    if (s === 'lg') return `${base} text-base text-slate-200`;
    if (s === 'xl') return `${base} text-lg text-slate-100 font-semibold`;
    return `${base} text-sm text-slate-300`;
  });
}
