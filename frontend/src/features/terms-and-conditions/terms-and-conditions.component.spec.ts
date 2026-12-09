import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  TermsAndConditionsComponent,
  TERMS_EFFECTIVE_DATE,
  TERMS_SECTIONS,
} from './terms-and-conditions.component';

describe('TermsAndConditionsComponent', () => {
  let component: TermsAndConditionsComponent;
  let fixture: ComponentFixture<TermsAndConditionsComponent>;
  let mockRouter: { navigate: ReturnType<typeof vi.fn> };
  let mockLocation: { back: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn().mockResolvedValue(true),
    };
    mockLocation = {
      back: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [TermsAndConditionsComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TermsAndConditionsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, effective date, quick navigation, and all legal sections', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Terms & Conditions');
    expect(el.textContent).toContain(`Effective ${TERMS_EFFECTIVE_DATE}`);
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();
    expect(el.querySelector('nav[aria-label="Terms sections"]')).not.toBeNull();

    for (const section of TERMS_SECTIONS) {
      expect(el.textContent).toContain(`${section.number}. ${section.title}`);
      expect(el.querySelector(`#${section.id}`)).not.toBeNull();
    }

    expect(el.textContent).toContain('not a gambling platform');
    expect(el.textContent).toContain('support@kazhudhaclub.com');
  });

  it('should set SEO page title and meta description on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('Terms & Conditions — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Terms and Conditions for Kazhudha Club');
    const robotsTag = metaService.getTag('name="robots"');
    expect(robotsTag?.content).toBe('index, follow');
  });

  it('should navigate back or home when Back button is clicked', () => {
    const backBtn = fixture.nativeElement.querySelector(
      'button[aria-label="Back"]'
    ) as HTMLButtonElement;
    expect(backBtn).not.toBeNull();

    backBtn.click();

    const navigatedBack =
      mockLocation.back.mock.calls.length > 0 ||
      mockRouter.navigate.mock.calls.some((args) => args[0]?.[0] === '/');
    expect(navigatedBack).toBe(true);
  });

  it('should smoothly scroll to a section when quick-navigation button is clicked', () => {
    const targetEl = fixture.nativeElement.querySelector('#no-gambling') as HTMLElement;
    expect(targetEl).not.toBeNull();
    const scrollSpy = vi.fn();
    targetEl.scrollIntoView = scrollSpy;

    component.scrollToSection('no-gambling');

    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });
});
