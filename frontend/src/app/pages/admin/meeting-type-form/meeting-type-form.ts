import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormField, form, min, required } from '@angular/forms/signals';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonDirective } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Textarea } from 'primeng/textarea';
import { finalize } from 'rxjs';
import {
  ApiError,
  MeetingType,
  MeetingTypesService,
} from '../../../meeting-types/meeting-types.service';

const emptyMeetingType = (): MeetingType => ({
  id: '',
  name: '',
  description: '',
  durationMinutes: 30,
});

@Component({
  selector: 'app-meeting-type-form',
  imports: [ButtonDirective, FormField, InputText, Textarea, TranslatePipe],
  templateUrl: './meeting-type-form.html',
  styleUrl: './meeting-type-form.scss',
})
export class MeetingTypeForm {
  private readonly meetingTypes = inject(MeetingTypesService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly meetingType = signal<MeetingType>(emptyMeetingType());
  protected readonly meetingTypeForm = form(this.meetingType, (path) => {
    required(path.id);
    required(path.name);
    required(path.description);
    required(path.durationMinutes);
    min(path.durationMinutes, 1);
  });

  protected readonly saving = signal(false);
  protected readonly saved = signal<MeetingType | null>(null);
  protected readonly error = signal<string | null>(null);

  protected save(event: SubmitEvent): void {
    event.preventDefault();
    if (this.saving() || this.meetingTypeForm().invalid()) {
      return;
    }

    this.saving.set(true);
    this.saved.set(null);
    this.error.set(null);
    this.meetingTypes
      .create(this.meetingType())
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.saved.set(created);
          this.meetingType.set(emptyMeetingType());
        },
        error: (response: unknown) => this.error.set(errorKey(response)),
      });
  }
}

function errorKey(response: unknown): string {
  if (response instanceof HttpErrorResponse) {
    switch ((response.error as ApiError | null)?.code) {
      case 'meeting_type_exists':
        return 'admin.duplicate';
      case 'invalid_data':
        return 'admin.invalid';
    }
  }
  return 'admin.failed';
}
