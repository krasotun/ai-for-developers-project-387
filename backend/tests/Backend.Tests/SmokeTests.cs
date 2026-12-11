using System.Net;
using Microsoft.AspNetCore.Mvc.Testing;

namespace Backend.Tests;

public class SmokeTests(CalendarDatabase database)
    : IClassFixture<CalendarDatabase>
{
    [Fact]
    [Trait("Category", "Smoke")]
    public async Task HealthEndpointReturnsOk()
    {
        await using var factory = database.StartServer();
        using var client = factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
        });
        using var response = await client.GetAsync("/health");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }
}
