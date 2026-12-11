import { Component } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { MeetingTypeForm } from './meeting-type-form/meeting-type-form';
import { UpcomingBookings } from './upcoming-bookings/upcoming-bookings';

@Component({
  selector: 'app-admin',
  imports: [MeetingTypeForm, TranslatePipe, UpcomingBookings],
  templateUrl: './admin.html',
  styleUrl: './admin.scss',
})
export class Admin {}
