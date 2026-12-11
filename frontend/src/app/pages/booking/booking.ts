import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { moscowIsoDate, moscowIsoTime } from '../../calendar/moscow-iso';
import { BookingCalendarService } from './booking-calendar.service';
import { BookingCatalog } from './booking-catalog';
import { BookingSlots } from './booking-slots';

@Component({
  selector: 'app-booking',
  imports: [BookingCatalog, BookingSlots, TranslatePipe],
  providers: [BookingCalendarService],
  template: `
    <h1>{{ 'booking.title' | translate }}</h1>
    <app-booking-catalog />

    @if (calendar.confirmed(); as booking) {
      <p role="status">
        {{
          'booking.confirmed'
            | translate
              : {
                  name: booking.meetingTypeName,
                  date: date(booking.startsAt),
                  start: time(booking.startsAt),
                  end: time(booking.endsAt),
                }
        }}
      </p>
    }

    @if (calendar.confirmationError(); as error) {
      <p role="alert">{{ error | translate }}</p>
    }

    <app-booking-slots />
  `,
})
export class Booking {
  protected readonly calendar = inject(BookingCalendarService);
  protected readonly date = moscowIsoDate;
  protected readonly time = moscowIsoTime;
}
