import { Component, ChangeDetectionStrategy, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ButtonComponent } from '../../shared/button/button.component';

@Component({
  selector: 'app-avatar-unlocked-modal',
  standalone: true,
  imports: [CommonModule, ButtonComponent],
  templateUrl: './avatar-unlocked-modal.component.html',
  styleUrls: ['./avatar-unlocked-modal.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AvatarUnlockedModalComponent {
  /** Controls modal visibility */
  readonly isOpen = input<boolean>(false);

  /** Unlocked avatar display name */
  readonly avatarName = input<string>('');

  /** Emitted when user dismisses the modal */
  readonly closed = output<void>();

  onContinue(): void {
    this.closed.emit();
  }
}
