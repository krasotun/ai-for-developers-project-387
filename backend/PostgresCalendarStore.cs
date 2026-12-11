using Backend.Generated;
using Npgsql;

namespace Backend;

internal sealed class PostgresCalendarStore(NpgsqlDataSource database) : ICalendarStore
{
    public async Task<bool> TryAddMeetingTypeAsync(MeetingType meetingType, CancellationToken cancellationToken)
    {
        // Keep the legacy column populated for older API instances on upgraded databases.
        await using var command = database.CreateCommand("""
            INSERT INTO meeting_types (id, name, description, duration_minutes, duration_minutes_bigint)
            VALUES ($1, $2, $3, $4, $4) ON CONFLICT (id) DO NOTHING
            """);
        command.Parameters.AddWithValue(meetingType.Id);
        command.Parameters.AddWithValue(meetingType.Name);
        command.Parameters.AddWithValue(meetingType.Description);
        command.Parameters.AddWithValue(meetingType.DurationMinutes);
        return await command.ExecuteNonQueryAsync(cancellationToken) != 0;
    }

    public async Task<ICollection<MeetingType>> ListMeetingTypesAsync(CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            SELECT id, name, description, COALESCE(duration_minutes_bigint, duration_minutes)::integer
            FROM meeting_types ORDER BY id
            """);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var meetingTypes = new List<MeetingType>();
        while (await reader.ReadAsync(cancellationToken))
        {
            meetingTypes.Add(ReadMeetingType(reader));
        }

        return meetingTypes;
    }

    public async Task<MeetingType?> FindMeetingTypeAsync(string id, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            SELECT id, name, description, COALESCE(duration_minutes_bigint, duration_minutes)::integer
            FROM meeting_types WHERE id = $1
            """);
        command.Parameters.AddWithValue(id);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        return await reader.ReadAsync(cancellationToken) ? ReadMeetingType(reader) : null;
    }

    public async Task<ICollection<Booking>> ListUpcomingBookingsAsync(DateTimeOffset now, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            SELECT b.id, b.meeting_type_id, m.name, b.starts_at, b.ends_at
            FROM bookings b
            JOIN meeting_types m ON m.id = b.meeting_type_id
            WHERE b.starts_at > $1
            ORDER BY b.starts_at
            """);
        command.Parameters.AddWithValue(now.UtcDateTime);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var bookings = new List<Booking>();
        while (await reader.ReadAsync(cancellationToken))
        {
            bookings.Add(new Booking
            {
                Id = reader.GetGuid(0).ToString(),
                MeetingTypeId = reader.GetString(1),
                MeetingTypeName = reader.GetString(2),
                StartsAt = MoscowCalendar.ToMoscow(reader.GetFieldValue<DateTimeOffset>(3)),
                EndsAt = MoscowCalendar.ToMoscow(reader.GetFieldValue<DateTimeOffset>(4)),
            });
        }

        return bookings;
    }

    public async Task<List<Slot>> ListOccupiedAsync(DateTimeOffset start, DateTimeOffset end, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            SELECT starts_at, ends_at FROM bookings
            WHERE tstzrange(starts_at, ends_at, '[)') && tstzrange($1, $2, '[)')
            """);
        command.Parameters.AddWithValue(start.UtcDateTime);
        command.Parameters.AddWithValue(end.UtcDateTime);
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        var occupied = new List<Slot>();
        while (await reader.ReadAsync(cancellationToken))
        {
            occupied.Add(new Slot
            {
                StartsAt = reader.GetDateTime(0),
                EndsAt = reader.GetDateTime(1),
            });
        }

        return occupied;
    }

    public async Task<bool> TryAddBookingAsync(Booking booking, CancellationToken cancellationToken)
    {
        await using var command = database.CreateCommand("""
            INSERT INTO bookings (id, meeting_type_id, starts_at, ends_at) VALUES ($1, $2, $3, $4)
            ON CONFLICT ON CONSTRAINT bookings_non_overlapping DO NOTHING
            """);
        command.Parameters.AddWithValue(Guid.Parse(booking.Id));
        command.Parameters.AddWithValue(booking.MeetingTypeId);
        command.Parameters.AddWithValue(booking.StartsAt.UtcDateTime);
        command.Parameters.AddWithValue(booking.EndsAt.UtcDateTime);
        return await command.ExecuteNonQueryAsync(cancellationToken) != 0;
    }

    private static MeetingType ReadMeetingType(NpgsqlDataReader reader) => new()
    {
        Id = reader.GetString(0),
        Name = reader.GetString(1),
        Description = reader.GetString(2),
        DurationMinutes = reader.GetInt32(3),
    };
}
