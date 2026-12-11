using Backend.Generated;

namespace Backend;

internal interface ICalendarStore
{
    Task<bool> TryAddMeetingTypeAsync(MeetingType meetingType, CancellationToken cancellationToken);
    Task<ICollection<MeetingType>> ListMeetingTypesAsync(CancellationToken cancellationToken);
    Task<MeetingType?> FindMeetingTypeAsync(string id, CancellationToken cancellationToken);
    Task<ICollection<Booking>> ListUpcomingBookingsAsync(DateTimeOffset now, CancellationToken cancellationToken);
    Task<List<Slot>> ListOccupiedAsync(DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken);
    Task<bool> TryAddBookingAsync(Booking booking, CancellationToken cancellationToken);
}
