import { Component, input, output, inject, ChangeDetectionStrategy } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { ButtonComponent } from '../../shared/button/button.component';

@Component({
  selector: 'app-feedback-success-modal',
  standalone: true,
  imports: [CommonModule, ButtonComponent],
  templateUrl: './feedback-success-modal.component.html',
  styleUrls: ['./feedback-success-modal.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FeedbackSuccessModalComponent {
  private readonly router = inject(Router);

  // Controlled visibility input; defaults to true when routed standalone
  readonly isOpen = input<boolean>(true);

  // Modal events
  readonly close = output<void>();
  readonly backToHome = output<void>();

  onBack(): void {
    this.close.emit();
    if (this.isRoutedDirectly()) {
      if (typeof window !== 'undefined' && window.history.length > 1) {
        window.history.back();
      } else {
        this.router.navigate(['/feedback']);
      }
    }
  }

  onBackToHome(): void {
    this.backToHome.emit();
    this.router.navigate(['/']);
  }

  private isRoutedDirectly(): boolean {
    const url = this.router.url;
    return url.includes('feedback-received') || url.includes('feedback-success');
  }
}
