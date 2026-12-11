import "@typespec/http";
import "@typespec/openapi3";

using TypeSpec.Http;

/** Manage meeting types, view available slots, and book meetings. */
@service(#{ title: "Calendar" })
namespace Calendar;

/** Non-empty text that contains at least one non-whitespace character. */
// The pattern is written so that unanchored (JSON Schema) and full-match
// (DataAnnotations) engines agree: the whole text must contain a non-whitespace character.
@minLength(1)
@pattern("[\\s\\S]*\\S[\\s\\S]*")
scalar RequiredText extends string;

/** Meeting type offered by the calendar owner. */
model MeetingType {
  id: RequiredText;
  name: RequiredText;
  description: RequiredText;
  @minValue(1) durationMinutes: int32;
}

/** Error body of a request rejected because its data is invalid; clients switch on `code`. */
model InvalidDataError {
  code: "invalid_data";
  message: string;
}

/** Error body of a request rejected because the meeting type id is taken; clients switch on `code`. */
model MeetingTypeExistsError {
  code: "meeting_type_exists";
  message: string;
}

@route("/api/meeting-types")
@tag("MeetingTypes")
@post
op createMeetingType(@body request: MeetingType):
  | {
      @statusCode status: 201;
      @body result: MeetingType;
    }
  | {
      @statusCode status: 400;
      @body error: InvalidDataError;
    }
  | {
      @statusCode status: 409;
      @body error: MeetingTypeExistsError;
    };

model Slot {
  startsAt: offsetDateTime;
  endsAt: offsetDateTime;
}

model SlotWindow {
  timeZone: string;
  fromDate: plainDate;
  throughDate: plainDate;
  slots: Slot[];
}

model MeetingTypeNotFoundError {
  code: "meeting_type_not_found";
  message: string;
}

@route("/api/meeting-types")
@tag("MeetingTypes")
@get
op listMeetingTypes(): MeetingType[];

@route("/api/meeting-types/{id}/slots")
@tag("MeetingTypes")
@get
op listSlots(
  /** A meeting type ID encoded as one URL path segment. The server percent-decodes it once: `a%2Fb` selects `a/b`, while `a%252Fb` selects `a%2Fb`. When `meetingTypeId` is present, this segment must be `by-id`. */
  @path id: string,
  /** Exact meeting type ID, encoded as a single query value. Use `/api/meeting-types/by-id/slots?meetingTypeId=...` for IDs that cannot survive URL path normalization (e.g. `.` or `..`). The path alone still selects the literal ID `by-id`. */
  @query meetingTypeId?: string,
):
  | {
      @statusCode status: 200;
      ...CalendarRefresh;
      @body result: SlotWindow;
    }
  | {
      @statusCode status: 400;
      @body error: InvalidDataError;
    }
  | {
      @statusCode status: 404;
      @body error: MeetingTypeNotFoundError;
    };

/** An RFC 3339 timestamp with an explicit UTC designator or numeric offset. */
@pattern("^[0-9]{4}-[0-9]{2}-[0-9]{2}[Tt][0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]+)?([Zz]|[+-][0-9]{2}:[0-9]{2})$")
scalar BookingStart extends string;

model BookingRequest {
  ...Record<never>;
  meetingTypeId: RequiredText;
  startsAt: BookingStart;
}

model Booking {
  id: string;
  meetingTypeId: string;
  meetingTypeName: string;
  startsAt: offsetDateTime;
  endsAt: offsetDateTime;
}

model InvalidStartError {
  code: "invalid_start";
  message: string;
}

/** Bookings whose start is strictly in the future, sorted by start time. */
@route("/api/bookings/upcoming")
@tag("Bookings")
@get
op listUpcomingBookings(): {
  @statusCode status: 200;
  ...CalendarRefresh;
  @body result: Booking[];
};

alias CalendarRefresh = {
  /** Milliseconds until the next time boundary affecting the returned data. Omitted when no boundary is pending. */
  @header("Calendar-Refresh-After") refreshAfter?: int32;
};

model SlotTakenError {
  code: "slot_taken";
  message: string;
}

@route("/api/bookings")
@tag("Bookings")
@post
op createBooking(@body request: BookingRequest):
  | {
      @statusCode status: 201;
      @body result: Booking;
    }
  | {
      @statusCode status: 400;
      @body error: InvalidDataError | InvalidStartError;
    }
  | {
      @statusCode status: 404;
      @body error: MeetingTypeNotFoundError;
    }
  | {
      @statusCode status: 409;
      @body error: SlotTakenError;
    };
