using Backend.Generated;

namespace Backend;

internal static class MoscowCalendar
{
    private const string TimeZoneId = "Europe/Moscow";
    private const int WindowDays = 14;
    private const int OpeningMinute = 9 * 60;
    private const int ClosingMinute = 18 * 60;
    private const int StartStep = 30;
    private static readonly TimeZoneInfo Zone = TimeZoneInfo.FindSystemTimeZoneById(TimeZoneId);

    internal static DateTimeOffset ToMoscow(DateTimeOffset instant) => TimeZoneInfo.ConvertTime(instant, Zone);

    internal static DateTimeOffset NextMidnight(DateTimeOffset now) =>
        AtMoscowMidnight(DateOnly.FromDateTime(ToMoscow(now).DateTime).AddDays(1));

    internal static SlotWindow CreateWindow(DateTimeOffset now, int durationMinutes)
    {
        var today = DateOnly.FromDateTime(ToMoscow(now).DateTime);
        var through = today.AddDays(WindowDays - 1);
        var slots = new List<Slot>();

        for (var day = today; day <= through; day = day.AddDays(1))
        {
            slots.AddRange(CreateDaySlots(day, now, durationMinutes));
        }

        return new SlotWindow
        {
            TimeZone = TimeZoneId,
            FromDate = AtMoscowMidnight(today),
            ThroughDate = AtMoscowMidnight(through),
            Slots = slots,
        };
    }

    internal static Slot? FindSlot(DateTimeOffset now, int durationMinutes, DateTimeOffset start)
    {
        var today = DateOnly.FromDateTime(ToMoscow(now).DateTime);
        var date = DateOnly.FromDateTime(ToMoscow(start).DateTime);
        return date >= today && date <= today.AddDays(WindowDays - 1)
            ? CreateDaySlots(date, now, durationMinutes).FirstOrDefault(slot => slot.StartsAt == start)
            : null;
    }

    private static IEnumerable<Slot> CreateDaySlots(DateOnly date, DateTimeOffset now, int durationMinutes)
    {
        var midnight = AtMoscowMidnight(date);
        for (var minute = OpeningMinute; minute <= ClosingMinute - durationMinutes; minute += StartStep)
        {
            var start = midnight.AddMinutes(minute);
            if (start > now)
            {
                yield return new Slot { StartsAt = start, EndsAt = start.AddMinutes(durationMinutes) };
            }
        }
    }

    private static DateTimeOffset AtMoscowMidnight(DateOnly date)
    {
        var midnight = date.ToDateTime(TimeOnly.MinValue);
        return new DateTimeOffset(midnight, Zone.GetUtcOffset(midnight));
    }
}
