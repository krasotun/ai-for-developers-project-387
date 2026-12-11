using System.Net;
using System.Net.Http.Json;

namespace Backend.Tests;

public class GuestCalendarTests(CalendarDatabase database) : IClassFixture<CalendarDatabase>
{
    private const string Path = "/api/meeting-types";
    private sealed record TypeData(string Id, string Name, string Description, int DurationMinutes);

    [Fact]
    public async Task CatalogReturnsTypesCreatedByOwner()
    {
        await using var server = database.StartServer();
        using var client = server.CreateClient();
        var consult = new TypeData("consult", "Consultation", "Discuss a question", 45);
        var intro = new TypeData("intro", "Introduction", "Meet the owner", 30);

        Assert.Empty((await client.GetFromJsonAsync<TypeData[]>(Path))!);

        using var createdConsult = await client.PostAsJsonAsync(Path, consult);
        using var createdIntro = await client.PostAsJsonAsync(Path, intro);
        Assert.Equal(HttpStatusCode.Created, createdConsult.StatusCode);
        Assert.Equal(HttpStatusCode.Created, createdIntro.StatusCode);

        var catalog = await client.GetFromJsonAsync<TypeData[]>(Path);
        Assert.NotNull(catalog);
        Assert.Equal(2, catalog.Length);
        Assert.Contains(consult, catalog);
        Assert.Contains(intro, catalog);
    }
}
