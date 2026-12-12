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
В [воркфлоу команд](.github/workflows/opencode.yml) можно вызвать агента из GitHub
командой `/oc` или `/opencode`.

| Где оставить команду | Событие                       | Результат                                                                       |
| -------------------- | ----------------------------- | ------------------------------------------------------------------------------- |
| Комментарий к issue  | `issue_comment`               | Агент готовит изменения и открывает PR                                          |
| Обсуждение PR        | `issue_comment`               | Агент вносит правки в текущую ветку PR                                          |
| Строка в diff PR     | `pull_request_review_comment` | Агент получает файл, строку и diff из комментария и вносит правки в ту же ветку |

Команды принимаются от людей с правом `write` или `admin`. Правки разрешены
для открытых PR из веток этого репозитория в `main`. Ответы ботов и комментарии
без отдельной команды пропускаются. CLI 1.19.6 устанавливается с проверкой
SHA-256. Интерактивный агент получает токен GitHub App через OIDC. Токен
раннера, доступный `gh`, имеет права чтения. Модель `opencode/big-pickle`
использует секрет Actions `OPENCODE_API_KEY`.
[Воркфлоу установки CLI](.github/actions/install-opencode/action.yml)

### Реализация и принятие PR

1. В исходном issue укажите согласованную спецификацию, прямую ссылку на
   комментарий о согласовании и связанные тикеты. Например, `/oc загрузи
скилл implement-spec для спецификации #N и её тикетов`. Скиллы
   устанавливаются на раннер из закреплённого коммита вместе с лицензией MIT.
   [Скрипт установки скиллов](.github/scripts/install-opencode-skills.sh)
2. Проверьте заполненный [шаблон PR](.github/pull_request_template.md),
   результаты CI и замечания независимого ревьюера. Подтверждённую ошибку
   передайте агенту через `/oc`. Если замечание ошибочно, объясните решение в
   обсуждении. После нового push проверьте обновлённое поведение и результаты CI.
3. Скачайте `browser-pr-<номер>-<sha>-<попытка>` из задания `browser-head`.
   В `result.json` ожидаемый и фактический SHA должны совпадать с текущим head
   PR, а `outcome` должен быть `success`. Откройте HTML-отчёт или trace
   Playwright, проверьте основной и соседний сценарии.
4. После проверок зафиксируйте решение о мерже в PR. Для squash проверьте
   итоговое сообщение коммита в формате `type(scope): summary`.
   При исправлении сообщения действуйте в рабочей ветке до мержа.
5. После мержа в `main` проверьте запуск `release-please` и созданный или
   обновлённый release-PR с версией и changelog.

### Независимое авторевью

[Воркфлоу авторевью](.github/workflows/opencode-review.yml) выполняется при
открытии, обновлении, повторном открытии и выводе PR из черновика. Он принимает
доверенных авторов и PR приложения OpenCode из веток этого репозитория.
Fork-PR проходят CI без секрета модели. Авторевью получает [критерии
календаря](REVIEW.md) из базового коммита, читает связанные задачи, обсуждение,
diff и доступные статусы проверок. Незавершённый CI отмечается в результате.
Изолированная сессия CLI не получает токен GitHub и не может использовать
инструменты. Отдельный шаг публикует комментарий через `gh pr comment`, предварительно
сверяя head SHA. Комментарий ревьюера сам по себе правки не запускает.

### Лимиты запусков

На один PR доступны три команды человека суммарно по двум каналам и пять
отдельных авторевью. Команды ждут своей очереди. Новая версия PR отменяет
устаревшее ревью. Источник бюджета — история GitHub Actions, включая предыдущие
попытки заданий. Допущенные отменённые прогоны и тайм-ауты тратят попытку,
как и повторный запуск задания агента. Новый push сохраняет бюджет.
При удалении истории точность счётчика ограничена оставшимися записями.

Интерактивный вызов ограничен 30 минутами, авторевью — 15 минутами. Если работа
не может продолжаться, отчёт содержит причину `limit_exhausted`, `timeout`,
`infra` или `agent_failed`, последний доступный SHA и ссылку на Actions.
При `limit_exhausted` вызова модели нет. Дальнейшее действие определяет человек.

### Настройки репозитория и проверка GitHub

После мержа настройки цикла владелец выбирает для `main` обязательные
`check` и `browser-head`, использование PR и запрет удаления и force push.
Если настройки защиты недоступны, перед мержем вручную проверьте оба статуса
и оставьте запись о решении. Авторевью служит дополнительной проверкой.

Для [release-please](.github/workflows/release-please.yml) в **Settings →
Actions → General → Workflow permissions** включите **Allow GitHub Actions to
create and approve pull requests** и сохраните права чтения по умолчанию.
При ошибке создания PR проверьте эту настройку и повторите запуск.
Если CI или авторевью не стартовали, проверьте источник токена и уведомление
о подтверждении запуска в PR. Для OpenCode App проверьте установку приложения
и права автора команды. Первый PR с самим воркфлоу авторевью проходит ручное
ревью, пока критерии и скрипты ещё отсутствуют в базовой ветке.
[Документация OpenCode GitHub](https://opencode.ai/docs/github/),
[документация Release Please](https://github.com/googleapis/release-please-action).

На отдельном учебном PR с правкой документации проверьте оба канала команды,
коммиты в той же ветке, повторный CI и актуальный браузерный артефакт. После
трёх допущенных команд отправьте четвёртую и сохраните ссылку на отчёт об отказе.
Для проверки авторевью дождитесь его публикации хотя бы на одном SHA и
проверьте отмену устаревшего запуска при обновлении PR.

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

## Еженедельный аудит Lighthouse

[Воркфлоу opencode-audit](.github/workflows/opencode-audit.yml) проверяет
[страницу бронирования проекта 386](https://hexlet-calendar-386-q0p0.onrender.com/booking)
по вторникам в 14:00 по Москве (`0 11 * * 2` в UTC). GitHub может задержать
запуск. Расписание действует после попадания файла в `main`. Для смены страницы
задайте переменную репозитория `APP_URL` с прямым публичным HTTPS-адресом
без параметров и фрагмента.

### Ручной запуск

В [Actions → opencode-audit](https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/opencode-audit.yml)
выберите **Run workflow**, ветку `main` и режим.

- `live` — мобильный замер Lighthouse. Этот режим используется и по расписанию.
- `replay` — повторный анализ того же отчёта. В `run_id` укажите число из
  адреса успешного запуска этого воркфлоу в `main` после `/actions/runs/`.
- `demo` — учебный JSON с синтетическим LCP 5200 мс. В заголовке задачи
  появится `[Учебная]`, в описании — предупреждение о том, что дефект
  приложения не подтверждён.

Флажок `report_only` сохраняет отчёт без обращения к OpenCode и без записи
в Issues. Такой запуск можно позже обработать через `replay`, сняв флажок.
На странице запуска в **Artifacts → lighthouse-report** доступны JSON и
для реального замера HTML в течение 30 дней. Отчёты создаются в `RUNNER_TEMP`
до анализа. На сбор отведено 8 минут, на анализ — 12. Аудиты идут по одному.

### Вывод агента и задачи

Скрипт выбирает худшую из оценок Lighthouse ниже 0,9 для LCP, CLS и TBT.
Если все три оценки выше или равны 0,9, он ищет рекомендацию с нулевой
оценкой и наибольшей ожидаемой экономией LCP от 250 мс. Это пороги проекта.
OpenCode получает в prompt измерения и до 100 последних задач для поиска
совпадений по смыслу. Модель `opencode/big-pickle` использует
`OPENCODE_API_KEY`. Токен GitHub доступен только шагам работы с GitHub.
Для чтения нужны `contents: read` и `actions: read`, для публикации —
`issues: write`.

Результат доступен в **Summary** запуска и в issue «Журнал Lighthouse-аудитов»,
где обновляется последний вывод, в том числе при отсутствии находок.
Для новой проблемы создаётся отдельная задача с меткой `needs-triage`,
измерениями, предложением агента и ссылкой на запуск. Решение принимает человек.
Перед публикацией скрипт сверяет адрес, идентификатор проверки и признак
учебного отчёта со всеми открытыми и закрытыми задачами. При совпадении
журнал ссылается на существующую задачу без повторного комментария.

### Что удалось проверить

12 декабря 2026 года локальный запуск Lighthouse 13.8.0 на публичном демо
дал 91/100 за производительность, LCP 2618 мс и TBT 184 мс. Это один замер.
Скрипт выбрал LCP. Тесты с имитацией ответов OpenCode и GitHub проверяют
повторную публикацию и обработку закрытой задачи.

При настройке пришлось разделить сбор отчёта и анализ, поскольку закончились
токены OpenCode. Для проверки дублей добавлен `replay` — новый замер на Render
может дать другие значения и сменить приоритет проверки. Полный запуск
из `main`, создание задачи агентом и повторный запуск в GitHub пока не проверены.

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
