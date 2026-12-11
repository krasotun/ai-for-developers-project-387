import { Service, inject } from '@angular/core';
import { map, type Observable } from 'rxjs';
import { Api } from '../api/api';
import { createMeetingType, listMeetingTypes, listSlots } from '../api/functions';
import type { InvalidDataError, MeetingType, MeetingTypeExistsError } from '../api/models';
import { calendarSnapshot } from '../calendar/calendar-refresh';

export type { MeetingType };

/** Error body of a rejected request; `code` is the stable reason clients switch on. */
export type ApiError = InvalidDataError | MeetingTypeExistsError;

@Service()
export class MeetingTypesService {
  private readonly api = inject(Api);

  list(): Observable<MeetingType[]> {
    return this.api.invoke(listMeetingTypes);
  }

  slots(id: string) {
    const pathSafe = !/[^A-Za-z0-9._~-]/.test(id) && id !== '.' && id !== '..';
    const params = pathSafe ? { id } : { id: 'by-id', meetingTypeId: id };
    return this.api.invoke$Response(listSlots, params).pipe(map(calendarSnapshot));
  }

  create(meetingType: MeetingType): Observable<MeetingType> {
    return this.api.invoke(createMeetingType, { body: meetingType });
  }
}
