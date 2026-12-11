using Backend.Generated;
using Microsoft.AspNetCore.Mvc;

namespace Backend;

internal static class ApiErrors
{
    internal const string InvalidDataMessage =
        "Заполните идентификатор, название и описание. Длительность должна быть целым положительным числом минут.";

    internal const string InvalidBookingDataMessage =
        "Укажите тип встречи и время начала со смещением часового пояса.";

    internal static ActionResult InvalidData(string message = InvalidDataMessage) => new BadRequestObjectResult(new InvalidDataError
    {
        Code = InvalidDataErrorCode.Invalid_data,
        Message = message,
    });

    internal static ActionResult MeetingTypeNotFound() => new NotFoundObjectResult(new MeetingTypeNotFoundError
    {
        Code = MeetingTypeNotFoundErrorCode.Meeting_type_not_found,
        Message = "Тип встречи не найден.",
    });
}
