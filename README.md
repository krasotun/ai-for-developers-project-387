# Календарь звонков

[![hexlet-check](https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/krasotun/ai-for-developers-project-387/actions)

Интегрируйте работу агентов в GitHub проект.

Приложение перенесено из проекта
[`ai-for-developers-project-386`](https://github.com/krasotun/ai-for-developers-project-386):
сервис для бронирования календаря, который владелец настраивает через админку,
а гость занимает свободный слот без регистрации.

Учебный проект Хекслета: <https://ru.hexlet.io/programs/ai-for-developers>
Как это должно работать: <https://files.hexlet.app/a/2ipc5m>

## Публичное демо

Демо развёрнуто из проекта `386` и продолжает работать без изменений:

- [забронировать встречу](https://hexlet-calendar-386-q0p0.onrender.com/booking)
- [админка владельца](https://hexlet-calendar-386-q0p0.onrender.com/admin)
- [проверка API](https://hexlet-calendar-386-q0p0.onrender.com/health)

Сервис Render `hexlet-calendar-386` относится к исходному репозиторию `386`,
а не к этому. Новый Render-сервис для `387` не создавался.

## Стек

- Angular 22, Node.js 24, Vitest
- ASP.NET Core (.NET 10), xUnit, PostgreSQL 18
- TypeSpec → OpenAPI 3.0
- mise, hk, GitHub Actions

## Установка

Установите [mise](https://mise.jdx.dev/getting-started.html), затем выполните:

```bash
git clone https://github.com/krasotun/ai-for-developers-project-387.git
cd ai-for-developers-project-387
mise trust
mise install --locked
mise exec -- hk install --mise
```

Команда `mise install --locked` установит инструменты из `mise.lock`, затем
зависимости проекта через хук `postinstall`. Последняя команда активирует
Git-хуки в текущем клоне.

## Использование

### Локальный запуск

Из корня репозитория запустите PostgreSQL (Docker Compose), затем фронтенд и API:

```bash
docker compose up -d --wait
mise run dev
```

- Фронтенд: <http://localhost:4200>.
- Админка: <http://localhost:4200/admin>.
- Проверка API: <http://localhost:5248/health>.

Данные сохраняются в томе PostgreSQL; API применяет миграции при запуске.
Для другой базы задайте строку подключения `ConnectionStrings__Calendar`.

Вместо Docker Compose и `mise run dev` можно запустить весь стек одной командой:
`mise daemons start frontend`. Фронтенд будет доступен на <http://127.0.0.1:14420>,
API — на <http://127.0.0.1:15488/health>, PostgreSQL — на `127.0.0.1:15432`.
Для остановки выполните `mise daemons stop`.

### Запуск в Docker

Из корня репозитория:

```bash
docker build -t hexlet-calendar .
docker run --rm -e PORT=8081 -p 8081:8081 hexlet-calendar
```

Интерфейс доступен на <http://localhost:8081>, админка — на
<http://localhost:8081/admin>, проверка API — на <http://localhost:8081/health>.
Если не передавать `PORT` при запуске, контейнер слушает `8080`.

Docker-образ и публичное демо работают без внешней базы. Типы встреч и записи
хранятся в памяти: при перезапуске, повторном деплое или засыпании экземпляра
данные сбрасываются. Бесплатный сервис Render засыпает после 15 минут без
запросов, поэтому первый запрос после паузы может идти дольше.

### Деплой на Render

Деплой выполняется вручную через [dashboard Render](https://dashboard.render.com/).
Ключ Render API, Render MCP и файл `opencode.json` для этого не нужны.

#### Обновление публичного демо

Демо принадлежит проекту `386` и развёрнуто на бесплатном Render из его ветки
`feat/docker-deploy`. Render собирает образ по корневому `Dockerfile` проекта
`386` и передаёт контейнеру `PORT`. Чтобы обновить демо, работайте в репозитории
[`386`](https://github.com/krasotun/ai-for-developers-project-386):

1. Запушьте изменения в `feat/docker-deploy`: `git push origin feat/docker-deploy`.
2. На [странице сервиса](https://dashboard.render.com/web/srv-dc6l80u8bjmc738ccrp0)
   запустите **Manual Deploy → Deploy latest commit**. Деплой только по пушу
   требует подключённой интеграции Render с GitHub.
3. После статуса **Live** проверьте
   [`/health`](https://hexlet-calendar-386-q0p0.onrender.com/health) и откройте
   [публичное демо](https://hexlet-calendar-386-q0p0.onrender.com/).

#### Создание нового сервиса

1. Опубликуйте ветку с `Dockerfile` на GitHub.
2. В dashboard Render выберите **New → Web Service**, подключите репозиторий и
   ветку, укажите `runtime: docker`, `plan: free` и путь `./Dockerfile`.
   Health check — `/health`.
3. После выкладки проверьте `/health` по выданному публичному URL.

### Обновление API-контракта

После изменения `api/main.tsp` выполните `mise run generate-api`. Команда обновляет
`api/openapi.yaml`, серверный код в `backend/Generated/` (NSwag) и Angular-клиент
в `frontend/src/app/api/` (ng-openapi-gen).

### Целевой сценарий бронирования

1. Владелец создаёт тип встречи: указывает уникальный идентификатор, название,
   описание и длительность.
2. Гость без регистрации выбирает тип встречи и дату в календаре на ближайшие
   14 дней. Затем выбирает свободный слот нужной длительности и подтверждает
   запись.
3. В списке предстоящих встреч владельца появляется запись с названием типа
   встречи, датой, временем начала и окончания.

## История проекта

Приложение, инфраструктура и правила работы агентов перенесены из проекта `386`
одним импорт-коммитом. Исходная точка: коммит
[`8781ad5`](https://github.com/krasotun/ai-for-developers-project-386/commit/8781ad5).

- [Исходный репозиторий `386`](https://github.com/krasotun/ai-for-developers-project-386)
- [Спецификация: правила бронирования и критерии приёмки (#4)](https://github.com/krasotun/ai-for-developers-project-386/issues/4)
- [Карта решений (#5)](https://github.com/krasotun/ai-for-developers-project-386/issues/5)
  - [#6 Что могут владелец календаря и гость?](https://github.com/krasotun/ai-for-developers-project-386/issues/6)
  - [#7 Какие старты доступны в 14-дневном окне?](https://github.com/krasotun/ai-for-developers-project-386/issues/7)
  - [#8 Что происходит при примыкании и конфликте записей?](https://github.com/krasotun/ai-for-developers-project-386/issues/8)
  - [#9 Какой HTTP-контракт нужен календарю?](https://github.com/krasotun/ai-for-developers-project-386/issues/9)
  - [#10 Как проверить календарь через API и браузер?](https://github.com/krasotun/ai-for-developers-project-386/issues/10)

Отдельных ADR-файлов в исходном проекте не было: решения остаются
в issue #5–#10 исходного репозитория. Термины проекта собраны в
[`GLOSSARY.md`](GLOSSARY.md).

## GitHub-агент

В репозитории установлен [OpenCode Agent](https://github.com/apps/opencode-agent).
Воркфлоу [`.github/workflows/opencode.yml`](.github/workflows/opencode.yml)
запускается по комментарию в issue.

- **Событие:** `issue_comment`, только `types: [created]`. Комментарии в PR и
  fork-PR агента не запускают.
- **Команды:** `/oc` или `/opencode`, например `/oc explain this issue`.
  Других команд CLI OpenCode 1.19.6 не понимает: `/oc` и `/opencode` зашиты в
  него, вход `mentions` не читается.
- **Версия:** оба воркфлоу устанавливают CLI `1.19.6` через общий action с
  проверкой SHA-256. Команда `opencode github` доступна в OpenCode 1.
  [Установка OpenCode](.github/actions/install-opencode/action.yml)
- **Автор:** owner, member или collaborator. Комментарии ботов игнорируются.
  Action дополнительно требует право `write` или `admin`.
- **Модель:** `opencode/big-pickle`, ключ хранится в GitHub Actions Secret
  `OPENCODE_API_KEY`.
- **Права:** `contents: read`, `id-token: write`; checkout выполняется с
  `persist-credentials: false`. OIDC-токен обменивается на токен установки
  GitHub App, поэтому комментарии и PR создаются от имени приложения.
- **Ограничения:** тайм-аут 30 минут; запуски по одному issue
  сериализуются через `concurrency`.
- **Результат:** ответ в issue и ссылка на прогон в Actions. Если агент
  изменил код, он создаёт ветку и pull request.

При переносе командного воркфлоу в репозиторий без GitHub App можно использовать
режим `use_github_token: true`. Для создания веток и PR через `GITHUB_TOKEN`
нужны `contents: write`, `pull-requests: write`, `issues: write` и checkout с
`persist-credentials: true`.

Ссылки: [документация OpenCode GitHub](https://opencode.ai/docs/github/),
[установка GitHub App](https://opencode.ai/docs/github/#installation),
[параметры `model`](https://opencode.ai/docs/github/#configuration),
[страница OpenCode GitHub App](https://github.com/apps/opencode-agent),
[ключи провайдеров](https://opencode.ai/docs/providers/).

### Проверка настройки

На свежем раннере агент прочитал `AGENTS.md` и `docs/agents/` и корректно назвал
контекст проекта ([#9](https://github.com/krasotun/ai-for-developers-project-387/issues/9),
[успешный прогон](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/48975790882)).
Он указал трекер `krasotun/ai-for-developers-project-387`, скиллы
Issue tracker / Triage labels / Domain docs и обязательную команду проверки
`mise run check`.

### Автотриаж новых issues

Автотриаж запускается при открытии issue (`issues.opened`). Воркфлоу допускает
авторов с ролью `OWNER`, `MEMBER` или `COLLABORATOR` и пропускает ботов. OpenCode
проверяет, что у автора есть право `write` или `admin`. Внешние issues остаются
на ручной разбор. [Воркфлоу автотриажа](.github/workflows/opencode-triage.yml)

Агент читает правила проекта, выбирает одну метку триажа и объясняет выбор
коротким комментарием на языке issue. Его работа ограничена меткой и комментарием.

- `needs-info` — нужны детали. Агент уточняет, каких сведений не хватает.
- `ready-for-agent` — задача готова к реализации агентом. В комментарии он
  предлагает краткий план и указывает, какие файлы могут потребовать изменений.
- `ready-for-human` — нужны решения, доступы или ручная проверка.
- `needs-triage` — агенту не хватило оснований для уверенной классификации.
- `wontfix` — задачу решили не брать в работу. Метку ставит человек.

Воркфлоу пропускает issues, открытые с `needs-info`, `ready-for-agent`,
`ready-for-human` или `wontfix`. Чтобы сохранить классификацию скилла, передайте
`--label` сразу при создании issue. Issues с начальной меткой `needs-triage`
проходят автотриаж при открытии. Добавление метки к существующему
issue повторный запуск не вызывает. [Справочник меток](docs/agents/triage-labels.md)

Автотриаж использует `GITHUB_TOKEN` (`USE_GITHUB_TOKEN: 'true'`) с правами
`contents: read` и `issues: write`. Метка и комментарий добавляются от имени
`github-actions[bot]`. Тайм-аут составляет 15 минут. Запуски по одному issue
выполняются последовательно.

Проверка на `main`: issue без деталей
([#16](https://github.com/krasotun/ai-for-developers-project-387/issues/16))
получил `needs-info`, специфицированный
([#17](https://github.com/krasotun/ai-for-developers-project-387/issues/17)) —
`ready-for-agent`, а issue, открытый сразу с `ready-for-agent`
([#18](https://github.com/krasotun/ai-for-developers-project-387/issues/18)),
был пропущен. Ветки и PR после прогонов не появились.

## Quality gates

### Основной прогон

Из корня репозитория запустите PostgreSQL и выполните:

```bash
docker compose up -d --wait
mise run check
```

HTTP-тесты создают отдельные базы. Если PostgreSQL уже запущен через
`mise daemons` или на другом порту, задайте `CALENDAR_TEST_POSTGRES` — строку
подключения к служебной базе с правом `CREATEDB`. Для daemons:
`Host=127.0.0.1;Port=15432;Database=postgres;Username=postgres`.

| Что проверяется                     | Инструменты                                                                                                            |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Backend                             | Сборка с предупреждениями как ошибками, `dotnet format`, xUnit (smoke и полный набор HTTP-тестов), Coverlet.           |
| Frontend                            | Сборка Angular с проверкой шаблонов и размеров бандлов, ESLint для TypeScript и шаблонов, Stylelint, Prettier, Vitest. |
| Зависимости и архитектура фронтенда | Knip в режиме `--dependencies`; dependency-cruiser проверяет циклы и правила слоёв.                                    |
| API-контракт                        | Vacuum проверяет OpenAPI; `check:contract` сверяет три сгенерированных артефакта с TypeSpec.                           |
| SQL-миграции                        | Squawk проверяет миграции для PostgreSQL 18, sqruff — синтаксис и стиль.                                               |
| Документация                        | rumdl проверяет `README.md`, typos ищет опечатки, agnix проверяет корневой `AGENTS.md`.                                |

### Браузерный тест

Playwright запускает Angular и настоящий API, проверяет сценарий бронирования,
а axe-core проверяет доступность расписания. Тест запускается отдельно в CI.
Для локального прогона создайте пустую базу в PostgreSQL из Docker Compose:

```bash
docker compose exec postgres createdb -U postgres calendar_e2e
mise exec -- npm exec --prefix frontend -- playwright install chromium
export CALENDAR_E2E_POSTGRES='Host=localhost;Database=calendar_e2e;Username=postgres'
mise run frontend:e2e
docker compose exec postgres dropdb -U postgres calendar_e2e
```

Для PostgreSQL из `mise daemons` используйте `mise exec postgres@18 -- createdb`
и `dropdb` с параметрами `-h 127.0.0.1 -p 15432 -U postgres calendar_e2e`.
В `CALENDAR_E2E_POSTGRES` укажите `Host=127.0.0.1;Port=15432`.

### Git-хуки и CI

- **`pre-commit`** проверяет подготовленные файлы через Prettier, ESLint,
  `dotnet format` и typos; Betterleaks ищет секреты в индексе.
- **`commit-msg`** проверяет формат Conventional Commits через commitlint.
- **`pre-push`** запускает `mise run check`.
- **GitHub Actions** на push и pull request запускает `mise run check` и
  браузерный тест, публикует отчёты Cobertura в артефакте `coverage`, проверяет
  workflow и настройки Dependabot через jactionlint, сообщения через commitlint
  и коммиты на секреты через Betterleaks.

Дополнительно на pull request запускаются проверки относительно базы PR:

| Локальная команда              | Условие прохождения                                                                                             |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `mise run check:api-breaking`  | oasdiff не обнаружил ломающих изменений OpenAPI.                                                                |
| `mise run check:diff-coverage` | diff-cover: не менее 80% покрытия изменённых строк по отчётам обеих частей. Сначала запустите `mise run check`. |
| `mise run frontend:mutation`   | StrykerJS: мутационный балл от 60% для изменённых исходников Angular.                                           |

Локально эти команды сравнивают изменения с `origin/main`; другую базу можно
задать через `QUALITY_BASE`.

### Плановые проверки и Хекслет

OSV-Scanner проверяет `frontend/package-lock.json` отдельно: по понедельникам
и вручную через **Actions → security → Run workflow**. Локальный запуск:

```bash
mise exec -- osv-scanner scan source --config=osv-scanner.toml \
  --lockfile=frontend/package-lock.json
```

Dependabot еженедельно предлагает обновления npm, NuGet и GitHub Actions
с задержкой семь дней.

Автоматические тесты Хекслета запускаются при push веток и тегов. За них отвечает
`.github/workflows/hexlet-check.yml` — не удаляйте и не переименовывайте ни его,
ни репозиторий.

## О Хекслете

[Хекслет](https://ru.hexlet.io/) — школа программирования: авторские программы
обучения с практикой, поддержкой наставников и реальными проектами, которые
остаются в резюме. Этот репозиторий — один из таких проектов.
