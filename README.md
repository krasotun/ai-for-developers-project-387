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
Ключ Render API и Render MCP для этого не нужны.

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

[Команды](.github/workflows/agent.yml), [триаж](.github/workflows/agent-triage.yml)
и [ревью](.github/workflows/agent-review.yml) используют прямой
[API DeepSeek](https://api-docs.deepseek.com/quick_start/pricing).
Модель `deepseek-flash` задана в [клиенте](.github/scripts/agent-model.mjs).
Клиент отправляет запросы напрямую в Chat Completions. Сессии и полные
диалоги не публикуются. Для проверки доступны комментарии, изменения в PR,
логи Actions и загруженные артефакты.
Отдельное приложение GitHub и установка CLI модели не требуются.

### Настройка

В Settings → Secrets and variables → Actions задайте два секрета.

- `DEEPSEEK_API_KEY` — ключ проекта с доступным балансом. Проверьте тариф
  и бюджет до запуска. Провайдер получает текст задач, обсуждения, документацию,
  а для работы с PR и кодом также diff или запрошенные файлы. Не помещайте
  секреты в эти данные.
- `AGENT_PAT` — fine-grained PAT на этот репозиторий с правами записи Contents,
  Issues и Pull requests. Обновляйте каждые 90 дней. Публикация от имени
  владельца токена запускает CI и независимое ревью. Токен используется
  только в отдельном задании публикации.

### Команды вызова (mentions)

Команду начинайте с первого символа нового комментария. У автора задачи и
участника, запрашивающего работу, проверяются права записи. При повторном
запуске проверяются также права инициатора перезапуска. Боты исключены.

| Событие или команда | Результат |
| --- | --- |
| Открыта issue | Классификация по [правилам](docs/agents/triage-labels.md) |
| Автор отвечает `/agent` с уточнением в `needs-info` или `ready-for-human` | Повторный триаж |
| `/agent to-spec` | Проект спецификации по [навыку Мэтта Покока](https://github.com/mattpocock/skills/blob/abeeaf95660ba9e8b7c753eb38f441ca707a8823/skills/engineering/to-spec/SKILL.md) |
| `/agent to-tickets <ID спецификации>` | Согласование опубликованной спецификации и запрос разбивки |
| Без отдельного проекта спецификации — `/agent to-tickets` или `/agent` с замечаниями в `ready-for-agent` | Проект тикетов до публикации |
| `/agent approve <ID>` | Публикация согласованных дочерних задач и зависимостей |
| `/agent implement-spec` в родительской issue | Проверка согласования и реализация |
| `/agent` с замечанием в обсуждении PR или под строкой diff | Исправление в текущей ветке PR |

При триаже агент получает README и список файлов проверяемого коммита.
Перед классификацией он должен прочитать из Git хотя бы один файл кода
или конфигурации. На триаж отводится до четырёх запросов к модели, включая
до трёх раундов чтения по 25 файлов, суммарно до 120 000 символов. Если агент
ошибся, автор может повторить триаж командой `/agent` без ручной смены
метки до публикации дочерних задач.

При реализации агент тоже сначала читает исходники и только потом
возвращает правки. Если фрагмент `before` не совпал с файлом, обработчик
отправляет модели точный текст файла и просит повторить правки. Кандидат
собирается только после того, как все правки применились.

Согласование относится к последнему проекту и исходному тексту задачи.
Если публикация тикетов прервалась, повторите согласование того же ID.
Обработчик проверяет опубликованные задачи и связи перед продолжением.
Изменённое согласование, посторонние дочерние задачи или расхождение связей
останавливают реализацию. Правила скиллов загружаются из
[закреплённой ревизии](.github/scripts/install-agent-skills.sh).

### Расписание GitHub Actions

Все три процесса запускаются еженедельно из `main`. Для ручного запуска
откройте ссылку в таблице, нажмите **Run workflow** и выберите `main`.

| Workflow | День | МСК | UTC | Результат |
| --- | --- | --- | --- | --- |
| [Agent - Проверка зависимостей](https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/security.yml) | Понедельник | 08:17 | 05:17 | OSV-Scanner проверяет зависимости фронтенда без вызова DeepSeek |
| [Agent - Сводка по задачам](https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/agent-digest.yml) | Понедельник | 09:23 | 06:23 | DeepSeek публикует сводку в Summary |
| [Agent - Аудит Lighthouse](https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/agent-audit.yml) | Вторник | 14:00 | 11:00 | DeepSeek анализирует отчёт и предлагает действия. Для новой находки создаётся issue |

### Отчёт о проверке аудита за 14 декабря 2026 года

Оба запуска выполнены вручную из `main` на одном коммите
[`e0d1bd5`](https://github.com/krasotun/ai-for-developers-project-387/commit/e0d1bd52e83e6b23dc7e0337474928b8a8f7f23b).
В обоих запусках успешно завершились `report` и `analyze`.
Вывод DeepSeek доступен в **Summary**, отчёт — в **Artifacts → lighthouse-report**.

1. [Первый запуск (`demo`)](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49338908037)
   сохранил учебный отчёт с LCP 5200 мс и создал [задачу #45](https://github.com/krasotun/ai-for-developers-project-387/issues/45).
   Значение синтетическое, дефект приложения не подтверждён.
2. [Повторный запуск (`replay`)](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49339017146)
   повторно проанализировал тот же файл. В трекере осталась одна задача по находке.

Оба файла `page.report.json` побайтово совпали. Их SHA-256 —
`500c6b79df81b16620ade352e7368a03407740086035c5c84f6f4a85dc7f5752`.

### Сводка по задачам

При ручном запуске можно указать фокус разбора в поле `prompt`. Агент получает
номера, заголовки, метки, дату обновления и число блокировок из последних
100 записей трекера, исключая PR. Задачи не меняются.

### Еженедельный аудит Lighthouse

По расписанию используется режим `live`. При ручном запуске доступны три режима.

- `live` — мобильный замер [страницы бронирования](https://hexlet-calendar-386-q0p0.onrender.com/booking).
  Переменная репозитория `APP_URL`
  позволяет указать другую публичную HTTPS-страницу без параметров и фрагмента.
- `demo` — учебный отчёт с LCP 5200 мс. Синтетические данные явно отмечены
  в отчёте, выводе и задаче. Они не подтверждают дефект приложения.
- `replay` — анализ сохранённого отчёта без нового замера. В `run_id` укажите
  номер успешного запуска этого же процесса из `main` из адреса после `/runs/`.

Задание `report` сохраняет JSON и для реального замера HTML в артефакте
`lighthouse-report` на 30 дней. Затем `analyze` вызывает `deepseek-flash`
с ключом `DEEPSEEK_API_KEY`. Сбой анализа или публикации завершает запуск
с ошибкой, сохраняя отчёт. Вывод агента и ссылка на задачу доступны в Summary.

Скрипт выбирает худшую из оценок LCP, CLS и TBT ниже 0,9. Если таких нет,
он ищет рекомендацию с нулевой оценкой и максимальной ожидаемой экономией
LCP от 250 мс. Агент сравнивает находку с выборкой до 100 задач.
Перед созданием issue с меткой `needs-triage` скрипт проверяет открытые
и закрытые задачи по маркеру из URL, идентификатора находки и признака
учебного примера. При отсутствии находок задача не создаётся.

Для проверки запустите `demo`, затем `replay` с ID первого запуска.
Сравните SHA-256 JSON в обоих Summary. При первой публикации появится
«Создана задача», при повторе — «Задача уже существует» с тем же номером.

### Проверки и публикация

Модель получает список файлов исходного коммита и до восьми раундов чтения
текстовых файлов. Она возвращает JSON с точными заменами. Выполнение команд
моделью и правки `.github`, `mise.toml` и `mise.lock` не поддерживаются.
Для согласованной группы тикетов создаётся один коммит.

Цикл состоит из трёх попыток. Каждая попытка идёт в двух заданиях: `model`
вызывает API и не выполняет код, `verify` применяет правки без секретов,
нормализует форматирование командой `mise run fix`, собирает коммит из
полученного дерева и выполняет полный `mise run check` с PostgreSQL.
Отчёт проверки возвращается модели в следующей попытке: задачи с ошибкой и
фрагмент лога без шума. Попытки 2 и 3 продолжают предыдущий кандидат, а не
начинают с нуля, и не расходуют лимит команд PR. Инфраструктурный отказ
(`Connection refused`, сеть, OOM) останавливает цикл и не тратит попытку
модели.

Проверенная попытка передаётся дальше артефактом: публикация собирает из
неё тот же коммит, сверяет SHA и допуск, проверяет ветку и отправляет
изменения с защитой от конкурентного обновления. PR содержит номер успешной
попытки и файлы, изменённые форматтером. Если зелёной попытки нет,
PR не создаётся, а в задачу публикуется последний отчёт `check_failed`
со ссылкой на журнал запуска.

[Независимое ревью](REVIEW.md) запускается при открытии, обновлении,
повторном открытии и переводе PR из черновика в готовое состояние. Проверяются
автор с правами записи, ветка этого репозитория, база main и актуальный head.
Комментарии ревью содержат SHA и ссылку на запуск. Браузерный артефакт
проверяет человек на текущем SHA. Решение о слиянии принимает человек.

### Как запросить правки после ревью

[Обработчик команд](.github/workflows/agent.yml) запускает исправление,
если новый опубликованный комментарий начинается с `/agent`. Есть два способа.

1. В **Conversation** оставьте отдельный комментарий к PR, например
   `/agent Проверь в браузере, что «Записаться» по-прежнему открывает /booking.`
2. В **Files changed** нажмите **+** у нужной строки и опубликуйте комментарий,
   например `/agent Проверь переход с клавиатуры через Enter.` Вместе с текстом
   агент получит путь к файлу, номер строки и фрагмент diff.

Обычное замечание, редактирование старого комментария и общий текст
**Submit review** сами по себе не запускают исправление. Для построчной
команды в черновике ревью сначала опубликуйте ревью.

В Actions найдите `Agent command PR-<номер>`. После успешной проверки
в **Commits** того же PR появится коммит `fix(pr): address feedback on #…`.
Сверьте ветку, SHA и diff. Новый коммит запускает CI и независимое ревью.
На оба способа вместе отведено три команды на PR. При четвёртой проверьте
комментарий «Нужен человек», причину `limit_exhausted`, SHA и ссылку на лог.
В задании первой попытки шаг `Generate changes` должен быть пропущен.

### Проверка цикла на задаче №47

В [задаче №47](https://github.com/krasotun/ai-for-developers-project-387/issues/47) владелец календаря хочет перейти в админку
из карточки «Возможности». Ссылка в шапке уже была. Поэтому тест должен
падать, если в самой карточке нет ссылки «Открыть админку» или её адрес
подменён на `/booking`. Основная кнопка гостя «Записаться» должна сохранить
переход на `/booking`.

1. Первую разбивку без отдельного запуска навыка оставили без согласования.
   После [подключения навыка](https://github.com/krasotun/ai-for-developers-project-387/pull/48) отправили
   [`/agent to-spec`](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707294610).
   В [логе DeepSeek](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49343945384) виден `Skill: to-spec`.
2. Проверили [спецификацию](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707315328)
   и [согласовали её ID](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707324439).
   [Запуск to-tickets](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49344156518) предложил
   [одну задачу](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707346082).
3. После [согласования разбивки](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707357292)
   обработчик [связал](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707382477)
   [тикет №49](https://github.com/krasotun/ai-for-developers-project-387/issues/49) с родительской задачей.
   Только затем отправили [`/agent implement-spec`](https://github.com/krasotun/ai-for-developers-project-387/issues/47#issuecomment-7707397742).

В [первом прогоне реализации](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49344689322)
агент открыл [PR №50](https://github.com/krasotun/ai-for-developers-project-387/pull/50) с первой попытки.
[Контрольный эксперимент](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707589791)
провели отдельно после генерации. На одном и том же тесте Home старый
шаблон и ссылка с ошибочным адресом дали `1 failed, 1 passed`. В обоих
случаях тест не нашёл ссылку на админку внутри карточки. На шаблоне
из [488d78e](https://github.com/krasotun/ai-for-developers-project-387/commit/488d78e5b8e285b6d76faa374916dbc81945497f)
прошли оба теста.

[Первое независимое ревью](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707506471)
не нашло дефектов. Дополнительные проверки запросили в том же PR.

- [Команда в обсуждении](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707516237)
  запустила DeepSeek, но [обработка прервалась](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707549738)
  с `agent_failed`. Коммита не было. Эта попытка вошла в лимит.
- [Комментарий к строке](https://github.com/krasotun/ai-for-developers-project-387/pull/50#discussion_r4917072691)
  указал на то, что `querySelector` возвращал первую подходящую ссылку
  и компонентный тест пропускал дубль.
  В [e0f15b4](https://github.com/krasotun/ai-for-developers-project-387/commit/e0f15b4554e9dde4d7d1d2003c6e0cdc179bb8b9)
  агент проверил количество ссылок. [Повтор эксперимента](https://github.com/krasotun/ai-for-developers-project-387/pull/50#discussion_r4917125510)
  с двумя ссылками дал `Expected 1, Received 2`, с одной прошли оба теста.
- [Третья команда в обсуждении](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707576597)
  уточнила файлы и ожидаемый результат. [Второе исправление](https://github.com/krasotun/ai-for-developers-project-387/commit/b0ac60b9dac7cdfd2bc7912cfa3aa788535927bd)
  добавило переход по Enter и проверку гостевого маршрута после клика.
  Оба коммита агент отправил в `agent/issue-47-49344689322`.

[Четвёртая команда](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707707710)
получила [отказ `limit_exhausted`](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707746372)
при 3 из 3. В [логе](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49346911207/attempts/1)
шаг `Generate changes` пропущен. SHA остался `b0ac60b9dac7cdfd2bc7912cfa3aa788535927bd`.

[Повторное ревью](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707723277)
подтвердило исправления. На том же SHA прошли [CI](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49346838985)
и четыре [браузерных сценария](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49346838985/artifacts/16788662712).
После клика проверяются URL, заголовок админки и область «Предстоящие записи».
Проверены также Enter, переход гостя на страницу «Запись» и бронирование
с сохранением непересекающихся слотов.

**Вывод.** Агент справился с небольшим изменением с первой попытки, но
первое ревью пропустило слабое место теста. Дублирование ссылки показало,
что зелёный тест не гарантировал уникальность. Для повторного запроса
пригодились точный путь и ожидаемый результат. По логу первой неудачи
нельзя установить, почему обработка ответа прервалась.

[Решение о слиянии](https://github.com/krasotun/ai-for-developers-project-387/pull/50#issuecomment-7707796126)
зафиксировали до [слияния №50](https://github.com/krasotun/ai-for-developers-project-387/commit/0aeae0d6dd38a3a9f21832100ab6d156a0c2cc69).
Основной риск — дублирование ссылки или изменение пути гостя. Для отката
выполните `git revert 0aeae0d` и повторите CI. Откат охватывает шаблон,
стили, переводы и тесты. API и данные не менялись.

#### Результат release-please

[Первый запуск после слияния №50](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49347706920)
завершился со статусом `success`, но в журнале есть
`untagged, merged release PRs outstanding`.
Уже слитый [PR №23](https://github.com/krasotun/ai-for-developers-project-387/pull/23)
оставался с меткой `autorelease: pending` без тега версии.

На коммит слияния №23 поставили [тег v1.0.0](https://github.com/krasotun/ai-for-developers-project-387/tree/v1.0.0)
и сняли метку. [Повторный запуск](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/49349953185/attempts/2)
создал [release-PR №52 для версии 1.1.0](https://github.com/krasotun/ai-for-developers-project-387/pull/52).
В списке изменений есть переход в админку из №50 и ссылки на №47 и №49.
Результат проверили по содержимому PR. Публикация GitHub Release отключена
в [настройках workflow](.github/workflows/release-please.yml).

### Диагностика

Таймаут вызова модели составляет 5 минут для триажа, 15 для ревью и 30 для
изменений. На один PR разрешены 3 команды исправления и 5 ревью, включая
перезапуски.
В Actions откройте Summary и логи задания. Проверьте наличие секрета при
`infra`, длительность при `timeout`, HTTP-статус и формат ответа при
`agent_failed`. При `limit_exhausted` продолжайте вручную.
Для проверки обработчиков без API-ключей выполните `mise run check:workflows`.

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

Playwright запускает Angular и настоящий API, проверяет переходы
с главной и бронирование. axe-core проверяет доступность расписания.
Браузерные тесты запускаются отдельно в CI.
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
