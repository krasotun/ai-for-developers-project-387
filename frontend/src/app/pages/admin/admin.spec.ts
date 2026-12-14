import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Admin } from './admin';
import {
  provideTestTranslations,
  RU,
  seedRussianTranslations,
} from '../../../testing/i18n-testing';

interface MeetingType {
  id: string;
  name: string;
  description: string;
  durationMinutes: number;
}

const meetingType: MeetingType = {
  id: 'consult',
  name: 'Консультация',
  description: 'Обсудим вопрос',
  durationMinutes: 45,
};

async function renderAdmin(flushEmptySchedule = true): Promise<{
  fixture: ComponentFixture<Admin>;
  page: HTMLElement;
  http: HttpTestingController;
}> {
  await TestBed.configureTestingModule({
    imports: [Admin],
    providers: [provideHttpClient(), provideHttpClientTesting(), provideTestTranslations()],
  }).compileComponents();

  const fixture = TestBed.createComponent(Admin);
  seedRussianTranslations();
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  if (flushEmptySchedule) {
    http.expectOne('/api/bookings/upcoming').flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
  }
  return {
    fixture,
    page: fixture.nativeElement as HTMLElement,
    http,
  };
}

function fillMeetingTypeForm(page: HTMLElement): void {
  const values: Record<string, string> = {
    'meeting-type-id': meetingType.id,
    'meeting-type-name': meetingType.name,
    'meeting-type-description': meetingType.description,
    'meeting-type-duration': String(meetingType.durationMinutes),
  };
  for (const [id, value] of Object.entries(values)) {
    const input = page.querySelector<HTMLInputElement>(`#${id}`)!;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

function submitMeetingTypeForm(page: HTMLElement): void {
  page
    .querySelector('form')!
    .dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

describe('Admin page', () => {
  it('shows upcoming meeting types, dates and Moscow times in order', async () => {
    const { fixture, page, http } = await renderAdmin(false);
    const request = http.expectOne('/api/bookings/upcoming');
    expect(request.request.method).toBe('GET');
    request.flush([
      {
        id: 'first',
        meetingTypeId: 'consult',
        meetingTypeName: 'Консультация',
        startsAt: '2027-06-03T10:00:00+03:00',
        endsAt: '2027-06-03T10:45:00+03:00',
      },
      {
        id: 'second',
        meetingTypeId: 'review',
        meetingTypeName: 'Обзор',
        startsAt: '2027-06-04T09:00:00+03:00',
        endsAt: '2027-06-04T09:30:00+03:00',
      },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('section')?.textContent).toContain('Время по Москве');
    expect(
      Array.from(page.querySelectorAll('section li'), (item) =>
        item.textContent.trim().replace(/\s+/g, ' '),
      ),
    ).toEqual(['Консультация — 2027-06-03, 10:00–10:45', 'Обзор — 2027-06-04, 09:00–09:30']);
  });

  it('creates a meeting type and shows its name and duration', async () => {
    const { fixture, page, http } = await renderAdmin();
    expect(page.textContent).toContain(RU.admin.profile);

    fillMeetingTypeForm(page);
    submitMeetingTypeForm(page);

    const request = http.expectOne('/api/meeting-types');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(meetingType);
    request.flush(meetingType, { status: 201, statusText: 'Created' });

    await fixture.whenStable();
    fixture.detectChanges();

    const status = page.querySelector('[role="status"]');
    expect(status?.textContent).toContain(meetingType.name);
    expect(status?.textContent).toContain(String(meetingType.durationMinutes));
  });

  it('removes a booking from the open schedule at the server-supplied start boundary', async () => {
    const { fixture, page, http } = await renderAdmin(false);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    try {
      http.expectOne('/api/bookings/upcoming').flush(
        [
          {
            id: 'first',
            meetingTypeId: 'consult',
            meetingTypeName: 'Консультация',
            startsAt: '2027-06-03T10:00:00+03:00',
            endsAt: '2027-06-03T10:45:00+03:00',
          },
        ],
        { headers: { 'Calendar-Refresh-After': '1000' } },
      );
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(page.querySelector('section li')?.textContent).toContain('Консультация');

      await vi.advanceTimersByTimeAsync(1000);
      fixture.detectChanges();
      http.expectOne('/api/bookings/upcoming').flush([]);
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
      expect(page.querySelector('section li')).toBeNull();
      expect(page.querySelector('section')?.textContent).toContain('Предстоящих записей нет.');
      http.verify();
    } finally {
      vi.useRealTimers();
    }
  });

  it('renders the create button with the translated caption and disables it while saving', async () => {
    const { fixture, page, http } = await renderAdmin();
    const button = page.querySelector<HTMLButtonElement>('form button.create-button');
    expect(button).not.toBeNull();
    expect(button?.type).toBe('submit');
    expect(button?.textContent).toContain(RU.admin.create);
    expect(button?.disabled).toBe(false);

    fillMeetingTypeForm(page);
    submitMeetingTypeForm(page);
    const request = http.expectOne('/api/meeting-types');

    await fixture.whenStable();
    fixture.detectChanges();
    expect(button?.disabled).toBe(true);

    request.flush(meetingType, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(button?.disabled).toBe(false);
  });

  it('does not send an incomplete meeting type', async () => {
    const { page, http } = await renderAdmin();

    submitMeetingTypeForm(page);

    http.expectNone('/api/meeting-types');
  });

  it('explains why the identifier was rejected', async () => {
    const { fixture, page, http } = await renderAdmin();
    fillMeetingTypeForm(page);
    submitMeetingTypeForm(page);

    http
      .expectOne('/api/meeting-types')
      .flush(
        { code: 'meeting_type_exists', message: 'Identifier in use' },
        { status: 409, statusText: 'Conflict' },
      );

    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain(RU.admin.duplicate);
    expect(page.querySelector('[role="status"]')).toBeNull();
  });

  it('explains why the data was rejected', async () => {
    const { fixture, page, http } = await renderAdmin();
    fillMeetingTypeForm(page);
    submitMeetingTypeForm(page);

    http
      .expectOne('/api/meeting-types')
      .flush(
        { code: 'invalid_data', message: 'Duration must be a positive whole number' },
        { status: 400, statusText: 'Bad Request' },
      );

    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('[role="alert"]')?.textContent).toContain(RU.admin.invalid);
  });
});
