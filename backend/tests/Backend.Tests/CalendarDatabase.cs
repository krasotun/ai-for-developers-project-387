using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Npgsql;

namespace Backend.Tests;

/// <summary>
/// Runs each test class against its own PostgreSQL database so parallel test classes cannot see
/// each other's meeting types. The server creates and drops the database through an admin
/// connection; override it with <c>CALENDAR_TEST_POSTGRES</c> outside Docker.
/// </summary>
public sealed class CalendarDatabase : IAsyncLifetime
{
    private readonly string name = $"calendar_test_{Guid.NewGuid():N}";
    private readonly string admin = Environment.GetEnvironmentVariable("CALENDAR_TEST_POSTGRES")
        ?? "Host=localhost;Database=postgres;Username=postgres";

    public WebApplicationFactory<Program> StartServer() => new WebApplicationFactory<Program>()
        .WithWebHostBuilder(host => host.UseSetting("ConnectionStrings:Calendar", ConnectionString));

    public NpgsqlConnection CreateConnection() => new(ConnectionString);

    public Task InitializeAsync() => ExecuteAsync($"CREATE DATABASE {name}");

    public Task DisposeAsync() => ExecuteAsync($"DROP DATABASE IF EXISTS {name} WITH (FORCE)");

    private string ConnectionString =>
        new NpgsqlConnectionStringBuilder(admin) { Database = name, Pooling = false }.ConnectionString;

    private async Task ExecuteAsync(string sql)
    {
        await using var connection = new NpgsqlConnection(admin);
        await connection.OpenAsync();
        await using var command = new NpgsqlCommand(sql, connection);
        await command.ExecuteNonQueryAsync();
    }
}
