# Quality gates

- `mise run check` — сборка, линтеры, форматирование и smoke-тесты backend и frontend; проверка Markdown, опечаток и `AGENTS.md`.
- `pre-commit` — Prettier, ESLint, `dotnet format`, опечатки и секреты в подготовленных файлах.
- `commit-msg` — commitlint проверяет Conventional Commits: `<type>(<scope>): <summary>`; scope обязателен. Разрешённые типы перечислены в `frontend/commitlint.config.mjs`.
- `pre-push` — полный `mise run check`.
- CI — те же проверки, commitlint для коммитов события, jactionlint для workflows и Dependabot, betterleaks для истории push или изменений PR.
- Безопасность и зависимости — OSV-Scanner еженедельно и вручную; Dependabot еженедельно для npm, NuGet и GitHub Actions с задержкой семь дней.

Основная локальная команда: `mise run check`.
