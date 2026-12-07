import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { FaqComponent, FAQ_CATEGORIES, FAQ_ITEMS } from './faq.component';

describe('FaqComponent', () => {
  let component: FaqComponent;
  let fixture: ComponentFixture<FaqComponent>;
  let mockLocation: { back: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockLocation = {
      back: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [FaqComponent],
      providers: [
        provideRouter([]),
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FaqComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, category tabs, FAQ questions, CTAs, and footer links', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain(
      'Frequently Asked Questions'
    );
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();

    for (const cat of FAQ_CATEGORIES) {
      expect(el.textContent).toContain(cat.label);
    }

    for (const item of FAQ_ITEMS) {
      expect(el.textContent).toContain(item.question);
      expect(el.textContent).toContain(item.answer);
    }

    expect(el.textContent).toContain('Play Now');
    expect(el.textContent).toContain('Read Game Guideline');
    expect(el.querySelector('a[href="/about"]')).not.toBeNull();
    expect(el.querySelector('a[href="/contact"]')).not.toBeNull();
    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(el.querySelector('a[href="/terms"]')).not.toBeNull();
  });

  it('should set SEO page title and meta tags on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('FAQ — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Kazhudha Club');
    const robotsTag = metaService.getTag('name="robots"');
    expect(robotsTag?.content).toBe('index, follow');
  });

  it('should filter FAQ items by category and toggle accordions', () => {
    component.selectCategory('account');
    fixture.detectChanges();

    const accountItems = FAQ_ITEMS.filter((i) => i.category === 'account');
    expect(component.filteredFaqs().length).toBe(accountItems.length);
    expect(
      fixture.nativeElement.querySelectorAll('article.faq-card').length
    ).toBe(accountItems.length);

    const firstAccount = accountItems[0];
    expect(component.isOpen(firstAccount.id)).toBe(false);
    component.toggleItem(firstAccount.id);
    expect(component.isOpen(firstAccount.id)).toBe(true);

    component.toggleAllVisible();
    expect(component.allVisibleOpen()).toBe(true);
    component.toggleAllVisible();
    expect(component.allVisibleOpen()).toBe(false);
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
