# План: OpenCode GitHub в `ai-for-developers-project-387`

Статус: `выполнен` — реализация завершена 2026-12-12.
Репозиторий: `krasotun/ai-for-developers-project-387`, ветка `main`.
Дата: 2026-12-12.

> План сохранён как исторический документ. Первоначальный черновик воркфлоу
> использовал composite action; в ходе выполнения он заменён на явную
> установку CLI. Отклонения перечислены в разделе 13.

## 1. Цель

Подключить к проекту `387` GitHub-агента OpenCode так, чтобы доверенный
участник мог командой в issue запускать агента в GitHub Actions, а результат
и прогон были видны в issue и Actions. Проверки, права и документация должны
соответствовать требованиям Хекслета.

## 2. Что уже проверено

- Репозиторий публичный, `main` не защищена; текущий HEAD — `641e565`.
- В `.github/workflows/` уже есть `ci.yml`, `security.yml`, `hexlet-check.yml`;
  `jactionlint` включён в `mise run check` и требует pinned `uses`.
- В GitHub Secrets сейчас только `HEXLET_ID`; ключа модели нет.
- В репозитории нет `.opencode/skills/`. Под «скиллами первого проекта»
  понимаются правила из `AGENTS.md` и `docs/agents/`: issue tracker, triage
  labels, domain docs.
- Локальный OpenCode — `2.5.1`, в нём нет подкоманды `opencode github`.
  GitHub-интеграция осталась в OpenCode 1. Поэтому воркфлоу нельзя вешать на
  `anomalyco/opencode/github@latest`: нужен pin на V1-тег.
- `anomalyco/opencode` v1.19.6 содержит `github/action.yml` и `opencode github run`.
  Composite action ставит CLI скриптом `https://opencode.ai/install`, а этот
  скрипт устанавливает только OpenCode 1 и отказывается ставить 2.x. Поэтому
  `latest`-релиз (2.5.1) не ломает action, но версию V1 всё равно фиксируем
  через `VERSION`.
- Исходник `github/index.ts` v1.19.6 проверен:
  - команда принимается только как отдельное слово `/oc` или `/opencode`;
  - `assertPermissions()` запрашивает `repos.getCollaboratorPermissionLevel`
    и требует `write`/`admin` (кроме режима `use_github_token`);
  - вход `mentions` нигде не читается: hardcode `/oc` и `/opencode`;
  - вход `share` объявлен, но помечен deprecated и игнорируется;
  - installation token подставляется в `git` через
    `http.https://github.com/.extraheader`, поэтому
    `persist-credentials: false` не мешает агенту пушить ветки.
- GitHub App `OpenCode Agent` существует: <https://github.com/apps/opencode-agent>.
  Факт установки на репозиторий нужно проверить первым прогоном.
- **Найден блокер для свежего раннера.** `opencode.json` содержит remote MCP
  Render с заголовком `{file:~/.config/opencode/render-api-key}`. На чистой
  машине файла нет, и OpenCode 1.19.6 падает ещё до запуска агента:
  `Configuration is invalid ... bad file reference`. Агенту в CI Render MCP
  не нужен, поэтому блок MCP удаляется из конфигов совсем (см. этап 1), а
  ключ из `~/.config/opencode/` становится не нужен.

## 3. Принятые решения

1. **Авторизация — GitHub App + OIDC.** Используем стандартный режим:
   `contents: read`, `id-token: write`, `persist-credentials: false`.
   OIDC-токен меняется на installation token приложения; им же создаются
   комментарии, ветки и PR.
2. **Событие — только `issue_comment` с `types: [created]`.** Воркфлоу работает
   с issue, а не с кодом fork-PR. Комментарии в PR из fork не запускают агента,
   поэтому секреты не попадают в недоверенный fork-контекст.
3. **Команда — `/oc` и `/opencode`.** Оба варианта обрабатываются самим
   действием (это hardcode v1.19.6), и оба явно перечислены в README.
   Основной пример — `/oc explain this issue`.
4. **Доверенные авторы:** `author_association` равно `OWNER`, `MEMBER` или
   `COLLABORATOR`; дополнительно исключаются боты (`user.type == 'Bot'` и
   логины с `[bot]`). Сам action тоже проверяет право `write`/`admin`.
5. **Модель — OpenCode Zen:** `opencode/big-pickle`, ключ —
   GitHub Secret `OPENCODE_API_KEY`. Это бесплатная модель, не требует
   баланса. Если на V1-раннере модель недоступна, запасной вариант —
   `opencode/deepseek-v4.1-flash-free`; замена — одна строка `model`.
6. **Action pinned:** `anomalyco/opencode/github@f4e363c8295fa90a03dddc451882fffe8fbce357`
   (тег `v1.19.6`). `actions/checkout` pinned на уже используемый в репозитории
   `v7.0.1`: `3d3c42e5aac5ba805825da76410c181273ba90b1`.
7. **Ограничения запуска:** `timeout-minutes: 30`; `concurrency` с группой по
   номеру issue и `cancel-in-progress: false`, чтобы запуски по одному issue
   шли последовательно, а не параллельно.
8. **`issue_comment` попадает под правило `dangerous-triggers` из
   `jactionlint`**, а `mise run check` в CI запускает его без исключений.
   Легитимно отключить правило нельзя: `issue_comment` — единственный способ
   выполнить требование «команда в issue». Поэтому локальное исключение
   ставится одной inline-директивой у самого события, с комментарием о
   защите. Это единственное новое исключение линтера в репозитории, и его
   нужно согласовать (см. раздел 5).
9. **README** объясняет событие, команды, модель, секрет, права, результат и
   отличие режима GitHub App от `use_github_token`.
10. **Render MCP убирается из конфигов.** Проектный `opencode.json`
    оставляет только `$schema`. Render MCP и ключ Render проекту не нужны:
    деплой демо и так выполняется вручную через dashboard Render, а
    GitHub-агенту Render-доступ не требуется. Ключ
    `~/.config/opencode/render-api-key` после этого не используется и может
    быть удалён; в README не остаётся инструкций про MCP и ключ.

## 4. Файлы, которые появятся или изменятся

| Файл                             | Действие                                                                                     |
| -------------------------------- | -------------------------------------------------------------------------------------------- |
| `.github/workflows/opencode.yml` | новый воркфлоу                                                                               |
| `opencode.json`                  | убрать `mcp`: остаётся только `$schema`, чтобы конфиг читался на свежем раннере              |
| `README.md`                      | раздел «GitHub-агент»; раздел «Деплой через Render» переписан без MCP и ключа                |
| `AGENTS.md`                      | короткий раздел о GitHub-агенте и актуальной команде проверки; команды проекта уже корректны |
| `TASKS.md`                       | не трогаем: это план копирования, а не текущая задача                                        |

## 5. Черновик `.github/workflows/opencode.yml`

```yaml
name: opencode

on:
  # jactionlint ignore=dangerous-triggers
  # issue_comment намеренно: команда приходит из issue. Запуск разрешён только
  # доверенным авторам, боты и PR отсекаются в if, секреты в PR/fork не попадают.
  issue_comment:
    types: [created]

concurrency:
  group: opencode-${{ github.event.issue.number }}
  cancel-in-progress: false

jobs:
  opencode:
    if: |
      github.event.issue.pull_request == null &&
      github.event.comment.user.type != 'Bot' &&
      !endsWith(github.actor, '[bot]') &&
      contains(
        fromJSON('["OWNER","MEMBER","COLLABORATOR"]'),
        github.event.comment.author_association
      ) &&
      (
        contains(github.event.comment.body, '/oc') ||
        contains(github.event.comment.body, '/opencode')
      )
    runs-on: ubuntu-24.04
    timeout-minutes: 30
    permissions:
      contents: read
      id-token: write
    steps:
      - name: Checkout repository
        uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          fetch-depth: 1
          persist-credentials: false

      - name: Run OpenCode
        # v1.19.6
        uses: anomalyco/opencode/github@f4e363c8295fa90a03dddc451882fffe8fbce357
        env:
          OPENCODE_API_KEY: ${{ secrets.OPENCODE_API_KEY }}
          VERSION: 1.19.6
        with:
          model: opencode/big-pickle
          use_github_token: false
```

Пояснения к YAML:

- `issue_comment` + `types: [created]` — только новые комментарии, без
  редактирования и удаления.
- `# jactionlint ignore=dangerous-triggers` — локальное исключение ровно на
  одну строку события. Проверено: без него `jactionlint` падает с
  `trigger "issue_comment" is dangerous`, а с ним `jactionlint --online`
  выходит с кодом 0. Правило не отключается глобально, другие проверки для
  файла остаются включёнными. Это исключение нужно согласовать с
  пользователем по правилу из `AGENTS.md` («исключения согласовывай, указывая
  причину, путь и конкретное правило»).
- `github.event.issue.pull_request == null` — запуск только в issue. Это
  сознательное ограничение: агент не выкачивает код fork-PR и не получает
  секреты в контексте недоверенного PR.
- `contains(...)` — команда должна быть в тексте; action дополнительно
  принимает только отдельное слово `/oc` или `/opencode` и проверяет право
  `write`/`admin` через API.
- `VERSION: 1.19.6` фиксирует CLI, который установит composite action.
  Без этого переменная установит последнюю версию V1, а не `latest`-релиз
  репозитория.
- `use_github_token: false` — явно фиксирует OIDC-режим. Вход `mentions`
  не указываем: в v1.19.6 он не читается. Вход `share` не указываем: он
  deprecated и игнорируется.

## 6. Черновик раздела README

Добавить после раздела «Деплой на Render» или перед «Quality gates»
раздел примерно такого содержания:

```markdown
## GitHub-агент

В репозитории установлен [OpenCode Agent](https://github.com/apps/opencode-agent).
Воркфлоу [`.github/workflows/opencode.yml`](.github/workflows/opencode.yml)
запускается по комментарию в issue.

- **Событие:** `issue_comment`, только `types: [created]`. Комментарии в PR и
  fork-PR агента не запускают.
- **Команды:** `/oc` или `/opencode`, например `/oc explain this issue`.
  Других команд действие v1.19.6 не понимает: `/oc` и `/opencode` зашиты в
  него, вход `mentions` не читается.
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

Если установить GitHub App нельзя, возможен режим `use_github_token: true`:
вместо OIDC используется `GITHUB_TOKEN`, нужны `contents: write`,
`pull-requests: write`, `issues: write`, а checkout — с
`persist-credentials: true`. В этом проекте используется режим GitHub App.

Ссылки: [документация OpenCode GitHub](https://opencode.ai/docs/github/),
[установка GitHub App](https://opencode.ai/docs/github/#installation),
[параметры `model`](https://opencode.ai/docs/github/#configuration),
[страница OpenCode GitHub App](https://github.com/apps/opencode-agent),
[ключи провайдеров](https://opencode.ai/docs/providers/).
```

После успешного прогона добавить в этот раздел ссылки:

- на workflow в Actions:
  `https://github.com/krasotun/ai-for-developers-project-387/actions/workflows/opencode.yml`;
- на проверочный issue;
- на конкретный run;
- на [документацию OpenCode GitHub](https://opencode.ai/docs/github/).

Раздел README «Деплой через Render MCP» переписывается без MCP и без ключа:

- заголовок меняется на «Деплой на Render»;
- обновление демо `386` остаётся ручным: пуш в `feat/docker-deploy` и
  **Manual Deploy → Deploy latest commit** на [странице сервиса](https://dashboard.render.com/web/srv-dc6l80u8bjmc738ccrp0);
- подраздел «Подключение MCP и создание нового сервиса» заменяется на
  создание сервиса в dashboard Render (`runtime: docker`, `plan: free`,
  путь `./Dockerfile`) без ключа API и без `opencode.json`;
- упоминания `~/.config/opencode/render-api-key`, `render-api-key` и
  `opencode mcp list` удаляются полностью.

В проектном `opencode.json` после правки остаётся только:

```json
{
  "$schema": "https://opencode.ai/config.json"
}
```

Причина: свежий GitHub-раннер не имеет файла `~/.config/opencode/render-api-key`,
и проектный конфиг с `{file:...}` не проходит валидацию. Render-доступ агенту
не нужен, поэтому MCP удаляется, а не переносится.

## 7. AGENTS.md

Проверить, что команды совпадают с `mise.toml`:

- `mise run check` — обязательная проверка;
- `mise run deps`, `mise run build`, `mise run fix`, `mise run dev` — актуальны;
- `mise run generate-api` — актуален.

Добавить в конец короткий раздел:

```markdown
## GitHub-агент

- Воркфлоу `.github/workflows/opencode.yml` запускается командой `/oc` или
  `/opencode` в issue.
- Перед PR агент запускает `mise run check`; для API-контракта действуют
  правила раздела «API-контракт».
- Модель и секрет описаны в README, раздел «GitHub-агент».
```

Если при проверке выяснится, что какая-то команда устарела, исправить её
отдельным коммитом `docs(agents): ...`.

## 8. Порядок выполнения

### Этап 0. Подготовка

- [x] Убедиться, что локальный `main` чист и совпадает с `origin/main`.
- [x] Создать ветку `feat/opencode-github`.

### Этап 1. Убрать Render MCP и зависимость от локального ключа

- [x] Удалить из проектного `opencode.json` блок `mcp.servers.render`. Файл
      должен содержать только `$schema`:

```json
{
  "$schema": "https://opencode.ai/config.json"
}
```

- [x] Переписать раздел README «Деплой через Render MCP» по разделу 6: без
      MCP, без ключа API и без `~/.config/opencode/render-api-key`.
- [x] Удалить ставший ненужным файл ключа вне репозитория (только если он
      больше не нужен для других проектов):

```bash
rm ~/.config/opencode/render-api-key
```

- [x] Проверить, что на «чистом» HOME проектный конфиг читается:

```bash
tmp=$(mktemp -d)
HOME="$tmp" XDG_CONFIG_HOME="$tmp/.config" \
  mise exec -- opencode --standalone models >/dev/null
rm -rf "$tmp"
```

- [x] Убедиться, что в репозитории не осталось упоминаний MCP и ключа:

```bash
grep -rn 'render-api-key\|mcp.servers\|Render MCP' \
  --exclude-dir=node_modules --exclude-dir=.git .
```

Ожидается пустой вывод.

### Этап 2. Установить GitHub App и секрет

- [x] Открыть <https://github.com/apps/opencode-agent/installations/new>.
- [x] Выбрать **Only select repositories** → `ai-for-developers-project-387`.
- [x] Создать ключ OpenCode Zen в <https://opencode.ai/console>.
- [x] Добавить секрет, не коммитя ключ:

```bash
gh secret set OPENCODE_API_KEY \
  --repo krasotun/ai-for-developers-project-387
```

- [x] Проверить, что модель есть в локальном каталоге (для V1-раннера она
      берётся из models.dev, поэтому допускается запасной вариант):

```bash
opencode --standalone models | grep -E '^opencode/(big-pickle|deepseek-v4.1-flash-free)$'
```

- [x] Проверить имя секрета:

```bash
gh secret list --repo krasotun/ai-for-developers-project-387
```

Ожидается `OPENCODE_API_KEY` и существующий `HEXLET_ID`.

### Этап 3. Воркфлоу и документация

- [x] Добавить `.github/workflows/opencode.yml` из раздела 5.
- [x] Добавить раздел README из раздела 6 без ссылок на ещё не созданный run.
- [x] Добавить раздел AGENTS.md из раздела 7.
- [x] Проверить YAML и документацию:

```bash
mise exec -- jactionlint --online
mise run check
```

- [x] Проверить, что `.github/workflows/hexlet-check.yml` и
      `.github/workflows/README.md` не изменены.
- [x] Закоммитить:

```text
feat(ci): add opencode github workflow
docs(readme): describe opencode github agent
docs(agents): document opencode github workflow
```

- [x] Открыть PR в `main`, описать в теле фильтры безопасности, права и модель.
- [x] Дождаться зелёного `ci` и `hexlet-check`, смержить PR.

Важно: `issue_comment` использует воркфлоу из default branch, поэтому до
мержа в `main` команда в issue не запустится.

### Этап 4. Проверка фильтров и прав

- [x] Проверить, что в run нет лишних permissions: только
      `contents: read`, `id-token: write`.
- [x] Проверить, что checkout идёт с `persist-credentials: false`.
- [x] Проверить `timeout-minutes: 30` и `concurrency`.
- [x] Проверить, что `if` исключает:
      `github.event.issue.pull_request != null`,
      `user.type == 'Bot'`,
      `[bot]`,
      `author_association` вне `OWNER/MEMBER/COLLABORATOR`.
- [x] Отдельно зафиксировать в PR/README, что fork-PR не запускает агента,
      потому что событие — только `issue_comment` в issue.

### Этап 5. Проверочный issue и первый запуск

- [x] Создать issue:

```bash
gh issue create \
  --repo krasotun/ai-for-developers-project-387 \
  --title "Проверка OpenCode GitHub: настройки проекта" \
  --body "$(cat <<'EOF'
Проверить, что GitHub-агент на свежем раннере читает AGENTS.md и
docs/agents/. Назвать трекер, доступные скиллы и команду проверок.
EOF
)"
```

- [x] Добавить комментарий:

```text
/oc explain this issue. Before answering, read AGENTS.md,
docs/agents/issue-tracker.md, docs/agents/triage-labels.md and
docs/agents/domain.md. Name: (1) the issue tracker repository,
(2) the available agent skills, (3) the required check command.
```

- [x] Найти запуск:

```bash
gh run list \
  --repo krasotun/ai-for-developers-project-387 \
  --workflow opencode.yml \
  --limit 5
```

- [x] Проверить, что агент ответил в issue и что в ответе есть ссылка на
      прогон. Ожидаемый ответ:

```text
- трекер — `krasotun/ai-for-developers-project-387`;
- скиллы — Issue tracker, Triage labels, Domain docs
  (по файлам `docs/agents/`);
- команда — `mise run check`.
```

- [x] Если модель не найдена, заменить `model` на
      `opencode/deepseek-v4.1-flash-free` или `opencode/big-pickle` и
      повторить; зафиксировать причину в PR.

### Этап 6. Дополнить README агентом

- [x] В том же issue попросить агента добавить проверенный результат:

```text
/oc Add a short "Проверка настройки" subsection to the "GitHub-агент"
section of README.md. State that on a fresh runner the agent read AGENTS.md
and docs/agents/, named tracker krasotun/ai-for-developers-project-387,
skills Issue tracker / Triage labels / Domain docs, and check command
`mise run check`. Open a PR with only that README change.
```

- [x] Проверить diff: агент не должен менять код, workflow или секреты.
- [x] Прогнать `mise run check` и `jactionlint`, смержить PR.
- [x] Добавить в README ссылки на issue и успешный run.

### Этап 7. Финальная проверка

- [x] `main` зелёный: `ci` и `hexlet-check` успешны.
- [x] В Actions виден run `opencode`.
- [x] В issue есть ответ агента и ссылка на run.
- [x] В README перечислены событие, команды, модель, секрет, права, результат
      и ссылки.
- [x] В AGENTS.md команды актуальны.
- [x] Секрет не попал в git: `git log -p` / Betterleaks чистые.

## 9. Матрица проверки безопасности

| Сценарий                                     | Ожидание                                     | Как проверяется                                      |
| -------------------------------------------- | -------------------------------------------- | ---------------------------------------------------- |
| Owner пишет `/oc explain this issue` в issue | Run запускается, агент отвечает              | Этап 4                                               |
| Бот пишет `/oc ...`                          | Run не запускается                           | `user.type != 'Bot'`, `![bot]`, ревью условий        |
| Пользователь без прав пишет `/oc ...`        | Run не запускается                           | `author_association` + проверка action `write/admin` |
| Комментарий в PR/fork-PR                     | Run не запускается                           | `issue.pull_request == null`                         |
| Комментарий без `/oc`/`/opencode`            | Run не запускается                           | `contains(...)`                                      |
| Два комментария в одном issue                | Запуски не идут параллельно                  | `concurrency`, `cancel-in-progress: false`           |
| Долгий запуск                                | Останавливается через 30 минут               | `timeout-minutes: 30`                                |
| Проверка прав                                | Нет лишних write-разрешений у `GITHUB_TOKEN` | `permissions` в YAML                                 |

## 10. Критерии готовности

- [x] GitHub App установлен на `krasotun/ai-for-developers-project-387` или
      README объясняет, почему используется другой режим.
- [x] `.github/workflows/opencode.yml` замержен в `main`.
- [x] `opencode.json` содержит только `$schema`; на свежем раннере OpenCode
      запускается, Render MCP и ключ Render нигде не используются.
- [x] На свежем раннере агенту доступны `AGENTS.md` и `docs/agents/`; он
      называет трекер `387`, скиллы и `mise run check`.
- [x] Событие ограничено `issue_comment` + `types: [created]`.
- [x] Команда запускается только доверенным участником; боты игнорируются;
      fork-PR не получает секреты.
- [x] Права: `contents: read`, `id-token: write`,
      `persist-credentials: false`.
- [x] Ключ модели лежит в GitHub Secrets (`OPENCODE_API_KEY`).
- [x] Заданы `timeout-minutes` и `concurrency`.
- [x] README описывает событие, модель, назначение, результаты и команды
      `/oc` и `/opencode`; есть ссылки на issue, run и документацию.
- [x] AGENTS.md содержит актуальные команды.
- [x] Агент ответил в issue, прогон виден в Actions, `ci` и `hexlet-check`
      зелёные.

## 11. Риски и как их снять

1. **OpenCode 2 не содержит `github`.** Поэтому action pinned на `v1.19.6`,
   а `VERSION` фиксирует CLI. Если обновлять action, сначала проверить
   наличие `github/action.yml` и `opencode github run` в новом теге.
2. **Модель может быть недоступна на V1-раннере.** Замена — одна строка;
   проверить лог `Model not found`, переключиться на `opencode/big-pickle`
   или `opencode/deepseek-v4.1-flash-free`.
3. **`mentions` в action v1.19.6 игнорируется** (в коде жёстко
   зашиты `/oc` и `/opencode`). Поэтому те же команды продублированы в `if`
   и README; вход `mentions` не передаём, чтобы не создавать ложного
   впечатления настраиваемости.
4. **GitHub App не установлен.** Тогда первый run упадёт на OIDC exchange.
   Проверить установку на странице приложения; при невозможности —
   перейти на `use_github_token: true` и описать отличие в README.
5. **Fork-PR.** Мы не слушаем `pull_request`/`pull_request_review_comment`,
   поэтому код fork не исполняется с секретами. Если позже понадобятся
   review comments, добавлять отдельный workflow с проверкой
   `github.event.pull_request.head.repo.full_name == github.repository`.
6. **Стоимость/лимиты.** `opencode/big-pickle` бесплатна, но модель может
   исчезнуть; `OPENCODE_API_KEY` всё равно нужен. Следить за лимитами.
7. **Render MCP в проектном конфиге.** `{file:~/.config/opencode/render-api-key}`
   валит GitHub-раннер и локальный запуск на машине без файла. MCP удаляется
   из конфигов; если Render MCP понадобится снова, его настраивают отдельно и
   в конфиге проекта, и в секретах, не смешивая с этой задачей.

## 12. Ссылки

- [OpenCode GitHub Documentation](https://opencode.ai/docs/github/)
- [OpenCode GitHub Installation](https://opencode.ai/docs/github/#installation)
- [OpenCode GitHub Configuration: model](https://opencode.ai/docs/github/#configuration)
- [OpenCode GitHub Supported Events](https://opencode.ai/docs/github/#supported-events)
- [OpenCode GitHub Examples](https://opencode.ai/docs/github/#examples)
- [OpenCode GitHub App](https://github.com/apps/opencode-agent)
- [OpenCode Providers](https://opencode.ai/docs/providers/)
- [OpenCode Console: ключи и модели](https://opencode.ai/console)
- [Действия OpenCode в репозитории](https://github.com/krasotun/ai-for-developers-project-387/actions)

## 13. Итог выполнения

План выполнен и смержен в `main`:

- `5e34759 feat(ci): add opencode github agent (#8)` — воркфлоу и документация.
- `b502004 fix(ci): install pinned opencode cli without release api (#10)` —
  composite action заменён на скачивание релиза `v1.19.6` с проверкой SHA-256:
  первый прогон падал на rate limit GitHub API.
- `fix(ci): keep opencode archive out of workspace (#12)` — архив качается
  в `$RUNNER_TEMP`, чтобы не попадать в ветку агента.
- `95fa729 docs(readme): add opencode setup verification note (#14)` — раздел
  «Проверка настройки» с результатом живого теста.

Живой тест:
[issue #9](https://github.com/krasotun/ai-for-developers-project-387/issues/9),
[успешный run](https://github.com/krasotun/ai-for-developers-project-387/actions/runs/48975790882).
Агент прочитал `AGENTS.md` и `docs/agents/`, назвал трекер, скиллы и
`mise run check`. Issue закрыт.

Отклонения от первоначального плана:

- Вместо `anomalyco/opencode/github@v1.19.6` используется явная установка CLI
  `1.19.6` из GitHub Release с проверкой sha256: composite action анонимно
  запрашивает latest-релиз и упирается в rate limit.
- Архив установщика скачивается в `$RUNNER_TEMP`, а не в рабочую копию:
  иначе агент коммитит `opencode.tar.gz` в свою ветку.
- Сообщение коммита агента в PR #14 переписано в Conventional Commits
  (`subject-empty` в commitlint); содержимое diff не менялось.
- В README осталось одно упоминание Render MCP — как отрицание («Render MCP и
  ключ Render API для этого не нужны»); ключ и MCP из конфигов удалены.

Проверки: `ci` и `hexlet-check` на `main` зелёные; секрет `OPENCODE_API_KEY`
хранится только в GitHub Secrets; после мержа рабочее дерево было чистым.
