import { Component, signal, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { FeedbackSuccessModalComponent } from './feedback-success-modal/feedback-success-modal.component';
import { SpinnerComponent } from '../shared/spinner/spinner.component';
import { FeedbackService, FeedbackRating, FeedbackPayload } from './services/feedback.service';

export type RatingId = FeedbackRating;

export interface FeedbackRatingItem {
  id: RatingId;
  label: string;
  iconUrl: string;
}

export interface FeedbackCategoryItem {
  id: string;
  label: string;
  iconUrl: string;
}

@Component({
  selector: 'app-feedback',
  standalone: true,
  imports: [CommonModule, FeedbackSuccessModalComponent, SpinnerComponent],
  templateUrl: './feedback.component.html',
  styleUrls: ['./feedback.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedbackComponent {
  private readonly router = inject(Router);
  private readonly feedbackService = inject(FeedbackService);

  // Available rating options
  readonly ratings: FeedbackRatingItem[] = [
    { id: 'poor', label: 'Poor', iconUrl: '/assets/rating_poor.webp' },
    { id: 'fair', label: 'Fair', iconUrl: '/assets/rating_fair.webp' },
    { id: 'okay', label: 'Okay', iconUrl: '/assets/rating_okay.webp' },
    { id: 'good', label: 'Good', iconUrl: '/assets/rating_good.webp' },
    { id: 'excellent', label: 'Excellent', iconUrl: '/assets/rating_excellent.webp' },
  ];

  // Available categories organized in two stable rows matching the mockup layout
  readonly row1Categories: FeedbackCategoryItem[] = [
    { id: 'gameplay', label: 'Gameplay', iconUrl: '/assets/category_gameplay.webp' },
    { id: 'design', label: 'Design / UI', iconUrl: '/assets/category_design.webp' },
    { id: 'performance', label: 'Performance', iconUrl: '/assets/category_performance.webp' },
  ];

  readonly row2Categories: FeedbackCategoryItem[] = [
    { id: 'features', label: 'Features', iconUrl: '/assets/category_features.webp' },
    { id: 'bug', label: 'Issue / Bug', iconUrl: '/assets/category_bug.webp' },
    { id: 'suggestion', label: 'Suggestion', iconUrl: '/assets/category_suggestion.webp' },
    { id: 'other', label: 'Other', iconUrl: '/assets/category_other.webp' },
  ];

  readonly categories: FeedbackCategoryItem[] = [
    ...this.row1Categories,
    ...this.row2Categories,
  ];

  // Reactive state
  readonly selectedRating = signal<RatingId>('excellent');
  readonly selectedCategory = signal<string>('gameplay');
  readonly feedbackText = signal<string>('');
  readonly canContact = signal<boolean>(true);
  readonly submitted = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly submitError = signal<string | null>(null);

  // Actions
  selectRating(rating: RatingId): void {
    this.selectedRating.set(rating);
  }

  isCategorySelected(id: string): boolean {
    return this.selectedCategory() === id;
  }

  selectCategory(id: string): void {
    // Only one category pill can be selected at a time
    this.selectedCategory.set(id);
  }

  toggleCategory(id: string): void {
    this.selectCategory(id);
  }

  onFeedbackInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    if (target) {
      this.feedbackText.set(target.value);
    }
  }

  toggleContact(): void {
    this.canContact.update((val) => !val);
  }

  goBack(): void {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      window.history.back();
    } else {
      this.router.navigate(['/']);
    }
  }

  sendFeedback(): void {
    if (this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.submitError.set(null);

    const rating = this.selectedRating();
    const payload: FeedbackPayload = {
      rating,
      rating_score: FeedbackService.mapRatingToScore(rating),
      category: this.selectedCategory(),
      message: this.feedbackText() ? this.feedbackText().trim() : null,
      can_contact: this.canContact(),
    };

    this.feedbackService.submitFeedback(payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        if (res.success) {
          this.submitted.set(true);
        } else {
          this.submitError.set(res.message || 'Unable to submit feedback at this time. Please try again.');
        }
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.submitError.set(err?.message || 'Error communicating with feedback service. Please try again.');
      },
    });
  }

  closeSuccessModal(): void {
    this.submitted.set(false);
  }

  onBackToHome(): void {
    this.submitted.set(false);
    this.router.navigate(['/']);
  }

  resetSubmission(): void {
    this.submitted.set(false);
    this.submitError.set(null);
  }
}
