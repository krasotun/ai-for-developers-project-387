using System.Net;
using System.Net.Http.Json;

namespace Backend.Tests;

public class MeetingTypeMigrationTests(CalendarDatabase database) : IClassFixture<CalendarDatabase>
{
    private const string Path = "/api/meeting-types";
    private sealed record TypeData(string Id, string Name, string Description, int DurationMinutes);

    [Fact]
    public async Task LegacyDurationsAreBackfilledAndNewWritesKeepBothColumns()
    {
        await using var connection = database.CreateConnection();
        await connection.OpenAsync();
        await using var seed = connection.CreateCommand();
        seed.CommandText = """
            CREATE TABLE meeting_types (
                id text PRIMARY KEY,
                name text NOT NULL,
                description text NOT NULL,
                duration_minutes integer NOT NULL CHECK (duration_minutes > 0)
            );
            INSERT INTO meeting_types VALUES ('legacy', 'Legacy', 'Before upgrade', 45);
            """;
        await seed.ExecuteNonQueryAsync();

        await using var server = database.StartServer();
        using var client = server.CreateClient();
        var legacy = new TypeData("legacy", "Legacy", "Before upgrade", 45);
        Assert.Equal(legacy, Assert.Single((await client.GetFromJsonAsync<TypeData[]>(Path))!));

        var added = new TypeData("wide", "New", "After upgrade", int.MaxValue);
        using var created = await client.PostAsJsonAsync(Path, added);
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        Assert.Equal(new[] { legacy, added }, await client.GetFromJsonAsync<TypeData[]>(Path));

        await using var inspect = connection.CreateCommand();
        inspect.CommandText = """
            SELECT duration_minutes, duration_minutes_bigint
            FROM meeting_types ORDER BY id
            """;
        await using var reader = await inspect.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        Assert.Equal(45L, Assert.IsType<long>(reader.GetValue(1)));
        Assert.True(await reader.ReadAsync());
        Assert.Equal(int.MaxValue, Assert.IsType<int>(reader.GetValue(0)));
        Assert.Equal((long)int.MaxValue, Assert.IsType<long>(reader.GetValue(1)));
    }
}
