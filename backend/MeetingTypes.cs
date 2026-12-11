using Backend.Generated;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Mvc;

namespace Backend;

internal sealed class MeetingTypesOperations(
    ICalendarStore store, TimeProvider clock, IHttpContextAccessor context) : IMeetingTypesController
{
    public async Task<ActionResult<MeetingType>> CreateMeetingTypeAsync(
        MeetingType body, CancellationToken cancellationToken)
    {
        // PostgreSQL text cannot store NUL, so reject it here instead of failing with a server error.
        if (ContainsNullCharacter(body))
        {
            return ApiErrors.InvalidData();
        }

        if (!await store.TryAddMeetingTypeAsync(body, cancellationToken))
        {
            return new ConflictObjectResult(new MeetingTypeExistsError
            {
                Code = MeetingTypeExistsErrorCode.Meeting_type_exists,
                Message = "Этот идентификатор типа встречи уже занят.",
            });
        }

        return new ObjectResult(body) { StatusCode = StatusCodes.Status201Created };
    }

    public async Task<ActionResult<ICollection<MeetingType>>> ListMeetingTypesAsync(
        CancellationToken cancellationToken) =>
        new OkObjectResult(await store.ListMeetingTypesAsync(cancellationToken));

    public async Task<ActionResult<SlotWindow>> ListSlotsAsync(
        string id, string? meetingTypeId, CancellationToken cancellationToken)
    {
        var http = context.HttpContext!;
        id = ReadPathId(http.Request, id);
        if (http.Request.Query.TryGetValue(nameof(meetingTypeId), out var query))
        {
            if (id != "by-id" || query.Count != 1 || string.IsNullOrWhiteSpace(meetingTypeId))
            {
                return ApiErrors.InvalidData();
            }

            id = meetingTypeId;
        }

        if (id.Contains('\0', StringComparison.Ordinal))
        {
            return ApiErrors.InvalidData();
        }

        if (await store.FindMeetingTypeAsync(id, cancellationToken) is not { } meetingType)
        {
            return ApiErrors.MeetingTypeNotFound();
        }

        var now = clock.GetUtcNow();
        var window = MoscowCalendar.CreateWindow(now, meetingType.DurationMinutes);
        await RemoveOccupiedSlotsAsync(window, cancellationToken);
        var midnight = MoscowCalendar.NextMidnight(now);
        var nextStart = window.Slots.FirstOrDefault()?.StartsAt;
        CalendarResponse.SetRefresh(http.Response, clock.GetUtcNow(), nextStart < midnight ? nextStart : midnight);
        return window;
    }

    private async Task RemoveOccupiedSlotsAsync(SlotWindow window, CancellationToken cancellationToken)
    {
        if (window.Slots.Count == 0)
        {
            return;
        }

        var occupied = await store.ListOccupiedAsync(
            window.Slots.First().StartsAt, window.Slots.Last().EndsAt, cancellationToken);
        window.Slots = window.Slots.Where(slot =>
            !occupied.Any(booking => slot.StartsAt < booking.EndsAt && booking.StartsAt < slot.EndsAt)).ToList();
    }

    private static string ReadPathId(HttpRequest request, string routeId)
    {
        // Routing leaves %2F encoded but already decodes %25. Decode the original segment once
        // so an ID containing a literal "%2F" stays distinct from one containing a slash.
        var path = request.HttpContext.Features.Get<IHttpRequestFeature>()?.RawTarget
            ?.Split('?', 2)[0].TrimEnd('/');
        if (path is null)
        {
            return routeId;
        }

        var end = path.LastIndexOf('/');
        var start = end > 0 ? path.LastIndexOf('/', end - 1) : -1;
        return start >= 0 ? Uri.UnescapeDataString(path[(start + 1)..end]) : routeId;
    }

    private static bool ContainsNullCharacter(MeetingType body) =>
        body.Id.Contains('\0', StringComparison.Ordinal)
        || body.Name.Contains('\0', StringComparison.Ordinal)
        || body.Description.Contains('\0', StringComparison.Ordinal);
}
