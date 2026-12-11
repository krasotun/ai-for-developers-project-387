import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonDirective } from 'primeng/button';
import { moscowIsoTime } from '../../calendar/moscow-iso';
import { BookingCalendarService } from './booking-calendar.service';

@Component({
  selector: 'app-booking-slots',
  imports: [ButtonDirective, TranslatePipe],
  templateUrl: './booking-slots.html',
  styleUrl: './booking-slots.scss',
})
export class BookingSlots {
  protected readonly calendar = inject(BookingCalendarService);
  protected readonly time = moscowIsoTime;
}
