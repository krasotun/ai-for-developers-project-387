using System.Net;
using System.Net.Http.Json;

namespace Backend.Tests;

public class MeetingTypeTests(CalendarDatabase database) : IClassFixture<CalendarDatabase>
{
    private const string Path = "/api/meeting-types";
    private sealed record TypeData(string Id, string Name, string Description, int DurationMinutes);

    [Fact]
    public async Task OwnerCreatesMeetingTypesWithDifferentDurations()
    {
        await using var server = database.StartServer();
        using var client = server.CreateClient();
        var consult = new TypeData("consult", "Consultation", "Discuss a question", 45);
        var intro = new TypeData("intro", "Introduction", "Meet the owner", 30);

        using var createdConsult = await client.PostAsJsonAsync(Path, consult);
        using var createdIntro = await client.PostAsJsonAsync(Path, intro);

        Assert.Equal(HttpStatusCode.Created, createdConsult.StatusCode);
        Assert.Equal(consult, await createdConsult.Content.ReadFromJsonAsync<TypeData>());
        Assert.Equal(HttpStatusCode.Created, createdIntro.StatusCode);
        Assert.Equal(intro, await createdIntro.Content.ReadFromJsonAsync<TypeData>());
    }

    [Fact]
    public async Task DuplicateIdentifierIsRejectedAfterServerRestart()
    {
        var data = new TypeData("persistent", "Review", "Discuss results", 30);
        await using (var server = database.StartServer())
        using (var client = server.CreateClient())
        using (var created = await client.PostAsJsonAsync(Path, data))
        {
            Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        }

        await using var restarted = database.StartServer();
        using var nextClient = restarted.CreateClient();
        using var duplicate = await nextClient.PostAsJsonAsync(Path, data with { DurationMinutes = 45 });

        await AssertErrorAsync(duplicate, HttpStatusCode.Conflict, "meeting_type_exists");
    }

    [Theory]
    [InlineData("""{""")]
    [InlineData("""[]""")]
    [InlineData("""null""")]
    [InlineData("""{}""")]
    [InlineData("""{"name":"Review","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"Review","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"Review","description":"Discuss"}""")]
    [InlineData("""{"id":"","name":"Review","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"   ","name":"Review","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"Review","description":null,"durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"Review","description":" ","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":" ","description":"Discuss","durationMinutes":30}""")]
    [InlineData("""{"id":"ID","name":"Review","description":"Discuss","durationMinutes":0}""")]
    [InlineData("""{"id":"ID","name":"Review","description":"Discuss","durationMinutes":-1}""")]
    [InlineData("""{"id":"ID","name":"Review","description":"Discuss","durationMinutes":1.5}""")]
    [InlineData("""{"id":"ID","name":"Review","description":"Discuss","durationMinutes":"30"}""")]
    [InlineData("""{"id":"ID","name":"Review","Description":"Discuss","durationMinutes":30}""")]
    public async Task InvalidRequestIsRejectedWithoutCreatingMeetingType(string template)
    {
        var id = Guid.NewGuid().ToString("N");
        await using var server = database.StartServer();
        using var client = server.CreateClient();
        using var content = new StringContent(
            template.Replace("ID", id, StringComparison.Ordinal),
            System.Text.Encoding.UTF8,
            "application/json");

        using var rejected = await client.PostAsync(Path, content);

        await AssertErrorAsync(rejected, HttpStatusCode.BadRequest, "invalid_data");
        using var valid = await client.PostAsJsonAsync(Path, new TypeData(id, "Review", "Discuss results", 30));
        Assert.Equal(HttpStatusCode.Created, valid.StatusCode);
    }

    private static async Task AssertErrorAsync(HttpResponseMessage response, HttpStatusCode status, string code)
    {
        Assert.Equal(status, response.StatusCode);
        var error = await response.Content.ReadFromJsonAsync<Dictionary<string, string>>();
        Assert.NotNull(error);
        Assert.Equal(code, error["code"]);
        Assert.False(string.IsNullOrWhiteSpace(error["message"]));
    }
}
