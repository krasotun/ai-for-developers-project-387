using Backend;
using Backend.Generated;
using Microsoft.AspNetCore.Mvc.Controllers;
using Npgsql;
using System.Text.Json.Serialization;

var builder = WebApplication.CreateBuilder(args);

if (builder.Configuration["PORT"] is { } port)
{
    if (!int.TryParse(port, out var portNumber) || portNumber is < 1 or > 65535)
    {
        throw new InvalidOperationException("PORT must be an integer between 1 and 65535.");
    }

    builder.WebHost.UseUrls($"http://0.0.0.0:{portNumber}");
}

builder.Services.AddCors(o => o.AddPolicy("dev", p => p
    .WithOrigins("http://localhost:4200")
    .WithExposedHeaders(CalendarResponse.RefreshHeader)
    .AllowAnyHeader()
    .AllowAnyMethod()));

builder.Services.AddControllers()
    .AddJsonOptions(o =>
    {
        // Names are matched exactly as documented in the contract, so unknown casing is invalid data.
        o.JsonSerializerOptions.PropertyNameCaseInsensitive = false;
        // The contract types durationMinutes as an integer, so a JSON string is invalid data.
        o.JsonSerializerOptions.NumberHandling = JsonNumberHandling.Strict;
    });
builder.Services.Configure<Microsoft.AspNetCore.Mvc.ApiBehaviorOptions>(o =>
    o.InvalidModelStateResponseFactory = context => context.ActionDescriptor is ControllerActionDescriptor action
        && action.ControllerTypeInfo.AsType() == typeof(BookingsController)
        ? ApiErrors.InvalidData(ApiErrors.InvalidBookingDataMessage)
        : ApiErrors.InvalidData());

var useMemoryStore = builder.Configuration.GetValue<bool>("Calendar:UseMemoryStore");
if (useMemoryStore)
{
    builder.Services.AddSingleton<ICalendarStore, MemoryCalendarStore>();
}
else
{
    builder.Services.AddSingleton(sp => NpgsqlDataSource.Create(
        sp.GetRequiredService<IConfiguration>().GetConnectionString("Calendar")
            ?? throw new InvalidOperationException("Connection string 'Calendar' is not configured.")));
    builder.Services.AddSingleton<ICalendarStore, PostgresCalendarStore>();
}

builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<IMeetingTypesController, MeetingTypesOperations>();
builder.Services.AddScoped<IBookingsController, BookingsOperations>();

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseCors("dev");
}

if (!useMemoryStore)
{
    await Database.MigrateAsync(
        app.Services.GetRequiredService<NpgsqlDataSource>(),
        app.Lifetime.ApplicationStopping);
}

app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));

if (app.Environment.WebRootFileProvider.GetFileInfo("index.html").Exists)
{
    app.UseStaticFiles();
    app.MapFallbackToFile("/", "index.html");
    app.MapFallbackToFile("/booking", "index.html");
    app.MapFallbackToFile("/admin", "index.html");
}

app.Run();

// Required by WebApplicationFactory<Program>.
public partial class Program { }
