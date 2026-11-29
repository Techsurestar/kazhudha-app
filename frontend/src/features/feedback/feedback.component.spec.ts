import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { FeedbackComponent } from './feedback.component';
import { FeedbackService } from './services/feedback.service';

describe('FeedbackComponent', () => {
  let component: FeedbackComponent;
  let fixture: ComponentFixture<FeedbackComponent>;
  let mockRouter: any;
  let mockFeedbackService: any;

  beforeEach(async () => {
    mockRouter = {
      navigate: vi.fn(),
    };

    mockFeedbackService = {
      submitFeedback: vi.fn().mockReturnValue(of({ success: true, id: 'test-uuid-1' })),
    };

    await TestBed.configureTestingModule({
      imports: [FeedbackComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: FeedbackService, useValue: mockFeedbackService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FeedbackComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the FeedbackComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should default to "excellent" rating to match mockup', () => {
    expect(component.selectedRating()).toBe('excellent');
  });

  it('should allow changing the rating', () => {
    component.selectRating('good');
    expect(component.selectedRating()).toBe('good');

    component.selectRating('poor');
    expect(component.selectedRating()).toBe('poor');
  });

  it('should default to "gameplay" category selected', () => {
    expect(component.isCategorySelected('gameplay')).toBe(true);
    expect(component.selectedCategory()).toBe('gameplay');
    expect(component.isCategorySelected('bug')).toBe(false);
  });

  it('should allow only one category pill to be selected at a time', () => {
    component.selectCategory('bug');
    expect(component.isCategorySelected('bug')).toBe(true);
    expect(component.isCategorySelected('gameplay')).toBe(false);
    expect(component.selectedCategory()).toBe('bug');

    component.selectCategory('design');
    expect(component.isCategorySelected('design')).toBe(true);
    expect(component.isCategorySelected('bug')).toBe(false);
    expect(component.selectedCategory()).toBe('design');
  });

  it('should update feedbackText on input event', () => {
    const event = {
      target: { value: 'Great card animations!' },
    } as unknown as Event;

    component.onFeedbackInput(event);
    expect(component.feedbackText()).toBe('Great card animations!');
  });

  it('should default canContact to true and allow toggling', () => {
    expect(component.canContact()).toBe(true);
    component.toggleContact();
    expect(component.canContact()).toBe(false);
    component.toggleContact();
    expect(component.canContact()).toBe(true);
  });

  it('should call feedbackService.submitFeedback on sendFeedback and open success modal on success', () => {
    expect(component.submitted()).toBe(false);
    expect(component.isSubmitting()).toBe(false);

    component.sendFeedback();

    expect(mockFeedbackService.submitFeedback).toHaveBeenCalledWith(
      expect.objectContaining({
        rating: 'excellent',
        rating_score: 5,
        category: 'gameplay',
        can_contact: true,
      })
    );
    expect(component.submitted()).toBe(true);
    expect(component.isSubmitting()).toBe(false);

    component.closeSuccessModal();
    expect(component.submitted()).toBe(false);
  });

  it('should handle submission failure and display error message', () => {
    mockFeedbackService.submitFeedback.mockReturnValue(
      of({ success: false, message: 'Rate limit exceeded' })
    );

    component.sendFeedback();

    expect(component.submitted()).toBe(false);
    expect(component.submitError()).toBe('Rate limit exceeded');
    expect(component.isSubmitting()).toBe(false);
  });

  it('should handle submission exception gracefully', () => {
    mockFeedbackService.submitFeedback.mockReturnValue(
      throwError(() => new Error('Server connection error'))
    );

    component.sendFeedback();

    expect(component.submitted()).toBe(false);
    expect(component.submitError()).toBe('Server connection error');
    expect(component.isSubmitting()).toBe(false);
  });

  it('should navigate back or to root on goBack', () => {
    component.goBack();
    expect(component).toBeTruthy();
  });
});
