using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using System.Net;
using System.Net.Http.Json;
using System.Text;

namespace Backend.Tests;

public class GuestBookingTests
{
    [Fact]
    public async Task UpcomingShowsDifferentTypesInOrderAndHidesStartedBookingsWithoutFreeingTheirTime()
    {
        await using var database = new TestDatabaseScope();
        await database.Database.InitializeAsync();
        var clock = new FixedClock();
        await using var server = StartServer(database.Database, clock);
        using var client = server.CreateClient();
        Assert.Empty(await ReadUpcomingAsync(client));
        await CreateMeetingTypeAsync(client, "hour", 60);
        await CreateMeetingTypeAsync(client, "half-hour", 30);

        using var later = await ConfirmAsync(client, "half-hour", "2027-06-03T11:00:00+03:00");
        using var earlier = await ConfirmAsync(client, "hour", "2027-06-03T10:00:00+03:00");
        Assert.Equal(HttpStatusCode.Created, later.StatusCode);
        Assert.Equal(HttpStatusCode.Created, earlier.StatusCode);
        var laterBooking = await later.Content.ReadFromJsonAsync<BookingData>();
        var earlierBooking = await earlier.Content.ReadFromJsonAsync<BookingData>();

        clock.Now = new DateTimeOffset(2027, 6, 3, 9, 59, 0, TimeSpan.FromHours(3));
        using var upcoming = await client.GetAsync("/api/bookings/upcoming");
        upcoming.EnsureSuccessStatusCode();
        Assert.Equal(new[] { earlierBooking, laterBooking }, await upcoming.Content.ReadFromJsonAsync<BookingData[]>());
        Assert.Equal("60000", Assert.Single(upcoming.Headers.GetValues("Calendar-Refresh-After")));

        clock.Now = clock.Now.AddMinutes(1);
        Assert.Equal(laterBooking, Assert.Single(await ReadUpcomingAsync(client)));
        Assert.DoesNotContain(await ReadSlotsAsync(client, "half-hour"),
            slot => slot.StartsAt == "2027-06-03T10:30:00+03:00");
    }

    [Fact]
    public async Task ConfirmationReturnsTheBookedIntervalInMoscowAndPersistsAcrossRestart()
    {
        await using var database = new TestDatabaseScope();
        await database.Database.InitializeAsync();
        await using (var server = StartServer(database.Database))
        {
            using var client = server.CreateClient();
            await CreateMeetingTypeAsync(client, "hour", 60);
            await CreateMeetingTypeAsync(client, "half-hour", 30);

            using var response = await ConfirmAsync(client, "hour", "2027-06-03T07:00:00Z");
            Assert.Equal(HttpStatusCode.Created, response.StatusCode);
            var booking = await response.Content.ReadFromJsonAsync<BookingData>();
            Assert.NotNull(booking);
            Assert.False(string.IsNullOrWhiteSpace(booking.Id));
            Assert.Equal("hour", booking.MeetingTypeId);
            Assert.Equal("Meeting hour", booking.MeetingTypeName);
            Assert.Equal("2027-06-03T10:00:00+03:00", booking.StartsAt);
            Assert.Equal("2027-06-03T11:00:00+03:00", booking.EndsAt);
        }

        await using var restarted = StartServer(database.Database);
        using var guest = restarted.CreateClient();
        using var duplicate = await ConfirmAsync(guest, "hour", "2027-06-03T10:00:00+03:00");
        await AssertErrorAsync(duplicate, HttpStatusCode.Conflict, "slot_taken");
        var available = await ReadSlotsAsync(guest, "half-hour");
        Assert.DoesNotContain(available, slot => slot.StartsAt == "2027-06-03T10:30:00+03:00");
        Assert.Contains(available, slot => slot.StartsAt == "2027-06-03T11:00:00+03:00");
        using var adjacent = await ConfirmAsync(guest, "half-hour", "2027-06-03T11:00:00+03:00");
        Assert.Equal(HttpStatusCode.Created, adjacent.StatusCode);
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ConcurrentOverlappingConfirmationsForDifferentTypesHaveOneWinner(bool useMemoryStore)
    {
        await using var database = useMemoryStore ? null : new TestDatabaseScope();
        if (database is not null)
        {
            await database.Database.InitializeAsync();
        }

        await using var server = database is null
            ? new WebApplicationFactory<Program>().WithWebHostBuilder(host => host
                .UseSetting("Calendar:UseMemoryStore", "true")
                .ConfigureTestServices(services => services.AddSingleton<TimeProvider>(new FixedClock())))
            : StartServer(database.Database);
        using var firstGuest = server.CreateClient();
        using var secondGuest = server.CreateClient();
        await CreateMeetingTypeAsync(firstGuest, "hour", 60);
        await CreateMeetingTypeAsync(secondGuest, "half-hour", 30);

        var hourStart = "2027-06-03T10:00:00+03:00";
        var halfHourStart = "2027-06-03T10:30:00+03:00";
        Assert.Contains(await ReadSlotsAsync(firstGuest, "hour"), slot => slot.StartsAt == hourStart);
        Assert.Contains(await ReadSlotsAsync(secondGuest, "half-hour"), slot => slot.StartsAt == halfHourStart);

        var firstRequest = ConfirmAsync(firstGuest, "hour", hourStart);
        var secondRequest = ConfirmAsync(secondGuest, "half-hour", halfHourStart);
        await Task.WhenAll(firstRequest, secondRequest);
        using var first = await firstRequest;
        using var second = await secondRequest;

        var responses = new[] { first, second };
        var winner = Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Created);
        var conflict = Assert.Single(responses, response => response.StatusCode == HttpStatusCode.Conflict);
        await AssertErrorAsync(conflict, HttpStatusCode.Conflict, "slot_taken");
        Assert.Equal(await winner.Content.ReadFromJsonAsync<BookingData>(), Assert.Single(await ReadUpcomingAsync(firstGuest)));

        Assert.DoesNotContain(await ReadSlotsAsync(firstGuest, "hour"), slot => slot.StartsAt == hourStart);
        var secondWindow = await ReadSlotsAsync(secondGuest, "half-hour");
        Assert.DoesNotContain(secondWindow, slot => slot.StartsAt == halfHourStart);
        Assert.Contains(secondWindow, slot => slot.StartsAt == "2027-06-03T11:00:00+03:00");
    }

    [Fact]
    public async Task RejectedConfirmationsLeaveTheCalendarAvailable()
    {
        await using var database = new TestDatabaseScope();
        await database.Database.InitializeAsync();
        await using var server = StartServer(database.Database);
        using var client = server.CreateClient();
        await CreateMeetingTypeAsync(client, "consult", 45);

        foreach (var start in new[]
        {
            "2027-06-03T09:00:00+03:00",
            "2027-06-17T09:30:00+03:00",
            "2027-06-04T08:30:00+03:00",
            "2027-06-04T09:15:00+03:00",
            "2027-06-04T10:00:01+03:00",
            "2027-06-04T10:00:00.000000000001+03:00",
            "2027-06-04T17:30:00+03:00",
        })
        {
            using var response = await ConfirmAsync(client, "consult", start);
            await AssertErrorAsync(response, HttpStatusCode.BadRequest, "invalid_start");
        }

        foreach (var body in new[]
        {
            """{"meetingTypeId":"consult","startsAt":""",
            """{"MeetingTypeId":"consult","startsAt":"2027-06-04T10:00:00+03:00"}""",
            """{"meetingTypeId":"consult"}""",
            """{"meetingTypeId":"consult","startsAt":"2027-06-04T10:00:00"}""",
            """{"meetingTypeId":"consult","startsAt":"2027-06-31T10:00:00+03:00"}""",
            """{"meetingTypeId":"consult","startsAt":"2027-06-04T10:00:00+24:00"}""",
            """
            {"meetingTypeId":"consult","startsAt":"2027-06-04T10:00:00+03:00","endsAt":"2027-06-04T10:45:00+03:00"}
            """,
        })
        {
            using var content = new StringContent(body, Encoding.UTF8, "application/json");
            using var response = await client.PostAsync("/api/bookings", content);
            await AssertErrorAsync(response, HttpStatusCode.BadRequest, "invalid_data");
        }

        using var missing = await ConfirmAsync(client, "missing", "2027-06-04T10:00:00+03:00");
        await AssertErrorAsync(missing, HttpStatusCode.NotFound, "meeting_type_not_found");
        Assert.Contains(await ReadSlotsAsync(client, "consult"), slot => slot.StartsAt == "2027-06-04T10:00:00+03:00");
        using var allowed = await ConfirmAsync(client, "consult", "2027-06-04t22:00:00.000000000000+15:00");
        Assert.Equal(HttpStatusCode.Created, allowed.StatusCode);
    }

    private static WebApplicationFactory<Program> StartServer(CalendarDatabase database, FixedClock? clock = null) =>
        database.StartServer().WithWebHostBuilder(host => host.ConfigureTestServices(services =>
            services.AddSingleton<TimeProvider>(clock ?? new FixedClock())));

    private static async Task<BookingData[]> ReadUpcomingAsync(HttpClient client)
    {
        var bookings = await client.GetFromJsonAsync<BookingData[]>("/api/bookings/upcoming");
        Assert.NotNull(bookings);
        return bookings;
    }

    private static async Task CreateMeetingTypeAsync(HttpClient client, string id, int durationMinutes)
    {
        using var response = await client.PostAsJsonAsync("/api/meeting-types",
            new { id, name = $"Meeting {id}", description = "Meeting description", durationMinutes });
        Assert.Equal(HttpStatusCode.Created, response.StatusCode);
    }

    private static Task<HttpResponseMessage> ConfirmAsync(HttpClient client, string meetingTypeId, string startsAt) =>
        client.PostAsJsonAsync("/api/bookings", new { meetingTypeId, startsAt });

    private static async Task AssertErrorAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<Dictionary<string, string>>();
        Assert.NotNull(error);
        Assert.Equal(code, error["code"]);
        Assert.False(string.IsNullOrWhiteSpace(error["message"]));
    }

    private static async Task<SlotData[]> ReadSlotsAsync(HttpClient client, string id)
    {
        var window = await client.GetFromJsonAsync<WindowData>($"/api/meeting-types/{id}/slots");
        Assert.NotNull(window);
        return window.Slots;
    }

    private sealed record BookingData(string Id, string MeetingTypeId, string MeetingTypeName, string StartsAt, string EndsAt);

    private sealed record SlotData(string StartsAt, string EndsAt);

    private sealed record WindowData(SlotData[] Slots);

    private sealed class FixedClock : TimeProvider
    {
        public DateTimeOffset Now { get; set; } = new(2027, 6, 3, 6, 0, 0, TimeSpan.Zero);

        public override DateTimeOffset GetUtcNow() => Now.ToUniversalTime();
    }

    private sealed class TestDatabaseScope : IAsyncDisposable
    {
        internal CalendarDatabase Database { get; } = new();

        public async ValueTask DisposeAsync() => await Database.DisposeAsync();
    }
}
