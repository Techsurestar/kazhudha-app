import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { FeedbackSuccessModalComponent } from './feedback-success-modal.component';

describe('FeedbackSuccessModalComponent', () => {
  let component: FeedbackSuccessModalComponent;
  let fixture: ComponentFixture<FeedbackSuccessModalComponent>;
  let mockRouter: any;

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn(),
      url: '/feedback',
    };

    await TestBed.configureTestingModule({
      imports: [FeedbackSuccessModalComponent],
      providers: [{ provide: Router, useValue: mockRouter }],
    }).compileComponents();

    fixture = TestBed.createComponent(FeedbackSuccessModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the FeedbackSuccessModalComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should render modal content when isOpen is true', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('#feedback-received-title')?.textContent?.trim()).toBe('Feedback Received!');
    expect(el.textContent).toContain('Feedback Received!');
    expect(el.textContent).toContain('Thank you for helping make');
    expect(el.textContent).toContain('Back to Home');
  });

  it('should render the app-button component for Back to Home action', () => {
    const el = fixture.nativeElement as HTMLElement;
    const appButton = el.querySelector('app-button');
    expect(appButton).toBeTruthy();
    expect(appButton?.textContent).toContain('Back to Home');
  });

  it('should emit backToHome and navigate to root on onBackToHome', () => {
    let emitted = false;
    component.backToHome.subscribe(() => {
      emitted = true;
    });

    component.onBackToHome();
    expect(emitted).toBe(true);
    expect(mockRouter.navigate).toHaveBeenCalledWith(['/']);
  });

  it('should emit close on onBack', () => {
    let closed = false;
    component.close.subscribe(() => {
      closed = true;
    });

    component.onBack();
    expect(closed).toBe(true);
  });
});
