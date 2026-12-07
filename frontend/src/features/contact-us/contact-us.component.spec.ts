import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Location } from '@angular/common';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  ContactUsComponent,
  CONTACT_TOPICS,
  SUPPORT_EMAIL,
} from './contact-us.component';

describe('ContactUsComponent', () => {
  let component: ContactUsComponent;
  let fixture: ComponentFixture<ContactUsComponent>;
  let mockLocation: { back: ReturnType<typeof vi.fn> };

  beforeEach(async () => {
    mockLocation = {
      back: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ContactUsComponent],
      providers: [
        provideRouter([]),
        { provide: Location, useValue: mockLocation },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ContactUsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should render header, support email, feedback CTA, topics, and legal links', () => {
    const el: HTMLElement = fixture.nativeElement;

    expect(el.querySelector('h1')?.textContent).toContain('Contact Us');
    expect(el.querySelector('img[alt="Kazhudha Club"]')).not.toBeNull();

    const mailLink = el.querySelector(`a[href="mailto:${SUPPORT_EMAIL}"]`);
    expect(mailLink).not.toBeNull();
    expect(mailLink?.textContent).toContain(SUPPORT_EMAIL);

    expect(el.textContent).toContain('Open Share Feedback Form');
    expect(el.querySelector('a[href="/privacy"]')).not.toBeNull();
    expect(el.querySelector('a[href="/terms"]')).not.toBeNull();

    for (const topic of CONTACT_TOPICS) {
      expect(el.textContent).toContain(topic.title);
    }
  });

  it('should set SEO page title and meta tags on init', () => {
    const titleService = TestBed.inject(Title);
    const metaService = TestBed.inject(Meta);

    expect(titleService.getTitle()).toBe('Contact Us — Kazhudha Club');
    const descriptionTag = metaService.getTag('name="description"');
    expect(descriptionTag?.content).toContain('Contact the Kazhudha Club support team');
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
