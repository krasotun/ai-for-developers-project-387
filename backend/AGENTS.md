# AGENTS.md (backend)

ASP.NET Core (.NET 10), minimal API, xUnit. Команды сборки и проверок — в корневом `AGENTS.md`; `dotnet` вызывай через `mise exec` из `backend/`.

## Эндпоинты

- Контрактные эндпоинты генерируются NSwag из `api/openapi.yaml` в `Generated/CalendarApi.cs`: контроллер владеет маршрутами, моделями и валидацией аннотациями, а бизнес-логика живёт в рукописной реализации сгенерированного интерфейса (например, `MeetingTypesOperations`), зарегистрированной в DI в `Program.cs`. Сгенерированные файлы руками не править — см. раздел «API-контракт» в корневом `AGENTS.md`.
- Новые эндпоинты начинаются с TypeSpec-контракта; после правки `api/main.tsp` выполни `mise run generate-api`.
- Конвенции `[ApiController]` применены на уровне сборки (`AssemblyAttributes.cs`): невалидная модель отклоняется фабрикой `InvalidModelStateResponseFactory` из `Program.cs` с телом `invalid_data` до вызова реализации.
- Технические эндпоинты вроде `/health` остаются minimal API и регистрируются в `Program.cs` через `MapGet`.
- CORS-политика `dev` включается только в Development; не выноси её за пределы `IsDevelopment()`.
- `public partial class Program` в конце `Program.cs` — точка входа для `WebApplicationFactory<Program>` в тестах; объявление обязательно.

## Стиль C#

Часть правил закреплена в `Directory.Build.props` (nullable, warnings-as-errors) и `.editorconfig`. Ниже — то, что конфиг не проверяет, по примеру `AGENTS.md` из репозитория dotnet/aspire (правила уже перенесены сюда, источник читать не нужно):

- File-scoped namespace; `using` — по одному на строку.
- `is null` / `is not null` вместо `== null`; доверяй null-аннотациям и не добавляй проверки там, где система типов исключает null.
- Pattern matching и switch-выражения вместо цепочек `if`; `nameof` вместо строк с именами членов.
- Предупреждения анализаторов исправляй кодом, а не `#pragma` или `SuppressMessage`: `TreatWarningsAsErrors` не пропустит их в сборку.
- Комментарий объясняет причину (concurrency, lifecycle, обход чужого бага со ссылкой на issue), а не пересказывает код.

## Тесты

- xUnit + `WebApplicationFactory<Program>` (`Microsoft.AspNetCore.Mvc.Testing`): тесты ходят по реальному приложению, мок-фреймворк не используется.
- Стиль и именование копируй из соседних файлов; комментарии Arrange/Act/Assert не ставить.
- Smoke-тест помечай `[Trait("Category", "Smoke")]`: `backend:smoke` запускает только тесты с этим trait, `backend:test` — полный прогон. `check:backend` запускает оба. Тест без trait в smoke-проверку не попадёт.
- Полный прогон из `backend/`: `mise exec -- dotnet test Backend.sln`.
