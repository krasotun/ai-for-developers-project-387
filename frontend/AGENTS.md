# AGENTS.md (frontend)

Angular-специфичные правила. Основано на официальном референсе команды Angular: https://angular.dev/ai/develop-with-ai (актуализирован под Angular v22). Корневой `AGENTS.md` (команды mise, коммиты, хуки) уже загружен — здесь только то, что он и конфиги не покрывают.

## Компоненты

- Standalone — без `standalone: true` (дефолт с v20); `ChangeDetectionStrategy.OnPush` не указывай (дефолт с v22).
- Состояние — signals: `input()` / `output()` / `model()` вместо декораторов, `computed()` для производного состояния, `linkedSignal()` для синхронизации из нескольких источников.
- Меняй сигналы через `set`/`update`, не `mutate`.
- Host bindings — через объект `host` в декораторе, без `@HostBinding`/`@HostListener`.
- Максимально разбивай на компоненты и сервисы: компонент страницы — тонкая сборка из дочерних компонентов, логика и запросы — в сервисах. Не пиши всё в одном компоненте страницы.
- Маленьким компонентам — inline-шаблон, остальным — пути относительно TS-файла компонента.

## Шаблоны

- Нативный control flow (`@if`, `@for`, `@switch`), не `*ngIf`/`*ngFor`/`*ngSwitch`.
- Observables в шаблоне — через `AsyncPipe`.
- Без `ngClass`/`ngStyle` — только `class`/`style` bindings.
- Не импортируй `CommonModule` — только те директивы и пайпы, которые шаблон реально использует.
- Шаблон простой, без сложной логики; глобалы вроде `new Date()` в шаблоне недоступны.

## Формы

- Новые формы — Signal Forms (`@angular/forms/signals`), стабильны с v22.
- Где Signal Forms не подходят — Reactive forms, не Template-driven.

## Сервисы и маршруты

- DI через `inject()`, не через конструктор.
- Новые синглтоны — через декоратор `@Service` (v22+), не `@Injectable({providedIn: 'root'})`.
- Одна ответственность на сервис; feature routes — lazy loading.

## Доступность

- Код проходит AXE-проверки и минимум WCAG AA: focus management, контраст, ARIA-атрибуты. Частично форсит `templateAccessibility` в `eslint.config.js`.

## Стек этого проекта

- UI — PrimeNG (темы `@primeuix/themes`, иконки `primeicons`); другие UI-библиотеки не подключать.
- Переводы — `@ngx-translate`; в тестах используй хелпер `src/testing/i18n-testing.ts`.
- Тесты — Vitest, `*.spec.ts` рядом с кодом; общий setup в `src/testing/setup.ts` (заглушка `matchMedia` для PrimeNG).
- Структура `src/app`: `layout/` — каркас, `pages/` — страницы по маршрутам.
- API-вызовы — только через сгенерированный клиент `src/app/api/` (ng-openapi-gen из контракта, `mise run generate-api`; руками не править, исключён из ESLint и Prettier). Сервисы вызывают сгенерированный `Api` и возвращают `Observable`. Тонкие адаптеры вроде `meeting-types.service.ts` — рукописные.
