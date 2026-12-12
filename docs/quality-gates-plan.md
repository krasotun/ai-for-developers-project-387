# План развития проверок качества

Документ содержит незавершённые работы и решения, влияющие на следующие изменения.
Текущие команды описаны в `README.md`, задачи — в `mise.toml`, хуки — в `hk.pkl`.

## Подключённые проверки

| Инструмент                     | Что делает                                                                                                                                                                                                                                | Включён                                                             |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| TypeSpec + generated-code gate | `mise run generate-api` обновляет `api/openapi.yaml`, `backend/Generated/CalendarApi.cs` (NSwag) и `frontend/src/app/api/` (ng-openapi-gen); `mise run check:contract` генерирует всё во временный каталог и сравнивает с рабочим деревом | в составе `mise run check`                                          |
| Playwright + axe-core          | `mise run frontend:e2e` проверяет бронирование в браузере с настоящим API и доступность расписания                                                                                                                                        | `browser-head` на точном head SHA для PR, отдельный шаг CI для push |
| Node.js test runner            | Проверяет допуск OpenCode, подсчёт попыток, остановку при недоступном ключе и актуальность SHA                                                                                                                                            | `mise run check:workflows`                                          |
| vacuum                         | `mise run lint:openapi` проверяет сгенерированный OpenAPI; ошибки блокируют сборку                                                                                                                                                        | `mise run check`                                                    |
| oasdiff                        | `mise run check:api-breaking` блокирует ломающие изменения API относительно общей базы веток                                                                                                                                              | CI для PR                                                           |
| diff-cover                     | `mise run check:diff-coverage` требует 80% покрытия изменённых строк по отчётам Cobertura обеих частей; сгенерированный код исключён                                                                                                      | CI для PR; отчёты публикуются и для push                            |
| Knip                           | `mise run frontend:dependencies` ищет проблемы только с зависимостями (`--dependencies`)                                                                                                                                                  | `mise run check`                                                    |
| dependency-cruiser             | `mise run frontend:architecture` запрещает циклы и зависимости от верхних слоёв                                                                                                                                                           | `mise run check`                                                    |
| StrykerJS                      | `mise run frontend:mutation` проверяет изменённые исходники приложения с порогом 60%; пропускает тесты, сгенерированный код и пустой набор файлов                                                                                         | CI для PR                                                           |
| Squawk + sqruff                | `mise run lint:sql` проверяет миграции под PostgreSQL 18, `mise run lint:sql-format` — их синтаксис и стиль                                                                                                                               | `mise run check`                                                    |

Локальные команды сравнения по умолчанию используют `origin/main`; в CI
`QUALITY_BASE` указывает на базовый коммит PR.

### Локальные daemons

Конфигурация в `mise.toml`, версия pitchfork зафиксирована в `mise.lock`.
`mise daemons start frontend` поднимает PostgreSQL, API и Angular в порядке
зависимостей на отдельных локальных портах. `mise daemons start postgres`
подходит для локальных тестов; Playwright запускает собственные API и Angular
и требует отдельную пустую базу. CI запускает PostgreSQL через `services:`.
В `browser-head` проверяется фактический SHA checkout и сохраняются HTML-отчёт,
trace и результат прогона. Для локальной записи тех же файлов выставьте
`CALENDAR_E2E_ARTIFACTS=true`.

## Осознанно не подключаем

| Инструмент                                              | Причина                                     |
| ------------------------------------------------------- | ------------------------------------------- |
| Oxlint + oxfmt                                          | не линтят Angular-шаблоны                   |
| `tsc --noEmit` как единственный type-check              | не проверяет шаблоны; `ng build` строже     |
| size-limit                                              | дублирует Angular budgets                   |
| syncpack                                                | в репозитории один npm-пакет                |
| Trivy / Grype / Hadolint                                | Dockerfile есть, но CI не собирает образ    |
| TFLint / Kubeconform / ansible-lint                     | нет Terraform, Kubernetes и Ansible         |
| Conftest / easement / schemalens / database_consistency | нет своих policy, Go-моделей и ActiveRecord |
| publint / arethetypeswrong                              | пакеты не публикуются                       |
| lychee                                                  | мало ссылок, зависимость от сети            |
| mise hooks `enter` / `cd`                               | побочные эффекты на каждый вход в каталог   |
| Renovate                                                | для GitHub-only достаточно Dependabot       |

## Приёмка новых проверок

- Проверь не только успешный запуск, но и отказ на временном нарушении. После проверки
  удали тестовое нарушение и убедись, что рабочее дерево содержит только нужные изменения.
- Зафиксируй в описании изменения команду, наблюдаемый результат и всё, что не удалось
  проверить из-за сети, токена или внешних сервисов.
- При появлении флейка между `frontend:build` и `frontend:test` из-за `.angular/cache`
  добавь тестам зависимость от сборки.
