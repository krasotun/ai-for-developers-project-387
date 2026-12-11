import { Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { BookingsService } from '../../../bookings/bookings.service';
import { refreshCalendar } from '../../../calendar/calendar-refresh';
import { moscowIsoDate, moscowIsoTime } from '../../../calendar/moscow-iso';

@Component({
  selector: 'app-upcoming-bookings',
  imports: [TranslatePipe],
  templateUrl: './upcoming-bookings.html',
})
export class UpcomingBookings {
  private readonly bookings = inject(BookingsService);

  protected readonly upcoming = rxResource({ stream: () => this.bookings.listUpcoming() });
  protected readonly date = moscowIsoDate;
  protected readonly time = moscowIsoTime;

  constructor() {
    refreshCalendar(this.upcoming);
  }
}
