import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  AboutKazhudhaComponent,
  ABOUT_HIGHLIGHTS,
} from './about-kazhudha.component';

describe('AboutKazhudhaComponent', () => {
  let component: AboutKazhudhaComponent;
  let fixture: ComponentFixture<AboutKazhudhaComponent>;
  let mockLocation: { back: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockLocation = {
      back: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AboutKazhudhaComponent],
      providers: [
        provideRouter([]),
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AboutKazhudhaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, story, highlights, action buttons, and footer links', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('About Kazhudha');
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();
    expect(el.querySelector('img[alt="Kazhudha Club Mascot"]')).not.toBeNull();
    expect(el.textContent).toContain('Ditch the Card. Claim the Crown.');

    for (const item of ABOUT_HIGHLIGHTS) {
      expect(el.textContent).toContain(item.title);
    }

    expect(el.textContent).toContain('Play Now');
    expect(el.textContent).toContain('Learn How to Play');
    expect(el.querySelector('a[href="/contact"]')).not.toBeNull();
    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(el.querySelector('a[href="/terms"]')).not.toBeNull();
  });

  it('should set SEO page title and meta tags on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('About Kazhudha — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Kazhudha Club');
    const robotsTag = metaService.getTag('name="robots"');
    expect(robotsTag?.content).toBe('index, follow');
  });

  it('should navigate back or home when Back button is clicked', () => {
    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const backBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Back"]'
    ) as HTMLButtonElement;
    expect(backBtn).not.toBeNull();

    backBtn.click();

    const navigatedBack =
      mockLocation.back.mock.calls.length > 0 ||
      navSpy.mock.calls.some((args) => args[0]?.[0] === '/');
    expect(navigatedBack).toBe(true);
  });
});
