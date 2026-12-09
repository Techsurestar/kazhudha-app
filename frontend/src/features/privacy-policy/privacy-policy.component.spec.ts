import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  PrivacyPolicyComponent,
  PRIVACY_EFFECTIVE_DATE,
  PRIVACY_SECTIONS,
} from './privacy-policy.component';

describe('PrivacyPolicyComponent', () => {
  let component: PrivacyPolicyComponent;
  let fixture: ComponentFixture<PrivacyPolicyComponent>;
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
      imports: [PrivacyPolicyComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PrivacyPolicyComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, effective date, quick navigation, and all privacy sections', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Privacy Policy');
    expect(el.textContent).toContain(`Effective ${PRIVACY_EFFECTIVE_DATE}`);
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();
    expect(el.querySelector('nav[aria-label="Privacy policy sections"]')).not.toBeNull();

    for (const section of PRIVACY_SECTIONS) {
      expect(el.textContent).toContain(`${section.number}. ${section.title}`);
      expect(el.querySelector(`#${section.id}`)).not.toBeNull();
    }

    expect(el.textContent).toContain('Google AdSense');
    expect(el.querySelector('a[href="https://www.google.com/settings/ads"]')).not.toBeNull();
    expect(el.textContent).toContain('support@kazhudhaclub.com');
  });

  it('should set SEO page title and meta description on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('Privacy Policy — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Privacy Policy for Kazhudha Club');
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

  it('should smoothly scroll to a section when scrollToSection is called', () => {
    const targetEl = fixture.nativeElement.querySelector('#cookies-and-adsense') as HTMLElement;
    expect(targetEl).not.toBeNull();
    const scrollSpy = vi.fn();
    targetEl.scrollIntoView = scrollSpy;

    component.scrollToSection('cookies-and-adsense');

    expect(scrollSpy).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });
});
