namespace Backend;

internal static class CalendarResponse
{
    internal const string RefreshHeader = "Calendar-Refresh-After";

    internal static void SetRefresh(HttpResponse response, DateTimeOffset now, DateTimeOffset? boundary)
    {
        response.Headers.CacheControl = "no-store";
        if (boundary is { } next)
        {
            var delay = Math.Max(0, Math.Ceiling((next - now).TotalMilliseconds));
            response.Headers[RefreshHeader] = delay.ToString(System.Globalization.CultureInfo.InvariantCulture);
        }
    }
}
