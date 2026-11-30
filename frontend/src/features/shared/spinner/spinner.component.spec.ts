import { describe, it, expect, beforeEach } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SpinnerComponent } from './spinner.component';

describe('SpinnerComponent', () => {
  let component: SpinnerComponent;
  let fixture: ComponentFixture<SpinnerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SpinnerComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(SpinnerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the SpinnerComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should have sensible default values', () => {
    expect(component.size()).toBe('md');
    expect(component.pixelSize()).toBe(24);
    expect(component.variant()).toBe('primary');
    expect(component.text()).toBeNull();
    expect(component.layout()).toBe('vertical');
    expect(component.strokeWidth()).toBe('normal');
    expect(component.strokeValue()).toBe(3);
    expect(component.overlay()).toBe(false);
    expect(component.fullScreen()).toBe(false);
    expect(component.ariaLabel()).toBe('Loading');
  });

  it('should compute correct pixel sizes for all presets and custom numbers', () => {
    fixture.componentRef.setInput('size', 'xs');
    expect(component.pixelSize()).toBe(14);

    fixture.componentRef.setInput('size', 'sm');
    expect(component.pixelSize()).toBe(18);

    fixture.componentRef.setInput('size', 'md');
    expect(component.pixelSize()).toBe(24);

    fixture.componentRef.setInput('size', 'lg');
    expect(component.pixelSize()).toBe(36);

    fixture.componentRef.setInput('size', 'xl');
    expect(component.pixelSize()).toBe(48);

    fixture.componentRef.setInput('size', 64);
    expect(component.pixelSize()).toBe(64);

    // Enforces minimum 10px
    fixture.componentRef.setInput('size', 4);
    expect(component.pixelSize()).toBe(10);
  });

  it('should apply size styles to the SVG element', () => {
    fixture.componentRef.setInput('size', 'lg');
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg.spinner-svg');
    expect(svg).toBeTruthy();
    expect(svg.style.width).toBe('36px');
    expect(svg.style.height).toBe('36px');
  });

  it('should apply correct variant CSS classes', () => {
    const variants: Array<any> = ['primary', 'secondary', 'accent', 'white', 'current', 'muted'];

    for (const v of variants) {
      fixture.componentRef.setInput('variant', v);
      fixture.detectChanges();
      const svg = fixture.nativeElement.querySelector('svg.spinner-svg');
      expect(svg.classList.contains(`spinner-variant-${v}`)).toBe(true);
    }
  });

  it('should compute stroke widths correctly', () => {
    fixture.componentRef.setInput('strokeWidth', 'thin');
    expect(component.strokeValue()).toBe(2);

    fixture.componentRef.setInput('strokeWidth', 'normal');
    expect(component.strokeValue()).toBe(3);

    fixture.componentRef.setInput('strokeWidth', 'thick');
    expect(component.strokeValue()).toBe(4);

    fixture.componentRef.setInput('strokeWidth', 5);
    expect(component.strokeValue()).toBe(5);
  });

  it('should render caption text when provided', () => {
    expect(fixture.nativeElement.querySelector('.spinner-caption')).toBeNull();

    fixture.componentRef.setInput('text', 'Loading rankings...');
    fixture.detectChanges();

    const caption = fixture.nativeElement.querySelector('.spinner-caption');
    expect(caption).toBeTruthy();
    expect(caption.textContent.trim()).toBe('Loading rankings...');
  });

  it('should apply vertical and horizontal layout classes when text is present', () => {
    fixture.componentRef.setInput('text', 'Please wait...');
    fixture.componentRef.setInput('layout', 'vertical');
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.spinner-container');
    expect(container.classList.contains('flex-col')).toBe(true);

    fixture.componentRef.setInput('layout', 'horizontal');
    fixture.detectChanges();

    expect(container.classList.contains('flex-row')).toBe(true);
  });

  it('should apply overlay classes when overlay input is true', () => {
    fixture.componentRef.setInput('overlay', true);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.spinner-container');
    expect(container.classList.contains('absolute')).toBe(true);
    expect(container.classList.contains('inset-0')).toBe(true);
    expect(container.classList.contains('z-20')).toBe(true);
  });

  it('should apply fullscreen classes when fullScreen input is true', () => {
    fixture.componentRef.setInput('fullScreen', true);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.spinner-container');
    expect(container.classList.contains('fixed')).toBe(true);
    expect(container.classList.contains('inset-0')).toBe(true);
    expect(container.classList.contains('z-50')).toBe(true);
  });

  it('should provide accessible attributes for screen readers', () => {
    fixture.componentRef.setInput('ariaLabel', 'Fetching match history');
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.spinner-container');
    expect(container.getAttribute('role')).toBe('status');
    expect(container.getAttribute('aria-label')).toBe('Fetching match history');

    const srOnly = fixture.nativeElement.querySelector('.sr-only');
    expect(srOnly).toBeTruthy();
    expect(srOnly.textContent.trim()).toBe('Fetching match history');
  });

  it('should include SVG elements with track and spinning arc path', () => {
    const track = fixture.nativeElement.querySelector('circle.spinner-track');
    const head = fixture.nativeElement.querySelector('path.spinner-head');

    expect(track).toBeTruthy();
    expect(track.getAttribute('stroke')).toBe('currentColor');
    expect(track.getAttribute('opacity')).toBe('0.2');

    expect(head).toBeTruthy();
    expect(head.getAttribute('stroke-linecap')).toBe('round');
    expect(head.getAttribute('d')).toContain('M12 2.5');
  });
});
