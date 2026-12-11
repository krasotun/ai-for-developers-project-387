using Backend.Generated;
using Microsoft.AspNetCore.Mvc;
using System.Globalization;

namespace Backend;

internal sealed class BookingsOperations(
    ICalendarStore store, TimeProvider clock, IHttpContextAccessor context) : IBookingsController
{
    public async Task<ActionResult<ICollection<Booking>>> ListUpcomingBookingsAsync(CancellationToken cancellationToken)
    {
        var bookings = await store.ListUpcomingBookingsAsync(clock.GetUtcNow(), cancellationToken);

        CalendarResponse.SetRefresh(context.HttpContext!.Response, clock.GetUtcNow(), bookings.FirstOrDefault()?.StartsAt);
        return new OkObjectResult(bookings);
    }

    public async Task<ActionResult<Booking>> CreateBookingAsync(
        BookingRequest body, CancellationToken cancellationToken)
    {
        if (body.AdditionalProperties.Count != 0 || body.MeetingTypeId.Contains('\0', StringComparison.Ordinal)
            || !TryReadStart(body.StartsAt, out var requestedStart, out var hasFraction))
        {
            return ApiErrors.InvalidData(ApiErrors.InvalidBookingDataMessage);
        }

        if (await store.FindMeetingTypeAsync(body.MeetingTypeId, cancellationToken) is not { } type)
        {
            return ApiErrors.MeetingTypeNotFound();
        }

        if (hasFraction || MoscowCalendar.FindSlot(clock.GetUtcNow(), type.DurationMinutes, requestedStart) is not { } slot)
        {
            return new BadRequestObjectResult(new InvalidStartError
            {
                Code = InvalidStartErrorCode.Invalid_start,
                Message = "Это время недоступно. Выберите другой слот.",
            });
        }

        var booking = new Booking
        {
            Id = Guid.NewGuid().ToString(),
            MeetingTypeId = body.MeetingTypeId,
            MeetingTypeName = type.Name,
            StartsAt = slot.StartsAt,
            EndsAt = slot.EndsAt,
        };

        if (!await store.TryAddBookingAsync(booking, cancellationToken))
        {
            return new ConflictObjectResult(new SlotTakenError
            {
                Code = SlotTakenErrorCode.Slot_taken,
                Message = "Это время уже занято. Выберите другой слот",
            });
        }

        return new ObjectResult(booking)
        {
            StatusCode = StatusCodes.Status201Created,
        };
    }

    private static bool TryReadStart(string text, out DateTimeOffset instant, out bool hasFraction)
    {
        // The request schema validates the structure. Parse the wall time and numeric offset
        // separately because DateTimeOffset only accepts offsets between -14:00 and +14:00.
        instant = default;
        hasFraction = false;
        if (!DateTimeOffset.TryParseExact(text[..19].Replace('t', 'T'), "yyyy-MM-dd'T'HH:mm:ss",
                CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal, out var wallTime))
        {
            return false;
        }

        var utcDesignator = text[^1] is 'Z' or 'z';
        var offsetStart = text.Length - (utcDesignator ? 1 : 6);
        if (offsetStart > 19)
        {
            // Even a nonzero digit below .NET tick precision puts the instant off-grid.
            hasFraction = text.AsSpan(20, offsetStart - 20).ContainsAnyExcept('0');
        }

        if (utcDesignator)
        {
            instant = wallTime;
            return true;
        }

        var hours = int.Parse(text.AsSpan(offsetStart + 1, 2), CultureInfo.InvariantCulture);
        var minutes = int.Parse(text.AsSpan(offsetStart + 4, 2), CultureInfo.InvariantCulture);
        var sign = text[offsetStart] == '+' ? -1 : 1;
        var ticks = wallTime.Ticks + TimeSpan.TicksPerMinute * sign * (hours * 60 + minutes);
        if (hours > 23 || minutes > 59 || ticks < DateTimeOffset.MinValue.Ticks || ticks > DateTimeOffset.MaxValue.Ticks)
        {
            return false;
        }

        instant = new DateTimeOffset(ticks, TimeSpan.Zero);
        return true;
    }
}
