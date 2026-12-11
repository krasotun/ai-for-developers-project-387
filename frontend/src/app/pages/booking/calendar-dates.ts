import type { Slot } from '../../api/models';
import { moscowIsoDate } from '../../calendar/moscow-iso';

export function calendarDates(fromDate: string, throughDate: string): string[] {
  const dates: string[] = [];
  const through = new Date(throughDate);
  // Treat date-only strings as UTC while enumerating days so device offsets never change them.
  for (const day = new Date(fromDate); day <= through; day.setUTCDate(day.getUTCDate() + 1)) {
    dates.push(moscowIsoDate(day.toISOString()));
  }
  return dates;
}

export function slotsOnDate(slots: Slot[], date: string | undefined): Slot[] {
  return slots.filter((slot) => moscowIsoDate(slot.startsAt) === date);
}
