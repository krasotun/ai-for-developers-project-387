using Backend.Generated;

namespace Backend;

internal sealed class MemoryCalendarStore : ICalendarStore
{
    private readonly Lock _gate = new();
    private readonly Dictionary<string, MeetingType> _meetingTypes = new(StringComparer.Ordinal);
    private readonly List<Booking> _bookings = [];

    public Task<bool> TryAddMeetingTypeAsync(MeetingType meetingType, CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            return Task.FromResult(_meetingTypes.TryAdd(meetingType.Id, meetingType));
        }
    }

    public Task<ICollection<MeetingType>> ListMeetingTypesAsync(CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            return Task.FromResult<ICollection<MeetingType>>(_meetingTypes.Values.OrderBy(type => type.Id, StringComparer.Ordinal).ToList());
        }
    }

    public Task<MeetingType?> FindMeetingTypeAsync(string id, CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            return Task.FromResult(_meetingTypes.GetValueOrDefault(id));
        }
    }

    public Task<ICollection<Booking>> ListUpcomingBookingsAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            return Task.FromResult<ICollection<Booking>>(_bookings.Where(booking => booking.StartsAt > now)
                .OrderBy(booking => booking.StartsAt).ToList());
        }
    }

    public Task<List<Slot>> ListOccupiedAsync(DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            return Task.FromResult(_bookings.Where(booking => booking.StartsAt < end && start < booking.EndsAt)
                .Select(booking => new Slot { StartsAt = booking.StartsAt, EndsAt = booking.EndsAt }).ToList());
        }
    }

    public Task<bool> TryAddBookingAsync(Booking booking, CancellationToken cancellationToken)
    {
        lock (_gate)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (_bookings.Any(existing => existing.StartsAt < booking.EndsAt && booking.StartsAt < existing.EndsAt))
            {
                return Task.FromResult(false);
            }

            _bookings.Add(booking);
            return Task.FromResult(true);
        }
    }
}
