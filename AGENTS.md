# AGENTS.md

## Команды из корня

- На чистом клоне: `mise trust`, затем `mise install --locked` (устанавливает зависимости через `postinstall`) и `mise exec -- hk install --mise` (активирует Git-хуки).
- `docker compose up -d --wait` — PostgreSQL 18 для локального запуска и HTTP-тестов.
- `mise run check` — обязательная проверка перед завершением изменения; CI запускает ту же команду. Backend-тесты требуют PostgreSQL из `compose.yaml`, CI поднимает сервис сам.
- `mise run deps` — установка зависимостей бэкенда, фронтенда и контракта API.
- `mise run build` — сборка обеих частей без отдельного запуска линтеров и тестов.
- `mise run fix` — автофиксы .NET, ESLint и Prettier.
- `mise run dev` — Angular на `http://localhost:4200`, API на `http://localhost:5248/health`.

## Стек и проверки

- `backend/` — ASP.NET Core (.NET 10), minimal API, xUnit. `frontend/` — Angular 22, Node 24, Vitest, angular-eslint и Prettier.
- Для отдельных вызовов `dotnet` используй `mise exec` из `backend/` (`global.json`); для npm — из `frontend/`.
- При изменении задач mise сохраняй зависимость `backend:lint` и `backend:smoke` от `backend:build`: форматирование использует общий `obj/`, тесты запускаются с `--no-build`.
- `mise run frontend:lint` проверяет TypeScript и шаблоны; `mise run frontend:build` проверяет компиляцию шаблонов.
- Сохраняй правила линтеров. Исключения согласовывай с пользователем, указывая причину, путь и конкретное правило.
- Перед подключением новых проверок, daemons, e2e или API-контракта читай `docs/quality-gates-plan.md`: там условия внедрения и отклонённые варианты.

## API-контракт

- Новые эндпоинты начинаются с TypeSpec-контракта в `api/`: сначала правка контракта, затем генерация, затем код обеих сторон. Первый такой эндпоинт включает generated-code gate по `docs/quality-gates-plan.md`.
- API-вызовы — только через сгенерированный из контракта клиент, и на фронтенде, и на бэкенде: рукописный `fetch`/`HttpClient` рядом с клиентом разводит код и контракт.
- `mise run generate-api` пересобирает из `api/main.tsp` три артефакта: `api/openapi.yaml` (TypeSpec), серверный слой `backend/Generated/CalendarApi.cs` (NSwag, версия запинена в `dotnet-tools.json`) и клиент `frontend/src/app/api/` (ng-openapi-gen, dev-зависимость `api/package.json`). Сгенерированные файлы руками не править: маршруты, модели и сериализация принадлежат генерации, бизнес-логика остаётся рукописной.
- Расхождение любого из трёх артефактов с контрактом ловит `mise run check:contract` в составе `mise run check`: он генерирует всё во временный каталог и сравнивает с рабочим деревом.

## Сгенерированные файлы

- `.github/workflows/hexlet-check.yml` управляется Хекслетом: не редактируй, не переименовывай и не удаляй его. В `.github/jactionlint.yaml` для него разрешено исключение только из `unpinned-uses`.
- `api/openapi.yaml` генерируется из `api/main.tsp` командой `mise run generate-api`; руками не править. Расхождение ловит `mise run check:contract` в составе `mise run check`.
- `backend/Generated/CalendarApi.cs` генерируется NSwag из `api/openapi.yaml` командой `mise run generate-api`; руками не править. Версия NSwag запинена в `dotnet-tools.json`, восстановление — `dotnet tool restore` (входит в `mise run deps`).
- `frontend/src/app/api/` генерируется ng-openapi-gen из `api/openapi.yaml` командой `mise run generate-api`; руками не править. Каталог исключён из ESLint (`ignores` в `frontend/eslint.config.js`) и Prettier (`frontend/.prettierignore`): генератор не следует их стилю.
- Обновляй `mise.lock` через `mise lock --platform linux-x64,macos-arm64`, а `frontend/package-lock.json` — через npm из `frontend/`.
- Артефакты сборки и кэши (`bin/`, `obj/`, `dist/`, `.angular/`) пересоздавай штатными командами.

## Коммиты

- `pre-commit` проверяет индекс (Prettier, ESLint, .NET, typos и секреты). Повтор: `git hook run pre-commit`.
- `commit-msg` проверяет сообщение. Повтор: `git hook run commit-msg -- "$(git rev-parse --git-path COMMIT_EDITMSG)"`.
- `pre-push` запускает полный `mise run check`.
- Формат Conventional Commits: `<type>(<scope>): <summary>`; scope обязателен. Разрешённые типы перечислены в `frontend/commitlint.config.mjs`.
- Коммит реализации ссылается на тикет, который он закрывает.
- Пример: `feat(backend): add health endpoint`.

## Agent skills

### Issue tracker

Issues are tracked as GitHub issues in `krasotun/ai-for-developers-project-387` (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Triage labels

Default canonical labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

## GitHub-агент

- Админка владельца уже существует по адресу `/admin`. Маршруты находятся в
  `frontend/src/app/app.routes.ts`, формы в `frontend/src/app/pages/admin/`,
  русские подписи в `frontend/public/i18n/ru.json`. Проверь исходники перед
  выводами о наличии функций. Не расширяй задачу без оснований.
- Для `needs-info` и `ready-for-human` повторный триаж запускает новый комментарий
  автора, начинающийся с `/agent`. Для `ready-for-agent` команда
  `/agent to-tickets` или `/agent` с замечаниями запрашивает проект тикетов.
  До согласования допускаются только метка триажа и комментарий.
  Правила меток — в `docs/agents/triage-labels.md`.
- В родительской issue `/agent approve <ID>` согласует конкретную разбивку.
  Создание дочерних issues и связей выполняет скрипт. Только отдельная команда
  `/agent implement-spec` после проверки согласования и тикетов запускает разработку.
  Родительская issue с согласованной разбивкой служит спецификацией.
- В обсуждении PR и построчном комментарии `/agent` запускает правки в текущей
  ветке PR. Решение о мерже принимает человек.
- В GitHub Actions обработчик получает согласование, проверяет права и связи
  через API до запроса модели. Используй приложенную спецификацию и тексты
  тикетов в порядке зависимостей. Следуй tdd и code-review. Верни изменения,
  результаты анализа, риск и способ отката в формате JSON из запроса.
- Обработчик применяет правки, нормализует форматирование (`mise run fix`),
  формирует коммит и запускает полный `mise run check` в отдельном задании.
  Всего три попытки: отчёт проверки возвращается модели, а следующая попытка
  продолжает предыдущий кандидат. Публикуется только зелёный снимок веткой и
  PR по шаблону; если зелёной попытки нет, PR не создаётся, а в задачу уходит
  отчёт `check_failed`. Браузерный артефакт на актуальном SHA проверяет человек
  после публикации.
- Независимое авторевью использует `REVIEW.md`. Модель, секрет и порядок
  диагностики описаны в README, раздел «GitHub-агент».
