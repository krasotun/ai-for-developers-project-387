# План копирования: `ai-for-developers-project-386` → `ai-for-developers-project-387`

Статус: `в работе` — этапы 1–6 выполнены, этап 7 впереди
Источник: `https://github.com/krasotun/ai-for-developers-project-386` (`main`, коммит `8781ad5`)
Цель: `https://github.com/krasotun/ai-for-developers-project-387`

## Исходные данные

- [x] Проверить состав `386`: Angular 22 + ASP.NET Core 10, TypeSpec/OpenAPI, PostgreSQL, xUnit, Vitest, Playwright, Dockerfile, `compose.yaml`, `mise.toml`, `hk.pkl`, GitHub Actions, Dependabot, линтеры, `AGENTS.md`, `GLOSSARY.md`, `docs/agents/`.
- [x] Проверить публичное демо: `/`, `/booking`, `/admin`, `/health` отвечают `200` на `https://hexlet-calendar-386-q0p0.onrender.com`.
- [x] Проверить `387`: README и `hexlet-check.yml` на месте, секрет `HEXLET_ID` настроен, ветка `main` не защищена.
- [x] Зафиксировать, что `docs/adr/` в `386` нет, а решения заведены в issues #5–#10.

## 1. Импорт файлов

- [x] Клонировать `386` во временный каталог.
- [x] Перенести tracked-файлы без `.git` и без `.idea`.
- [x] Проверить, что `.github/workflows/hexlet-check.yml` и `.github/workflows/README.md` не изменились.
- [x] Убедиться, что перенесены: `Dockerfile`, `.dockerignore`, `compose.yaml`, `backend/`, `frontend/`, `api/`, тесты, линтеры, `mise.toml`, `mise.lock`, `hk.pkl`, `dotnet-tools.json`, `.github/`, `AGENTS.md`, `GLOSSARY.md`, `docs/agents/`, `docs/quality-gates*.md`, `opencode.json`.

```bash
git clone https://github.com/krasotun/ai-for-developers-project-386.git /tmp/src386
git -C /tmp/src386 archive HEAD | tar -x -C /Users/maratibragimov/develop/ai-for-developers-project-387
git diff -- .github/workflows/hexlet-check.yml .github/workflows/README.md
```

## 2. README.md

- [x] Взять README из `386` за основу.
- [x] Заменить ссылки репозитория на `ai-for-developers-project-387` (badge, `git clone`, `cd`).
- [x] Оставить рабочий адрес демо из `386`: `https://hexlet-calendar-386-q0p0.onrender.com/booking`.
- [x] Указать админку: `https://hexlet-calendar-386-q0p0.onrender.com/admin` и health: `https://hexlet-calendar-386-q0p0.onrender.com/health`.
- [x] Добавить блок «История проекта»:
  - [x] ссылка на репозиторий `386` и коммит `8781ad5`;
  - [x] ссылка на исходную спецификацию: `https://github.com/krasotun/ai-for-developers-project-386/issues/4`;
  - [x] ссылка на карту решений: `https://github.com/krasotun/ai-for-developers-project-386/issues/5`;
  - [x] ссылки на решения #6–#10.
- [x] Сохранить описание учебного проекта `387` («Интегрируйте работу агентов в GitHub проект»).
- [x] Сохранить инструкции по локальному запуску и Quality gates.
- [x] Пометить раздел Render как относящийся к демо из `386`, чтобы не создавать впечатление, что сервис `hexlet-calendar-386` принадлежит новому репозиторию.

## 3. Трекер и настройки скиллов

- [x] В `AGENTS.md` в разделе `Agent skills → Issue tracker` указать репозиторий `krasotun/ai-for-developers-project-387`.
- [x] В `docs/agents/issue-tracker.md` добавить явный адрес репозитория `387`.
- [x] Перенести в README ссылки на исходную спецификацию #4, карту решений #5 и решения #6–#10.
- [x] Остальные настройки скиллов в `docs/agents/` не менять.
- [x] Проверить, что ссылок на старый репозиторий не осталось, кроме исторических и демо:

```bash
grep -rn "project-386\|hexlet-calendar-386" --exclude-dir=.git .
```

## 4. Словарь и решения

- [x] Перенести `GLOSSARY.md` без изменений.
- [x] Убедиться, что отдельных ADR-файлов нет и решения остаются ссылками на issues #5–#10.
- [x] При необходимости (отдельным решением) выгрузить тексты решений в `docs/decisions/`.
- [x] Поправить устаревшую фразу в `docs/quality-gates-plan.md` про Hadolint и отсутствие Dockerfile.

## 5. Локальная проверка

- [x] Установить инструменты и Git-хуки.
- [x] Поднять PostgreSQL.
- [x] Прогнать `mise run check`.
- [x] Прогнать `jactionlint`.
- [x] Прогнать Playwright e2e.
- [x] Проверить Docker-сборку и `/health`.

```bash
cd /Users/maratibragimov/develop/ai-for-developers-project-387

mise trust
mise install --locked
mise exec -- hk install --mise

docker compose up -d --wait
mise run check

mise exec -- jactionlint --online

docker compose exec postgres createdb -U postgres calendar_e2e
mise exec -- npm exec --prefix frontend -- playwright install chromium
CALENDAR_E2E_POSTGRES='Host=localhost;Database=calendar_e2e;Username=postgres' mise run frontend:e2e
docker compose exec postgres dropdb -U postgres calendar_e2e

docker build -t hexlet-calendar-387 .
docker run --rm -e PORT=8081 -p 8081:8081 hexlet-calendar-387
```

Если порт `5432` занят локальным PostgreSQL, задать `CALENDAR_TEST_POSTGRES` на служебную базу с правом `CREATEDB`.

## 6. Коммит и пуш

- [x] Закоммитить всё одним импорт-коммитом.
- [x] Убедиться, что сообщение соответствует Conventional Commits (scope обязателен).
- [x] Запушить в `main`.

```text
chore(repo): import calendar app from project 386

Source: https://github.com/krasotun/ai-for-developers-project-386
Source commit: 8781ad5
Refs: https://github.com/krasotun/ai-for-developers-project-386/issues/4
Refs: https://github.com/krasotun/ai-for-developers-project-386/issues/5
```

```bash
git add -A
git commit
git push origin main
```

## 7. Зелёный CI

- [ ] Дождаться завершения `ci`.
- [ ] Дождаться завершения `hexlet-check`.
- [ ] Исправить падения отдельными коммитами `fix(ci): ...`, `docs(readme): ...` и т.п.
- [ ] Повторять до зелёного результата.

```bash
gh run list --repo krasotun/ai-for-developers-project-387 --limit 5
gh run watch <run-id> --repo krasotun/ai-for-developers-project-387 --exit-status
```

## Критерии готовности

- [x] Все файлы приложения и инфраструктуры перенесены, `hexlet-check.yml` не изменён.
- [x] `GLOSSARY.md` и `docs/agents/` на месте.
- [x] В README указан рабочий URL демо `386`.
- [x] В README есть ссылки на спецификацию #4 и решения #5–#10.
- [x] Трекер в `AGENTS.md` и `docs/agents/issue-tracker.md` указывает на `387`.
- [x] `mise run check` и `frontend:e2e` проходят локально.
- [ ] `ci` и `hexlet-check` в GitHub Actions зелёные.
- [x] `.idea/` не закоммичен.

## Принятые допущения

- [x] Историю `386` не переносим — один импорт-коммит со ссылкой на source SHA.
- [x] Новый Render-сервис не создаём: в README остаётся рабочее демо из `386`.
- [x] README описывает приложение «Календарь звонков» и контекст проекта `387`.
