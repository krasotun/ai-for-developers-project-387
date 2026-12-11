import { Component, inject } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { ButtonDirective } from 'primeng/button';
import { BookingCalendarService } from './booking-calendar.service';

@Component({
  selector: 'app-booking-catalog',
  imports: [ButtonDirective, TranslatePipe],
  templateUrl: './booking-catalog.html',
  styleUrl: './booking-catalog.scss',
})
export class BookingCatalog {
  protected readonly calendar = inject(BookingCalendarService);
}
