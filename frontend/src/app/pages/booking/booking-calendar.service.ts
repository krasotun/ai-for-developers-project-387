import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, DestroyRef, computed, inject, linkedSignal, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import type {
  Booking as BookingResult,
  InvalidStartError,
  Slot,
  SlotTakenError,
} from '../../api/models';
import { BookingsService } from '../../bookings/bookings.service';
import { refreshCalendar } from '../../calendar/calendar-refresh';
import { MeetingTypesService } from '../../meeting-types/meeting-types.service';
import { calendarDates, slotsOnDate } from './calendar-dates';

@Injectable()
export class BookingCalendarService {
  private readonly meetingTypes = inject(MeetingTypesService);
  private readonly bookings = inject(BookingsService);
  private readonly destroyRef = inject(DestroyRef);

  readonly catalog = rxResource({ stream: () => this.meetingTypes.list() });
  readonly meetingTypeId = signal<string | undefined>(undefined);
  readonly window = rxResource({
    params: this.meetingTypeId,
    stream: ({ params: id }) => this.meetingTypes.slots(id),
  });
  readonly slotWindow = computed(() =>
    this.window.hasValue() ? this.window.value().data : undefined,
  );
  readonly dates = computed(() => {
    const window = this.slotWindow();
    return window ? calendarDates(window.fromDate, window.throughDate) : [];
  });
  readonly date = linkedSignal<string[], string | undefined>({
    source: this.dates,
    computation: (dates, previous) => {
      const selected = previous?.value;
      return selected && dates.includes(selected) ? selected : dates[0];
    },
  });
  readonly slots = computed(() => slotsOnDate(this.slotWindow()?.slots ?? [], this.date()));
  readonly startsAt = linkedSignal<Slot[], string | undefined>({
    source: this.slots,
    computation: (slots, previous) => {
      const selected = previous?.value;
      return slots.some((slot) => slot.startsAt === selected) ? selected : undefined;
    },
  });

  readonly saving = signal(false);
  readonly confirmed = signal<BookingResult | null>(null);
  readonly confirmationError = signal<string | null>(null);

  constructor() {
    // A refresh started during confirmation could return availability from before the write.
    refreshCalendar(this.window, () => !this.saving());
  }

  selectType(id: string): void {
    this.clearFeedback();
    this.startsAt.set(undefined);
    this.meetingTypeId.set(id);
  }

  selectDate(date: string): void {
    this.clearFeedback();
    this.date.set(date);
  }

  selectSlot(startsAt: string): void {
    this.clearFeedback();
    this.startsAt.set(startsAt);
  }

  confirm(): void {
    const meetingTypeId = this.meetingTypeId();
    const startsAt = this.startsAt();
    if (this.saving() || this.window.isLoading() || !meetingTypeId || !startsAt) {
      return;
    }

    this.clearFeedback();
    this.saving.set(true);
    this.bookings
      .create({ meetingTypeId, startsAt })
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.saving.set(false)),
      )
      .subscribe({
        next: (booking) => {
          this.confirmed.set(booking);
          this.reloadSlots();
        },
        error: (response: unknown) => {
          const message = confirmationErrorKey(response);
          this.confirmationError.set(message);
          if (message === 'booking.slotTaken' || message === 'booking.invalidStart') {
            this.reloadSlots();
          }
        },
      });
  }

  private clearFeedback(): void {
    this.confirmed.set(null);
    this.confirmationError.set(null);
  }

  private reloadSlots(): void {
    this.startsAt.set(undefined);
    this.window.reload();
  }
}

function confirmationErrorKey(response: unknown): string {
  if (response instanceof HttpErrorResponse) {
    switch ((response.error as InvalidStartError | SlotTakenError | null)?.code) {
      case 'slot_taken':
        return 'booking.slotTaken';
      case 'invalid_start':
        return 'booking.invalidStart';
    }
  }
  return 'booking.confirmationFailed';
}
