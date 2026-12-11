import { Service, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { Api } from '../api/api';
import { createBooking, listUpcomingBookings } from '../api/functions';
import type { Booking, BookingRequest } from '../api/models';
import { calendarSnapshot } from '../calendar/calendar-refresh';

@Service()
export class BookingsService {
  private readonly api = inject(Api);

  create(booking: BookingRequest): Observable<Booking> {
    return this.api.invoke(createBooking, { body: booking });
  }

  listUpcoming() {
    return this.api.invoke$Response(listUpcomingBookings).pipe(map(calendarSnapshot));
  }
}
