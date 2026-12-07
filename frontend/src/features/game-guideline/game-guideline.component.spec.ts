import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  GameGuidelineComponent,
  GUIDELINE_SECTIONS,
  CARD_RANK_GUIDELINES,
  SCORING_TIERS,
} from './game-guideline.component';

describe('GameGuidelineComponent', () => {
  let component: GameGuidelineComponent;
  let fixture: ComponentFixture<GameGuidelineComponent>;
  let mockLocation: { back: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockLocation = {
      back: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [GameGuidelineComponent],
      providers: [
        provideRouter([]),
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GameGuidelineComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, sections, card power hierarchy, Vettu rules, scoring tiers, CTAs, and footer links', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Game Guideline');
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();

    for (const section of GUIDELINE_SECTIONS) {
      expect(el.textContent).toContain(section.label);
      expect(el.querySelector(`#${section.id}`)).not.toBeNull();
    }

    expect(el.textContent).toContain('Ace of Spades');
    expect(el.textContent).toContain('52-card deck');
    expect(el.textContent).toContain('Vettu');
    expect(el.textContent).toContain('100 points or more');
    expect(CARD_RANK_GUIDELINES.length).toBe(13);

    const cardSvgs = Array.from(el.querySelectorAll('app-card suit-icon svg'));
    expect(cardSvgs.length).toBe((13 + 4 + 3) * 2);
    for (const svg of cardSvgs) {
      expect(svg.classList.contains('shrink-0')).toBe(true);
      const classAttr = svg.getAttribute('class') ?? '';
      expect(classAttr).toMatch(/\bw-\S+/);
      expect(classAttr).toMatch(/\bh-\S+/);
    }

    for (const tier of SCORING_TIERS) {
      expect(el.textContent).toContain(tier.placement);
      expect(el.textContent).toContain(tier.points);
    }

    expect(el.textContent).toContain('Play Now');
    expect(el.textContent).toContain('Interactive Tutorial');
    expect(el.querySelector('a[href="/about"]')).not.toBeNull();
    expect(el.querySelector('a[href="/contact"]')).not.toBeNull();
    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(el.querySelector('a[href="/terms"]')).not.toBeNull();
  });

  it('should set SEO page title and meta tags on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('Game Guideline — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Vettu');
    const robotsTag = metaService.getTag('name="robots"');
    expect(robotsTag?.content).toBe('index, follow');
  });

  it('should scroll smoothly to a rule section when section pill is clicked', () => {
    const targetEl = fixture.nativeElement.querySelector('#vettu') as HTMLElement;
    const scrollSpy = vi.fn();
    targetEl.scrollIntoView = scrollSpy;

    component.scrollToSection('vettu');

    expect(scrollSpy).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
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
