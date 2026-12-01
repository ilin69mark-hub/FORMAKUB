# PROJECT_BACKLOG

## Stage 9 / Block 1 — CALCULATION AUDIT & TEST COVERAGE BASELINE (diagnostic)

| ID | Task | Status |
|---|---|---|
| S9-B1-01 | Инвентаризация расчётного ядра (реестр функций/формул/алгоритмов) | **DONE** |
| S9-B1-02 | Аудит коммерческих расчётов (ценообразование, коэффициенты, округление) | **DONE** |
| S9-B1-03 | Аудит геометрических алгоритмов | **DONE** |
| S9-B1-04 | Реальное покрытие тестами (Vitest config + метрики) | **DONE** — метрики Statements/Branches/Lines **н/д** (провайдер покрытия не установлен, установка запрещена); выданы явно помеченные статические прокси |
| S9-B1-05 | Качество существующих тестов (классификация) | **DONE** |
| S9-B1-06 | Независимая проверка (oracle) + mutation testing | **DONE** — 22 мутанта, 17 killed / 5 survived (77.3 %), 22/22 восстановлено |
| S9-B1-07 | `docs/CALCULATION_VERIFICATION/FORMULA_AND_ALGORITHM_CATALOG.md` | **DONE** — 103 записи |
| S9-B1-08 | `docs/CALCULATION_VERIFICATION/TEST_COVERAGE_AUDIT.md` (+ Test Gap list) | **DONE** — 3 CRITICAL / 4 HIGH / 8 MEDIUM / 4 LOW |
| S9-B1-09 | Финальная верификация: vitest / typecheck / lint + отчёт | **DONE** — 94/948 PASS, typecheck PASS, lint PASS |

### Ограничения (обязательные) — соблюдены
- Формулы, алгоритмы, геометрия, коммерческая логика, calcVersion/schemaVersion, хранение, UI — **не изменялись**.
- Git-операции — **не выполнялись**. Зависимости — **не устанавливались**.
- Существующие тесты — **не удалялись и не переписывались**; expected-значения **не подгонялись**.
- Temporary mutation harness вынесен в `$TMPDIR`; `scripts/` не изменён; остаточных мутаций нет (сверка по 15 паттернам — 0 совпадений).

### Результаты аудита
См. `PROJECT_AUDIT.md` (A1–A11), `PROJECT_PROGRESS.md`, `docs/CALCULATION_VERIFICATION/*`.

---

## Stage 9 / Block 2 — SINGLE SOURCE OF TRUTH AUDIT (diagnostic)

| ID | Task | Status |
|---|---|---|
| S9-B2-01 | Область A: источники/формулы/геометрия/supports/lighting/валидация кухни | **DONE** — все 6 подобластей проверены |
| S9-B2-02 | Область B: шкафная ветвь (источники, формулы, геометрия, валидация, пути стоимости) | **DONE** — расхождений в матрице не найдено (11+ конфигов + 8 golden) |
| S9-B2-03 | Область C: PriceItem/PricingVersion, PriceSnapshot, AdminParameter, округление, промокоды, RecalculationBatch, calcVersion/priceVersion, API | **DONE** — 11 семейств источников проверены раздельно |
| S9-B2-04 | Карта потребителей (Store/Admin/API/server/worker/сохранение) | **DONE** — 18 production-потребителей + 22 тестовых оракула |
| S9-B2-05 | Параллельные реализации: pricing.ts ↔ engine.ts, приватные copies supports/lighting, общий геослой | **DONE** — временный parity-харнесс: 53 конфига, 48 equal / 5 mismatch / 0 errors; харнесс удалён из репозитория |
| S9-B2-06 | Реестр дублирования + расхождения (D1 доказано: lighting PSU/control при нулевой длине ленты, +1730 ₽) | **DONE** — D-1…D-11 |
| S9-B2-07 | Канонические источники + неопределённости (`REQUIRES_DOMAIN_CONFIRMATION`) | **DONE** — 7 подтверждено, 5 вопросов домену |
| S9-B2-08 | `docs/CALCULATION_VERIFICATION/SINGLE_SOURCE_OF_TRUTH_AUDIT.md` | **DONE** — 10 разделов + приоритетный реестр |
| S9-B2-09 | Финальная верификация: vitest / typecheck / lint + отчёт | **DONE** — 94/948 PASS, typecheck PASS, lint PASS |

### Ограничения (обязательные) — соблюдены
- Production-код, формулы, Store/Admin/API, схемы, версии, UI — **не изменялись**; зависимости не устанавливались; Git-операций не было; тесты не удалялись/не переписывались.
- Сравнение реализаций — без подгонки expected под одну из них; все расхождения помечены `REQUIRES_DOMAIN_CONFIRMATION`.

### Результаты
Приоритеты: **CRITICAL 0 / HIGH 5 / MEDIUM 4 / LOW 3**. Подробности: `SINGLE_SOURCE_OF_TRUTH_AUDIT.md`, `PROJECT_AUDIT.md` (A12–A14).

---

## Stage 9 / Block 3 — CRITICAL CALCULATION TEST CLOSURE (тесты + документация)

| ID | Task | Status |
|---|---|---|
| S9-B3-01 | LED / DOMAIN_CONFIRMED: 7 сценариев, UI и ядро раздельно | **DONE** — 8 тестов (3 `it.fails` фиксируют несоответствие R1/R2/R6) |
| S9-B3-02 | TG-C1 — потолок сложности на пути Engine (6/9/10/25 модулей) + итоговая стоимость | **DONE** — 5 тестов, ограничение меняет деньги (мутант M3 закрыт) |
| S9-B3-03 | TG-C2 — порог `minSubtotal` (ниже / ровно / выше) на пути Engine | **DONE** — 4 теста, строгое неравенство подтверждено |
| S9-B3-04 | TG-C3 — правило столешницы для `bottle` | **BLOCKED на этапе Block 3 (2026-09-12)** → закрыт решением владельца в S9-B4-04/05 (**DONE**, см. ниже): `it.todo` заменён независимыми тестами `countertop-bottle.test.ts` |
| S9-B3-05 | TG-H1 — независимые копии `supportPlanned`/`lightingPlanned` | **DONE** — 4 теста (опоры, clamp `maxBySpacing`, короткая/длинная лента, M18) |
| S9-B3-06 | TG-H2 — негативные тесты guard-ов `fail()` | **DONE** — 5 тестов (PriceItem ×2, роль, signedAdjustment, rounding) |
| S9-B3-07 | TG-H3 — существенные ветки `validation.ts` (issue ровно один раз) | **DONE** — 14 правил (модули, ширина, ящики, полки, габариты, ручки, перекрытие ряда) |
| S9-B3-08 | TG-H4 — fallback `?? 0` / `?? 1` в legacy-поиске тарифов | **DONE** — 3 теста (материал/стиль/ручка); зафиксирован риск молчаливой недоплаты |
| S9-B3-09 | Финальная верификация: vitest / typecheck / lint + отчёт | **DONE** — 97/990 PASS (986 passed + 3 expected fail + 1 todo), typecheck PASS, lint PASS |

### Ограничения (обязательные) — соблюдены
- Production-код (формулы, алгоритмы, геометрия, коммерческая логика, UI, Store/Admin/API, версии) — **не изменялись**; зависимости не устанавливались; Git-операций не было; существующие тесты не удалялись и не переписывались.
- Ожидаемые значения выводились из подтверждённых правил (price-2026.11.1, F-PR-17/19/20, F-SL-01/02/04/05/06, правила LED владельца), а не из реализации; legacy использован только как дополнительный источник (TG-H4).

### Результаты
Новых тестовых записей: **42** (38 PASS, 3 `it.fails`, 1 `it.todo`) в 3 файлах: `engine-rule-gaps.test.ts`, `validation-rule-gaps.test.ts`, `led-domain.test.ts`. Несоответствия производственного кода: **R1/R2/R6 (LED) и D1** — требуют отдельного production-исправления.

---

## Stage 9 / Block 4 — CRITICAL CALCULATION DEFECT FIXES (production + тесты)

| ID | Task | Status |
|---|---|---|
| S9-B4-01 | R1 — блокировка LED-переключателя и подсказка без верхних модулей | **DONE** — `SharedPanels.tsx`: `disabled`, подсказка, LED-органы управления скрыты |
| S9-B4-02 | R2 — нулевая стоимость LED при нулевом метраже (дефект D1, 1730 ₽) | **DONE** — `engine.ts lightingPlanned` возвращает нулевой комплект при `lengthM = 0` |
| S9-B4-03 | R6 — автогашение подсветки при удалении последнего верхнего модуля | **DONE** — `defaults.ts normalizeKitchen`; + тест R7 (повторное добавление не включает) |
| S9-B4-04 | TG-C3 — правило столешницы для бутылочниц (сценарии А/Б) | **DONE** — `pricing.ts kitchenCountertopWidth` + inline-сумма `engine.ts`; включён самостоятельный модуль `bottle` |
| S9-B4-05 | Независимые тесты TG-C3 (оба сценария, 3 стандартных размера, двойной учёт, оба пути) | **DONE** — `countertop-bottle.test.ts` (14 тестов) |
| S9-B4-06 | A16-4 — контракт fallback неизвестных идентификаторов | **DONE (частично, с обоснованием)** — неизвестный id → контролируемая ошибка; `handle:"none"` и исторические материалы оставлены; риск зафиксирован |
| S9-B4-07 | Обновление golden-expected под подтверждённое правило | **DONE** — дельты проверены арифметически (+1 900 / +2 850 ₽), см. каталог §8 |
| S9-B4-08 | Финальная верификация: vitest / typecheck / lint + документация | **DONE** — 98/1009 PASS, typecheck PASS, lint PASS |

### Ограничения (обязательные) — соблюдены
- Изменены только 4 production-файла в объёме перечисленных дефектов: `engine.ts`, `defaults.ts`, `SharedPanels.tsx`, `pricing.ts`. Формулы вне scope, шкаф, округление, minOrder, промокоды, архитектура источников, интерфейс вне R1 — **не менялись**; зависимости не устанавливались, Git-операций не было, production DB/миграции не затрагивались.
- A16-4 остановлен на исторических материалах фасада: поведение сохранено, риск для старых проектов представлен конкретно (PROJECT_AUDIT A16-4).

### Результаты
Тестовых записей: 990 → **1009 (1009 passed)**, файлов 97 → **98**. Удалённых тестов нет; три `it.fails` (R1/R2/R6) и `it.todo` по TG-C3 переведены в обычные тесты после исправления и получения ответа владельца.

---

## Stage 9 / Block 5 — OWNER DECISION PREPARATION (диагностика)

Production-код, тесты и `golden.expected.ts` **не изменялись**. Создан `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK5.md`.

| Вопрос | Статус | Итог |
|---|---|---|
| A17-2 — исторические материалы фасадов | **OWNER CONFIRMED (Block 6)** | Тарифы найдены в 3 источниках (аудиты + ручная арифметика) и в опубликованных `PriceItem`; пересчёт уже заблокирован (CA-516-03), выдача по снимку (Q5). Рекомендация: C+D как политика, B — только после подтверждения чисел; «нет тарифа ≠ бесплатно» отклонено |
| A17-4 — проверка golden | **VERIFIED — расхождений нет** | Ручной расчёт по опубликованным правилам: +1 900 ₽ → ×1.12 → 315 400 → cap 30 000 → 285 400 (Δ +2 100 ₽); +2 850 ₽ → пол 45 000 → итог без изменений. Все 12 показателей совпали, ошибка 0 |
| A17-3 — `minCountertopMeters` | **RESOLVED / OWNER CONFIRMED (Block 6)** | Объявлен, нигде не читается (0 ссылок в коде/тестах/registry/параметрах), готовая/изготавливаемая в модели не разделены. Рекомендация: оставить `status=dead`, не подключать, не удалять |

---

## Stage 9 / Block 7A + 7A.2 — исправления по подтверждённым решениям

| ID | Task | Status |
|---|---|---|
| A18-1 | Барьер исторических фасадов во всех серверных входных точках (create/preview/лиды/сохранение/пересчёт + прямой вызов `calculatePriceFromInputs`) | **DONE** — единый контракт `LEGACY_FACADE_BLOCK_MESSAGE`, 8 защищённых точек, 18 тестов |
| Q-A17-2.3 | Legacy pricing fail-closed: материал без действующего тарифа → контролируемая ошибка вместо 0 ₽ | **DONE** — `pricing.ts facadeRate`, production-вызовов legacy-расчёта нет, +4 теста; `golden.expected.ts` не менялся |
| Q-A17-2.4 | Read-only инвентаризация проектов со ссылками на `veneer/glass/solid` | **OPEN** (не блокирует, требуется доступ к production DB) |

---

## Stage 9 / Block 7 — COMMERCIAL RULES VERIFICATION (тесты + документация)

| ID | Task | Status |
|---|---|---|
| S9-B7-01 | TG-M1 — матрица правил промокодов на Engine (5 ворот, percent, fixed, cap, отрицательный итог, округление, последовательность) | **DONE** — `promo-rules-matrix.test.ts`, 11 тестов, расхождений нет |
| S9-B7-02 | TG-M7 — инертность 5 мёртвых правил §4 для Engine | **DONE** — `dead-commercial-rules.test.ts`, 17 тестов + контроль чувствительности |
| S9-B7-03 | Независимая проверка `wardrobe-default` и `wardrobe-custom-promo` | **DONE** — `wardrobe-golden-verification.test.ts`, 6 тестов, расхождений с golden нет |
| S9-B7-04 | Регрессия и документация | **DONE** — 99 → 102 файла, 1031 → **1065 PASS**, typecheck PASS, lint PASS |

### Ограничения (обязательные) — соблюдены
Production-код, `golden.expected.ts`, тарифы, опубликованные правила, UI, архитектура/API, миграции — **не изменялись**; зависимости не устанавливались, Git-операций не было; A18-1 и Q-A17-2.3 не открывались; U-3/U-4/U-5 и D-5/D-6 не затрагивались.

---

## Stage 9 / Block 8 — OWNER DECISION PREPARATION (подготовка решений, документация)

Production-код, тесты и `golden.expected.ts` **не изменялись**. Создан `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK8.md`.

| Вопрос | Статус | Готовность к решению | Рекомендация агента |
|---|---|---|---|
| U-3 — формула расхода корпуса шкафа | **OPEN — READY FOR DECISION** | да: состояние проверено probe-тестами; выявлено, что аудиты 2026-11-10 описывают устаревшую формулу (текущая: площадь деталей × тариф, перегородка оплачивается +7 251 ₽ на 120 см) | A — утвердить текущую детальную модель |
| U-4 — формула расхода корпуса кухни | **OPEN — READY FOR DECISION** | да: формула подтверждена (фронтальная площадь × глубинный коэффициент + basePrice); физ. данные раскроя отсутствуют | A — утвердить как ориентировочное правило |
| U-5 — область коэффициента сложности | **OPEN — READY FOR DECISION** | да: scope подтверждён (умножает всю сумму, включая опоры/цоколь/LED); денежный вклад измерен: ±7 500–8 700 ₽ на сложную кухню | A — оставить на всю сумму |
| D-5 — канон промокодов сайта | **OPEN — READY FOR DECISION** | да: два источника подтверждены (сайт = `content:PROMOS`, Engine = `snapshot.promos`), риск R-3 | B — сайт читает опубликованную версию |
| D-6 — источник подсказок ставок UI | **OPEN — READY FOR DECISION** | да: 6 точек подсказок из content подтверждены, риск R-4 | B (цель) + A (немедленно) |

### Ограничения (обязательные) — соблюдены
- Production-код, тесты, `golden.expected.ts`, тарифы, формулы, UI, Admin, Store, API, архитектура и контракты — **не изменялись**.
- Зависимости не устанавливались; Git-операции не выполнялись (кроме read-only `git status`); миграции и production DB не затрагивались.
- Block 7, A18-1, Q-A17-2.3 не открывались; Q-A17-2.4 остаётся отдельной задачей; закрытые вопросы Stage 9 не пересматривались.
- Временный probe-тест (`block8-probe.test.ts`) создан для подтверждения U-3/U-5 и **удалён** по завершении; остаточных файлов нет.

---

## Stage 9 / Block 9 — ФИКСАЦИЯ РЕШЕНИЙ ВЛАДЕЛЬЦА CALCULATION ADMIN (Q1–Q7, документация)

Production-код, тесты, конфигурация и структура приложения **не изменялись**. Новые документы не создавались — решения внесены в существующие документы.

| № | Решение владельца (2026-11-13) | Суть |
|---|---|---|
| Q1 | Правила комплектации | управляемые нормы → **отдельный слой данных**; формулы/алгоритмы — в коде; **без второго расчётного движка**; изменения правил учитываются в версионировании и воспроизводимости; реализация не придумывается |
| Q2 | Создание сущностей | **R-14 сохранён**; новые `PriceItem` — только контролируемым импортом; новые типы модулей — отдельное архитектурное решение; через обычные операции админки не создаются |
| Q3 | Черновики и публикация | импорт создаёт записи в **`draft`**; без автоматической публикации; публикация — отдельная операция; совместимость с **CA-T-208** |
| Q4 | Даты действия тарифов | **не вводить**; используется существующая модель `PricingVersion` |
| Q5 | Предварительные позиции | предварительные категории/записи без тарифа **разрешены**; **вне расчёта**; отсутствующий обязательный тариф ≠ нулевая стоимость; отражать в диагностике |
| Q6 | RBAC | Этап 1 целевой модели **не расширяется** авторизацией; **CA-T-602/603 остаются блокирующими** для безопасной публикации; production-публикация не описывается как безопасная до их выполнения; статусы задач не изменяются |
| Q7 | Единицы измерения | набор `unit` **не расширять** («комплект»/«пара»/«кг» не вводить) без подтверждённой потребности |

**Куда внесены:** `docs/CALCULATION_ADMIN/ADMIN_TARGET_STRUCTURE_RECONCILIATION.md` (§16 + аннотации в §3.1/§3.3/§4.1/§6/§7/§9.1/§12/§15), `docs/CALCULATION_ADMIN/CALCULATION_ADMIN_TECHNICAL_SPECIFICATION.md` (новый §12.5, обновления §3.2/§6/§6.2/§8.1/§11/§12.3/§12.4), `docs/CALCULATION_ADMIN/CALCULATION_ADMIN_DATA_AND_VERSIONING_DESIGN.md` (строка ADR-02 и вопрос об IdP — устранено противоречие «NOT_IMPLEMENTED/CA-T-602-603 не реализованы» с планом v0.77–v0.78: код DONE, deployment OPEN), `docs/CALCULATION_ADMIN/ADR-02-auth-rbac.md` (статусная пометка Q6, решение ADR не менялось).

**Отдельный ADR:** слой управляемых правил комплектации (Q1) — необходимость и зависимости зафиксированы в ТЗ (задача **T-0.6** Фазы 0 + матрица 11.3; зависимости ADR-06, раздел 04); содержание ADR не утверждается, не начинается.

### Ограничения (обязательные) — соблюдены
- Production-код, тесты, конфигурация, архитектура — **не изменялись**; Git-операций не выполнялось; новых документов не создавалось.
- **CA-T-602/603 не закрывались и не переносились** (Q6); статусы `CALCULATION_ADMIN_IMPLEMENTATION_PLAN.md` не менялись; закрытые решения и задачи не пересматривались.
- Рекомендации аналитика (`ADMIN_TARGET_STRUCTURE_RECONCILIATION.md` §16-варианты) решениями не признаны; неподтверждённые вопросы сохранены: объём ручного создания `CatalogItem`/`ModulePreset` (Q2), кухонная кромка (reconciliation §9 п.19), вопросы Q-01…Q-14 ТЗ (§12.4).
- Архитектура сверх подтверждённых решений не менялась; scope Этапа 1 целевой модели не расширялся.

---

## Stage 9 / Block 10 — MANAGED ASSEMBLY RULES: SLICE 1–3 (реализация)

Реализация ADR-07 (утверждённые Q7-03/04/07/08а/10/11/13). Формулы/движок и `PricingVersion` не менялись; HTTP/UI и операция перехода не добавлены.

| ID | Задача | Статус | Факт |
|---|---|---|---|
| CA-T-610 | Slice 1: контракт `ManagedRule`/`RulesSnapshot`, draft-хранение, whitelist-валидация, публикация неизменяемого снимка, разрешение снимка | **DONE** | `src/lib/admin/managed-rules.ts`; коллекции `managed-rules.json`, `rules-snapshots.json`, `managed-rule-lineage.json`; аудит `rule.create/update/publish`; **lifecycle (D-2):** явный выбор draft-правил (`id`+`expectedVersion`), запрет авто-публикации, immutable published-редакции, новая draft-редакция, `contentHash` и проверка целостности; 29 тестов |
| CA-T-611 | Slice 2: `StoredProject.rulesSnapshotId`, интеграция в DataResolver (active/pinned), пятая группа `CalculationInputs.rulesSnapshot`, fail-closed `RULES_SNAPSHOT_*` | **DONE** | `types.ts`, `data-resolver.ts`, `contract.ts`, `projects.ts`; 7 интеграционных тестов; полный прогон 1103 passed |
| CA-T-612 | Slice 3: операция перехода проекта на другой снимок (Q7-11: `expectedVersion`, атомарный аудит, идемпотентность) | **DONE** | `src/lib/admin/project-rules-transition.ts`: preflight, optimistic locking по `updatedAt`, журнал намерения `rules-transition-journal.json`, аудит после записи с откатом при ошибке аудита, восстановление незавершённых операций, replay результата исходной операции (не текущего проекта); 17 тестов |
| CA-T-613 | Slice 4: HTTP-маршруты и UI правил | **DONE** | Read API (`GET /api/admin/rules`, `/[id]` с редакциями, `/snapshots`, `/snapshots/active`, `/snapshots/[id]`); draft API (`POST`, `PATCH`, `POST /[id]/revision`); publication API (явный выбор + `expectedVersion` + подтверждение; production gate); transition API с replay; UI `/admin/rules`; RBAC `catalog.write`/`price.publish`/`recalc.run`, CSRF/rate-limit; 13 API + 5 UI-helper тестов. Архивация draft не реализована (нет доменной операции) |
| **NEW-N3** | Инфраструктура: межколлекционная транзакция Storage Adapter (проект + аудит) | **BACKLOG** | Отдельная задача по D-4; в CA-T-612 не реализовывалась, атомарность не заявляется |
| **NEW-N1** | Перенос норм 1.1/1.2 (полосы петель, плотности фасадов) в Managed Rules + подключение Engine | **DONE** | Engine читает нормы только из `rulesSnapshot` (`rule-wardrobe-hinge-band-*`, `rule-wardrobe-facade-density-*`), fail-closed; `calcVersion` → `calc-2026.11.2` + manifest; дубли `AdminParameter` удалены; кодовые константы — только legacy/validation-defaults (не Engine). **Открыто:** подтверждение `source=owner_confirmed` до production-наполнения |
| **NEW-N2** | Ограниченная диагностика Managed Rules и проектов (read-only) | **DONE** | `/api/admin/rules/diagnostics/*` + UI `/admin/rules/diagnostics`: статусы/причины (legacy, unknown, corrupt, missing norms, invalid rules), применённые правила, закреплённый/активный snapshot, статическая связь `line:<CalculationLineId>`; мутаций нет. Полная трассировка не реализована (нужен контракт) |
| **NEW-N4** | Production readiness: D-7–D-11 (seed, source, gate, journal/audit recovery, recovery at startup) | **DONE (техническая часть)** | `managed-rules-seed.ts` + `/api/admin/rules/import` (27 fixed id, draft, preliminary, идемпотентно); `rules-publication-config.ts` (FORMAKUB_ENV/flag/startup); `rules-publication-journal.ts` + recovery при старте/перед публикацией; **публикация без journal невозможна** (operationId генерируется сервером); runbook. CA-T-511 не закрыт: нужно подтверждение норм и production provisioning |

**Ограничения соблюдены:** нормы сверх Q7-08а не переносились; дублей manifest-параметров нет; нулевые тарифы/правила не подставляются; автоматический/пакетный перерасчёт не вводился; legacy-проекты не мигрировали; Git-операций не было.

**Решения D-1–D-6 (2026-11-13):** ADR-07 утверждён (D-1); lifecycle публикации реализован (D-2); перенос норм N1 не начат (D-3); ограничение атомарности принято с журналом восстановления, NEW-N3 зарегистрирована (D-4); инспектор N2 не начат (D-5); publish-маршруты не включены (D-6).

**Эксплуатационное предусловие:** до первой публикации снимка правил create/preview fail-closed; проекты без `rulesSnapshotId` не пересчитываются (чтение сохранено) — следствие утверждённых Q7-02/Q7-11.

---

## Следующий блок (кандидаты — НЕ начинать без определения)

Блок 1 диагностический; исправления по его результатам автоматически **не** запускаются.
Кандидаты отсортированы по влиянию на результат:

| Кандидат | Источник | Тип |
|---|---|---|
| ~~Закрыть **TG-C1/TG-C2/TG-H1/TG-H2/TG-H3**~~ — закрыты в Block 3 | TEST_COVERAGE_AUDIT §6.1–6.6 | DONE |
| ~~Production-исправление по **D1/R2**~~ — исправлено в Block 4 | SINGLE_SOURCE_OF_TRUTH_AUDIT §5 D1 | DONE |
| ~~Production-исправление по **R1/R6**~~ — исправлено в Block 4 | Block 3 `led-domain.test.ts` | DONE |
| Решение владельца по **U-3/U-4** (расход корпуса), **U-5** (область коэффициента сложности) — U-2/TG-C3 закрыт в Block 4 | CALCULATION_CORRECTNESS_AUDIT §11 | решение — **подготовлено в Block 8** (`OWNER_DECISIONS_STAGE9_BLOCK8.md` §1–3), ждёт решения |
| ~~Решение владельца по **A17-2 / A16-4**~~ — получено в Block 6: тарифы 11 800/14 400/18 600 ₽/м² подтверждены как исторические, старые проекты read-only, пересчёт запрещён | `OWNER_DECISIONS_STAGE9_BLOCK5.md` §1.6 | DONE |
| ~~Решение владельца по **A17-3**~~ — получено в Block 6: не применяется, не вводить минимальную оплачиваемую длину, не удалять без отдельного согласования | `OWNER_DECISIONS_STAGE9_BLOCK5.md` §3.8 | DONE |
| Виза на **A17-4** — независимая проверка golden: расхождений **нет**, правки не требуются (ручной расчёт §2 документа) | `OWNER_DECISIONS_STAGE9_BLOCK5.md` §2 | подтверждение (проверено Block 5, не оспаривалось) |
| ~~**A18-1** — барьер legacy-фасадов вне путей пересчёта~~ — **исправлено в Block 7A**: guard в `resolveCalculationInputs` для всех операций + отказ в `createLead`, единый контракт `LEGACY_FACADE_BLOCK_MESSAGE`, 18 тестов | PROJECT_AUDIT A18-1 | DONE |
| Решение владельца по **D-5/D-6** — список промокодов сайта и отображаемые UI-ставки (content vs опубликованная версия) | SINGLE_SOURCE_OF_TRUTH_AUDIT §7.2–7.3 | решение — **подготовлено в Block 8** (`OWNER_DECISIONS_STAGE9_BLOCK8.md` §4–5), ждёт решения |
| **C-6** — обновить FORMULA_REGISTRY/dependency-map: runtime-канон = `engine.ts`, legacy пометить устаревающим | SINGLE_SOURCE_OF_TRUTH_AUDIT §9 C-6 | задача (документация/реестр) |
| **Следующий блок (предложение Block 6):** Block 7 — коммерческие правила: TG-M1 (фикс. промокод DEMO5000 + матрица ворот), TG-M7 (мёртвые правила как инертные), независимая ручная проверка wardrobe-golden; без production-изменений и решений владельца | PROJECT_BACKLOG Block 6 / отчёт | тесты + документация |

---

## Готово ранее (Stage 8 и раньше)
- Stage 8: 93 файла / 945 тестов PASS, typecheck и lint PASS.
- Фактический baseline этой сессии: **94 файла / 948 тестов PASS**.

---

## Stage 10 / Block 1 — CALCULATION ADMIN: CATALOGS, DATA SOURCES, INSPECTOR (реализация)

Единая read-only административная система поверх существующих источников. Новые коллекции, второй калькулятор и новые API не создавались. Мутации остаются в существующих защищённых сервисах.

| ID | Задача | Статус | Факт |
|---|---|---|---|
| CA-A-01 | Read-model каталогов и модулей (`catalog-model.ts`) | **DONE** | 16 логических групп; 8 типов кухни; шкаф — конфигурация (не модули); состав с relation/condition/quantitySource/PriceItem/evidence |
| CA-A-02 | Группировка навигации A–K | **DONE** | `navigation.ts` + `AdminShell`; новые маршруты materials/data-sources/calculations |
| CA-A-03 | Расширенный обзор | **DONE** | статусы каталогов, модули, preliminary-нормы, published/draft версии, битые priceRefs, активный снимок |
| CA-A-04 | `/admin/catalogs` — логические группы и покрытие | **DONE** | CONFIRMED/PARTIAL/NOT_FOUND; карточка показывает резолв priceRefs, суммы из published snapshot и связанные правила |
| CA-A-05 | `/admin/materials` | **DONE** | body/facade/countertop/plinth, attrs, статусы, priceRefs, отсутствие sourceRef показано явно |
| CA-A-06 | `/admin/modules` + `/admin/modules/[type]` | **DONE** | группы, пресеты, карточка состава, правила, тарифы, реализация; шкаф отдельно |
| CA-A-07 | `/admin/data-sources` | **DONE** | confirmed/preliminary/legacy/missing/conflict; конфликты ссылок каталог→тариф; проектные pins |
| CA-A-08 | `/admin/calculations` + `/[projectId]` | **DONE** | проект → модули → строки → правила → версии; ограничения трассировки показаны явно; read-only |
| CA-A-09 | `/admin/versions` — раздельные версии | **DONE** | PricingVersion, RulesSnapshot, publication journal, project transitions, audit |
| CA-A-10 | `/admin/diagnostics` — расчётные данные | **DONE** | отсутствующие тарифы, preliminary, битые ссылки, состав модулей; без ложных ошибок |
| CA-A-11 | Тесты и документация | **DONE** | catalog-model 9, data-sources 4, inspector 4, navigation 5, admin-pages integration 3; новый документ `CALCULATION_ADMIN_CATALOG_MODEL.md`, ТЗ §12.6 |

**Ограничения (соблюдены):** формулы/движок/цены/схемы версий не изменялись; production-флаг публикации не включался; production DB/seed не запускались; RBAC/CSRF/rate-limit/same-origin не ослаблялись; новые API не создавались.

**Явные ограничения результата:** сохранённый `PriceBreakdown` не содержит id строки/priceItemId/нормы количества — полная component-level трассировка не реализована и требует отдельного решения; BOM/раскрой отсутствует; отдельные справочники кромки/петель/направляющих/крепежа не создавались (PriceItem + attrs).

### Audit checkpoint (Stage 10 / Block 1)

Проверены критерии завершения §11: навигация, группы каталогов, модули и состав, переходы к каталогу/правилам, источники параметров и цен, правила, цены/версии, Inspector, проекты/снимки, диагностика, отсутствие фиктивных сущностей, сохранение ADR, зелёные проверки, синхронная документация. Ложных заявлений о полной трассировке нет.

| ID | Улучшение | Статус | Причина / условие |
|---|---|---|---|
| CA-A-IMP-01 | Component-level trace: quantity + priceItemId + rule на строку сохранённого расчёта | **BLOCKED** | Требует изменения контракта `CalculationBreakdown`/`PriceBreakdown` и отдельного архитектурного решения; текущие данные этого не содержат |
| CA-A-IMP-02 | Использование существующего `/api/admin/price-items/[id]/references` в UI цен | **OPEN** | API есть, отдельная карточка использования в UI не реализована; не блокирует текущие критерии |
| CA-A-IMP-03 | Браузерный smoke admin-разделов под реальной сессией | **OPEN** | Нет браузерной автоматизации/тестовой OIDC-сессии в окружении; сборка и data-layer тесты выполнены |
| CA-A-IMP-04 | Отдельные справочники кромки/петель/направляющих/крепежа | **OPEN** | В модели это PriceItem + attrs; создание коллекций = новое решение, не выполнялось |
| CA-A-IMP-05 | Плотность/физические характеристики материалов | **OPEN** | Отсутствуют в фактической модели; добавлять без подтверждения нельзя |
| CA-A-IMP-06 | Детекция конфликтующих дублей определений в Data Sources | **OPEN** | Сейчас конфликтами считаются только неразрешимые ссылки каталог→тариф; расширение требует согласованных правил |

---

## Research record — Component domain model (2026-11-13)

**Результат исследования зафиксирован. На момент исследования реализация не начиналась; управляемый состав реализован в Stage 10 / Block 2 ниже.**

Создан `docs/CALCULATION_ADMIN/COMPONENT_DOMAIN_MODEL_PROPOSAL.md`:
- инвентаризация `CatalogItem`, `ModulePreset`, `PriceItem`, `PricingVersion`, `ManagedRule`, `RulesSnapshot`, `StoredProject`, `MODULE_COMPOSITION`;
- доказано, что `MODULE_COMPOSITION` — производное read-model, а не источник истины;
- разделены физический компонент, норма и тариф;
- зафиксированы потери информации в Engine / `CalculationBreakdown` / `PriceBreakdown` / `priceHistory`;
- предложен ERD и вариант **A + один новый агрегат `CompositionVersion`** только при утверждении управляемого состава;
- перечислены вопросы владельцу (component master, версия состава, необходимость полной трассы, подтверждённые данные фурнитуры).

Новые подзадачи не создавались; код, данные, БД, API, формулы, Engine и версии не изменялись.

---

## Stage 10 / Block 2 — COMPOSITION MANAGEMENT (реализация)

| ID | Задача | Статус | Факт |
|---|---|---|---|
| CA-COMP-01 | `CompositionVersion`/`CompositionLine` схемы | **DONE** | `composition-schema.ts`; draft/published/superseded; immutable published; `version`, `contentHash`, `rulesSnapshotId?` |
| CA-COMP-02 | Сервис draft/publication | **DONE** | `composition.ts`: create/update/delete draft, validate, publish, expectedVersion, contentHash, audit; published не редактируется |
| CA-COMP-03 | Journal + recovery | **DONE** | `composition-journal.ts`; recovery при старте (`instrumentation.ts`) и перед публикацией; межколлекционная атомарность не заявляется |
| CA-COMP-04 | Детерминированный seed | **DONE** | `composition-seed.ts`: импорт `MODULE_COMPOSITION` в draft, fixed id, идемпотентно, source=preliminary, без фиктивных line |
| CA-COMP-05 | API | **DONE** | `/api/admin/compositions` + `[id]`, validate, publish, import, project composition-transition; RBAC catalog.write/price.publish/recalc.run |
| CA-COMP-06 | UI состава | **DONE** | `/admin/modules`, `/admin/modules/[type]`; draft-редактор, добавление/удаление/изменение строк, validate, publish, история |
| CA-COMP-07 | Project pin | **DONE** | `StoredProject.compositionVersionId?`; optional, schemaVersion не повышен; transition с expectedUpdatedAt/audit; старые проекты читаются |
| CA-COMP-08 | DataResolver preflight | **DONE** | published/покрытие типов/наличие тарифов в PriceSnapshot для закреплённой версии; без pin расчёт не блокируется |
| CA-COMP-09 | Engine/component trace | **BLOCKED** | формулы/суммы не изменены; `CalculationBreakdown` не расширен; trace требует отдельного ADR |
| CA-COMP-10 | Новые catalog kinds фурнитуры | **NOT STARTED** | нет подтверждённых данных; фиктивные компоненты не создавались |
| CA-COMP-11 | Браузерный smoke под реальной сессией | **OPEN** | сборка/сервисные тесты выполнены; browser automation отсутствует |

**Ограничения:** NEW-N3 не использован; production gates/seed/DB не менялись; RulesSnapshot/ADR-07 не менялись; формулы/Engine/Legacy/геометрия не менялись.

---

## Stage 10 / Block 3 — COMPOSITION REMEDIATION Q1–Q8 (2026-11-16)

Закрыты CM-A01–CM-A35 по аудиту `COMPOSITION_MANAGEMENT_COMPREHENSIVE_AUDIT.md`; реализованы Q1–Q8.

| Результат | Кол-во |
|---|---:|
| FIXED | 35 |
| PARTIAL | 0 |
| NOT REPRODUCED / BLOCKED / NOT FIXED | 0 |

Добавлены `composition-hash`, `composition-code-registry`, `composition-transition-journal`, API confirm/production-approval, `ADR-08`, remediation report. Обновлены schema/service/UI/DataResolver/projects. Тесты: 3 файла / 28 targeted PASS; полный 119 / 1235 PASS; typecheck/lint/build PASS.

Остаточные ограничения: Engine/component trace вне scope; OIDC E2E выполнен (2 pre-existing public configurator checks fail; 1 editor marker false-negative).

---

## Stage 10 / Block 4 — COMPOSITION → ENGINE INTEGRATION: DESIGN (READ/ANALYZE/DESIGN/VERIFY, 2026-11-16)

Исследование архитектуры и технический проект интеграции Composition Management с Calculation Engine. **Код не менялся** (только документ).

| ID | Task | Status |
|---|---|---|
| S10-B4-01 | Изучить ADR-06/07/08, audit/remediation Composition | **DONE** |
| S10-B4-02 | Восстановить фактический поток расчёта (файлы/функции/типы) | **DONE** — §2–§3 дизайна |
| S10-B4-03 | Определить точки интеграции и где живут нормы (код vs данные) | **DONE** — §2.3, §4 |
| S10-B4-04 | Сравнить варианты A/B/C и рекомендовать один | **DONE** — рекомендован **вариант B** (trace/сверка вне Engine) |
| S10-B4-05 | Спроектировать целевую архитектуру, правила quantityRef/condition/цен/pins | **DONE** — §6–§9 |
| S10-B4-06 | Модель компонентной трассировки без изменения `CalculationBreakdown` | **DONE** — §10 (этап 1: read-only Inspector) |
| S10-B4-07 | Стратегия обратной совместимости/миграции | **DONE** — §11 (автопереходов нет) |
| S10-B4-08 | Изменения по файлам, риски, план, критерии приёмки | **DONE** — §12–§15 |
| S10-B4-09 | Согласование решений владельца В-1…В-7 | **DONE** — утверждены (`COMPOSITION_ENGINE_INTEGRATION_DESIGN.md` §6, `[УТВЕРЖДЕНО]`); реализованы E1–E4 (S10-B4-10…18) |
| S10-B4-10 | E1: выделить `resolveCompositionPreflight`, handoff `compositionPreflight` | **DONE** — `data-resolver.ts`, семантика block сохранена, drift-warnings отделены |
| S10-B4-11 | E1: изолированный `composition-resolver.ts` / `resolveCompositionTrace` | **DONE** — только `fixed`-quantity, условия fail-closed, матрица единиц §22.3 |
| S10-B4-12 | E1: целевые тесты + typecheck + lint | **DONE** — 1250 тестов PASS, tsc/eslint PASS |
| S10-B4-13 | E2: API pass-through `compositionVersionId` (create/preview/save) | **DONE** — additive-optional, replay-fingerprint согласован |
| S10-B4-15 | E2: trace после Engine + `compositionTrace` в ответе `/api/calculation-inputs` | **DONE** — не влияет на итог Engine |
| S10-B4-16 | E2: Inspector — карточка Composition Trace (computed/blocked/absent/unavailable) | **DONE** — live-вычисление; сохранение в историю = E4 |
| S10-B4-17 | E3: сквозные интеграционные и регрессионные проверки | **DONE** — +4 теста, 1263 PASS, дефектов E1/E2 не найдено |
| S10-B4-18 | E4: сохранение `compositionTrace` в `ProjectPriceHistory` | **DONE** — additive-optional, чтение из снимка, live-путь только для старых записей |
| S10-B4-19 | E5: обязательность `pins.priceVersionId` при публикации (охват — решение О-3) | **DEFERRED** — решение владельца 2026-11-17: до появления эксплуатационных данных (О-3/E5, design §19); пересмотр после реальных записей Composition и измеримых drift-сигналов |
| S10-B4-14 | О-1…О-6 + R-01a + матрица единиц §22.3 (решения владельца) | **ЧАСТИЧНО** — О-2…О-6 решены владельцем 2026-11-17 (design §19); О-1 — таблица сопоставления «CompositionLine → CalculationLineId» в данных отсутствует (§13.4), whitelist E1 **не расширен**, §13.1 предъявлена владельцу для отдельного подтверждения |

**Документ:** `docs/CALCULATION_ADMIN/COMPOSITION_ENGINE_INTEGRATION_DESIGN.md`.
**Ограничения:** Engine/Legacy/`CalculationBreakdown`/геометрия/ADR-07 не изменялись; NEW-N3 не использован; новых kinds/состава шкафа нет.

## Project Lifecycle (модель D) — реализация Rev.4

| ID | Task | Status |
|---|---|---|
| PL-A | Типы и схема истории: optional `kind`/`revisionNumber`/`config`/`configFingerprint`; `LeadPayload.revisionId` | **DONE** |
| PL-B | `project-revisions.ts`: классификация, fingerprint, synthetic, no-op, `nextRevisionNumber`; `saveProjectRevision`; ревизия №1 в POST; `price_event` в пересчёте | **DONE** |
| PL-C | `PATCH /api/projects/[id]`; `GET.currentRevision` без `revisions[]`; rate-limit; безопасные ошибки | **DONE** |
| PL-D | Привязка заявок к ревизии (валидация, fallback, legacy `null`) | **DONE** |
| PL-E | Клиент: PATCH вместо POST, `dirty`, 409 + загрузка актуальной версии, `revisionId` в форме | **DONE** |
| PL-F | T-01…T-30 + полный прогон (127 файлов / 1338 тестов — на момент этапа PL-F), typecheck, lint, build, браузерная проверка | **DONE** |
| PL-G | Обновление `PROJECT_PROGRESS` / `PROJECT_AUDIT` / статусов ADR и плана | **DONE** |


## Project Lifecycle — post-audit remediation

| ID | Task | Status |
|---|---|---|
| PL-R1 | F-01/F-03/F-16: composition pin при PATCH (существующий pin, trace, CAS) + тесты | **DONE** (superseded policy — OQ-10) |
| PL-R2 | F-02: валидация до нормализации (facadeThickness) | **DONE** |
| PL-R3 | F-04/F-05/F-06: fingerprint-семантика, atomicity-документация, fault-тест, тестовые пробелы | **DONE** |
| PL-R4 | F-07…F-15: no-op, lines-ограничение, удаление мёртвого кода, план `source`, rate-limit, ошибки, operationId, replay | **DONE** |
| PL-R5 | Синхронизация плана/прогресса/аудита; OQ-10…OQ-12 | **DONE** (OQ — за владельцем) |


## Project Lifecycle — final decisions

| ID | Task | Status |
|---|---|---|
| PL-OQ10 | Superseded composition pin — fail-closed (owner APPROVED) | **CLOSED** |
| PL-OQ11 | rulesSnapshotId: pin не меняется, правила в trace (owner APPROVED) | **CLOSED** |
| PL-OQ12 | Идентичность строк: `lineIds` + id/amount, legacy fallback | **CLOSED** |
| PL-FINAL | Финальная приёмка v1 (127 файлов / 1362 теста, build, browser) | **DONE** |

## UI конфигуратора — плитка фартука (2026-11-18)

| ID | Task | Status |
|---|---|---|
| UI-TILE-1 | Каталог плитки (`src/lib/configurator/tile.ts`): форматы 120×60 (120 по горизонтали, только прямая/диагональ), 20×30 и 30×20 (горизонт), 10×20 и 20×10 (горизонт), 10×10, 5×5, 2×2; укладки — прямая, вразбежку, ёлочка (только для сторон 1:2), диагональ 45°; палитра 7 однотонных цветов | **DONE** |
| UI-TILE-2 | Отрисовка фартука на 2D-схеме: от верха столешницы до низа верхнего ряда (56 см), масштаб 1 ед. = 1 см, фаза рисунка от столешницы; слой позади модулей | **DONE** |
| UI-TILE-3 | Секция «Фартук (плитка)» на вкладке «Материалы» (только кухня); выбор формата/укладки/цвета хранится в локальном стейте, в конфиг/проект/API не попадает | **DONE** |
| UI-TILE-4 | Тесты каталога (11): допустимые укладки по форматам, палитра, нормализация, покрытие ячейки без щелей/наложений (прямая, вразбежку, ёлочка), поворот диагонали | **DONE** |
| UI-TILE-5 | Валидация: 129 файлов / 1383 теста PASS, `tsc`, `eslint`, `build`; браузерные проверки кухни и шкафа | **DONE** |
| UI-SINK-1 | Разрез мойки на 2D-схеме (режим «Наполнение»): чаша с наклонными стенками и дном на визуальной средней глубине 20 см, слив | **DONE** |
| UI-SINK-2 | Красноватый пунктирный контур объёма коммуникаций (сифон/трубы) под чашей; подпись «Коммуникации» внутри контура | **DONE** |
| UI-SINK-3 | Правило «2 опоры»: полки и ящики в секциях мойки требуют опоры (боковина или перегородка) с обеих сторон; край зоны коммуникаций опорой не считается. Недостающая перегородка у края зоны добавляется вместе с наполнением (2 и 3 фасада) и исчезает вместе с ним | **DONE** |
| UI-SINK-4 | Fail-closed: если перегородку у зоны поставить некуда — UI блокирует наполнение, validation выдаёт ошибку, нормализация снимает полки/ящики | **DONE** |
| UI-SINK-5 | Тесты правила (3): авто-перегородка при 3 фасадах слева/по центру, исчезновение без наполнения, запрет при нехватке места; валидация 129 файлов / 1386 тестов PASS | **DONE** |
| UI-SINK-6 | Баг: при выборе бутылочницы в секции 2 «разъезжалась» нижняя часть мойки — чаша, контур коммуникаций и подпись считались по min…max ВСЕХ comms-секций, включая не редактируемый остаток за границей бутылочницы (deadRange). Отрисовка привязана к монтажной зоне мойки (`SinkLayout.zoneLeftCm/zoneRightCm`, кламп по боковинам) | **DONE** — прогон 2026-11-18: 129 файлов / 1390 тестов PASS, `tsc`, `eslint`, Docker build PASS |
| UI-SINK-7 | Тесты зоны: бутылочница (2 фасада, мойка слева) и 3 фасада по центру — `zoneLeftCm/zoneRightCm` не меняются, comms-остаток выходит за зону | **DONE** — прогон 2026-11-18: PASS |
| UI-SINK-8 | Пересчёт фасадов мойки: при ширине < `threeDoorMinWidth` (100 см) сохранённое `sinkFacades: 3` автоматически приводится к 2 в `normalizeSinkModule` — ошибка validation «Конструкция с тремя фасадами доступна от 100 см» и красная заливка всего модуля (включая бутылочницу) больше не возникают; `normalizeSinkModule` идемпотентен | **DONE** |
| UI-SINK-9 | Сообщение о пересчёте: `updateConfig` (ConfiguratorStudio) сравнивает `sinkFacades` sink-модуля и при 3 → 2 показывает короткое уведомление над 2D-сценой «Модуль под мойку: N см — выбрано 2 фасада (3 доступны от 100 см)», автоскрытие 5 с (существующий notice-механизм) | **DONE** |
| UI-SINK-10 | Регресс-тесты (2): 3 фасада на 100 см → 90 см даёт 2 фасада (идемпотентно); 90 см / мойка 600 слева без отступа / бутылочница 15: до нормализации ошибка есть, после — нет, бутылочница в крайней секции без конфликта | **DONE** — 129 файлов / 1390 тестов PASS |

## Geometry QA Module для кухонного калькулятора (2026-11-18)

| ID | Task | Status |
|---|---|---|
| QA-1 | Geometry Test Engine: exhaustive по всем реальным типам модулей (ширины с шагом 5 см, min/default/max высот и глубин, полки, ящики, мойка: размеры/позиции/фасады/наполнение). Layout строится только на production-функциях (`kitchenFacadeField`, `facadeStack`, `sinkLayout`, `sinkGeometry`, `computeSupports`, `kitchenLowerTotalHeightCm`, `kitchenCountertopOverhangMm`) | **DONE** |
| QA-2 | Инварианты и пересечения: конечность координат, отрицательные размеры, наложение модулей/фасадов, границы фасадов и ящиков, зона/вырез мойки, перегородки в зоне, бутылочница у края, столешница (покрытие + выступ ≥ 20 мм), цоколь, опоры (в габаритах и по пролёту), подсветка. Касание ≠ пересечение (допуск 0.001 см) | **DONE** |
| QA-3 | Combination: 17 целевых сценариев (шкаф+шкаф, шкаф+мойка, мойка+бутылочница, мойка+ящики, техника на своих опорах, пенал/техника, смешанные ширины, нижний+верхний ряд, без цоколя, скрытый цоколь, тонкая столешница, толстый фасад, пенал в середине, широкая мойка), pairwise по типам, pairwise по параметрам конфигурации | **DONE** |
| QA-4 | Stress: seeded (mulberry32) генерация конфигураций, воспроизводимость по seed, детерминированные id, `ensureMinTotalWidth`; невалидные конфигурации получают INVALID_CONFIGURATION, а не падение | **DONE** |
| QA-5 | Visual Regression: 5 сценариев (desktop/mobile, мойка с бутылочницей, смешанный ряд, пенал+техника) на настоящей KitchenScene; драйвер Playwright (динамический импорт) или Chrome CDP (`FORMAKUB_QA_CDP_URL`); screenshot + DOM-метрики (число модулей, нулевые размеры, визуальные наложения, ошибки консоли); baseline-хэши (сравнение только при `FORMAKUB_QA_VISUAL_STRICT=1`) | **DONE** |
| QA-6 | Серверный runner: in-process (ADR-05-подобный), один активный запуск (409), прогресс с heartbeat, остановка, сохранение частичных результатов, изоляция исключений теста (`QA_TEST_CRASH`), повтор теста по сохранённой конфигурации | **DONE** |
| QA-7 | Admin UI: `/admin/qa` (статус, 12 метрик, динамика к предыдущему запуску, группы, запуск с настройками, прогресс, остановка, история) и `/admin/qa/[id]` (фильтры по группе/статусу/типу ошибки/модулю/поиску, issues с координатами и ожидаемым/фактическим, JSON конфигурации, screenshot, seed, повтор теста) | **DONE** |
| QA-8 | API: `GET/POST /api/admin/qa`, `GET /api/admin/qa/[id]`, `POST .../cancel`, `POST .../retry`, `GET .../artifact` — с session-guard; мутации через `guardAdminMutation("recalc.run")` (RBAC + same-origin + rate-limit) | **DONE** |
| QA-9 | Хранение: коллекция `geometry-qa-runs.json` (JSON/SQLite через ADR-01), история 20 запусков, до 300 детальных результатов, артефакты в `data/qa-artifacts/<runId>`, очистка артефактов удалённых запусков, recover stale → interrupted | **DONE** |
| QA-10 | Верификация: vitest 130 файлов / 1401 тест PASS; `tsc --noEmit` PASS; `eslint .` PASS; `next build` PASS; Docker-образ пересобран; browser E2E (Chrome CDP): запуск из админки → прогресс → отчёт → детали → фильтры → повтор; visual-группа 5/5 PASS на реальной сцене | **DONE** |

## Русификация админки (2026-11-19)

| ID | Task | Status |
|---|---|---|
| RU-1 | Перевод отображаемых строк Calculation Admin: QA-метрики/группы/статусы, чипы (real data, read-only, append-only, optimistic locking), eyebrow-заголовки, статусы правил/прайсов/каталогов/пересчётов, секции журнала версий, легенды диагностики, черновики составов. Идентификаторы API/данных (`PricingVersion`, `AdminAuditLog`, `sourceRef`, `assigns`, `int/decimal/…`, коды audit-действий) не переводятся | **DONE** |

| CFG-1 | Панель «Материалы» конфигуратора: компактный вид по образцу панели «Состав» — пояснения перенесены под знак «?» (`HelpHint`), сохранение выбранного покрытия при смене материала фасада, порядок действий материал → покрытие → толщина → геометрия | **DONE** |
| CFG-2 | Панель «Материалы»: выровнены по вкладке «Состав» размеры шрифтов, группировка и сетки на 100% (метки, чипы, карточки, ритм отступов) | **DONE** |
| CFG-3 | Убрать внутреннюю прокрутку во вкладках конфигуратора кухни на широких мониторах: «Материалы», «Столешница», «Фурнитура» — 2 колонки при ≥1700px как в «Составе», компактная группировка секций | **DONE** |
| CFG-4 | «Столешница»: секция «Опции кухни» разбита на «Цоколь», «Подсветка верхнего ряда», «Опоры»; чип-группы вместо карточек у второстепенных опций, расчётные блоки в одну строку, панель настроек использует всю высоту экрана на ≥1700px | **DONE** |
| CFG-5 | «Материалы»: убраны подсказки «?» с меток «Формат, см», «Укладка», «Толщина фасада, мм» и с заголовка секции «Фасады» (остались у «Корпус», «Материал», «Геометрия фасада», «Фартук») | **DONE** |
| CFG-6 | «Фурнитура»: убраны подсказки «?» у «Ручки» и «Открывание», убрана подпись «При включении ручка переключится на «Без ручек»»; исправлена боковая прокрутка панели (ползунок переключателя выходил за трек, чип-ряд цоколя не влезал в узкую панель) | **DONE** |
| CFG-7 | Верхний ряд не заезжает на пенал: единая раскладка рядов (`kitchenLayout`), верхние модули идут по свободным пролётам, ширина ограничена пролётом (вплотную к пеналу), автоподрезка с уведомлением при изменении нижнего ряда, перепрыгивание пенала | **DONE** |
| CFG-8 | 2D-схема кухни: ручки по правилу (горизонтально у кромки, 4 см от края; база/варочная — справа; мойка 1/2/3 створки; ящики без изменений; бутылочница по центру; пенал — вертикально у левого края по центру столешницы; верхний ряд — снизу с чередованием по позиции); цоколь — единая полоса без швов | **DONE** |
| CFG-9 | 2D-сцена: нейтральный серый фон `#CDD3D9` вместо тёплого бежевого градиента — светлые фасады и плитка фартука не сливаются с фоном, тёмные сохраняют контраст | **DONE** |
| CFG-10 | 2D-сцена: корпус (боковины, каркас) — в цвет корпуса, задняя стенка ХДФ — всегда белая; подпись зоны коммуникаций — тёмная, читаемая на светлом фоне | **DONE** |
| CFG-11 | Геометрия фасада отменена: убраны наценки (×1.16 / ×1.08) из расчёта, блок «Геометрия фасада» и кнопки «Ровный/Рамочный/Без ручек»; фасад всегда ровный, поле `facadeStyle` сохранено для совместимости и нормализуется к `flat`; в гардеробе убрана рамка шейкера | **DONE** |
| DOC-1 | Актуализированы текущие спецификации после отмены наценок стилей: инвентарь модулей, техспецификация админки, пометка в историческом аудите, запись в PROJECT_AUDIT; в админке справочник помечен «исторический, без наценки» | **DONE** |
| CFG-12 | «Столешница»: убраны ЛДСП+HPL и массив; Compact HPL 26/28/38 (деф. 26), акрил 30/40, кварц 20/30/40, керамогранит без изменений; цоколь без заголовка/подсказки/крепления/подписи-расчёта; ЛДСП 16 мм и только ПВХ 2 мм; пластик 13 мм; алюминий и нержавейка удалены; крепление только клипсы; старые проекты мигрируют (ldsp_hpl→compact, массив→кварц, алюминий/нержавейка→ЛДСП, скрытое→клипсы, 0,4 мм→2 мм) | **DONE** |
| CFG-13 | «Столешница и освещение»: убраны подсказки секции и «Управления», сводка «Включено · …», цены из подсказок профиля/рассеивателя, блок-расчёт ленты и секция «Опоры»; вкладка переименована; свечение ленты на 2D-схеме усилено (ореол, ярче градиент) | **DONE** |
| CFG-14 | Перекомпоновка конфигуратора: ошибки, стоимость, промокод и кнопки «Сохранить»/«Оформить заявку» — под панелью настроек (слева), нижняя фиксированная плашка удалена; панель настроек заполняет высоту экрана, вкладки без внутреннего скролла на 1920×950/1080 и 2560×1440 | **DONE** |
| CFG-15 | Пеналы открываются в «Показать наполнение» (полки по `shelves`); столешница без наезда — вынос 0,8 см только на открытых торцах ряда; цоколь декоративный: высота ряда от него не зависит, при выключенном цоколе рисуются ножки | **DONE** |
| CFG-16 | Опоры по таблице владельца: тумбы 4/5/6 (80/90–100/120 см), пеналы 4 до 60 см и 6 от 80, холодильник 60 см — 6 (флаг «Встроенный холодильник»); центральная одиночная опора для 5; пеналы автоматически на усиленной системе (отдельные позиции прайса heavy); нагрузки 150/250 кг; ножки на схеме по фактическим позициям | **DONE** |

## Конфигуратор: модуль «Варочная + духовой шкаф» (`hobOven`) (2026-11-20)

| ID | Task | Status |
|---|---|---|
| HBO-1 | Тип модуля `hobOven` в `types.ts` / `schema.ts` / `KITCHEN_MODULES` (600 мм фикс., H 70–85, D 55–58, `basePrice` 11 600) + габариты техники в `src/lib/configurator/appliances.ts` | **DONE** |
| HBO-2 | Геометрия фасада: верхняя зона (вентзазор 30 + стекло 595) исключена из мебельного поля, створка смещена под технику; 2D-сцена рисует вентзазор, стекло духовки и варочную панель | **DONE** |
| HBO-3 | Расчёт: позиция `kitchen.ovenReinforcement` (1 800 ₽) в `PRICING`/импорте/снапшоте; опции модуля = вырез + ниша + усиление; техника не тарифицируется; `shelves`/`drawers` = 0 | **DONE** |
| HBO-4 | Валидация: фиксированная ширина 60, конструктивные проверки ниши/панели/глубины, перекрёстные лимиты `hob+oven`, запрет полок/ящиков | **DONE** |
| HBO-5 | Опоры: усиленная система (heavy), 4 ножки, без анкеров | **DONE** |
| HBO-6 | Админка/состав: группа модулей, `MODULE_COMPOSITION` + компоненты (вырез/ниша/усиление/вентзазор), `KITCHEN_MODULE_TYPES`, покрытие, seed | **DONE** |
| HBO-7 | UI панели: карточка добавления, блокировка ширины, фиксированное наполнение, блокировки совместимости | **DONE** |
| HBO-8 | QA-генераторы: фиксированное наполнение, перекрёстные лимиты, single-slot техника в stress | **DONE** |
| HBO-9 | Тесты и верификация: `hob-oven.test.ts` (13 кейсов), обновлены количественные ожидания (91/88/9/9), `tsc`, `eslint`, `vitest` 1442 PASS, `next build` PASS | **DONE** |
| HBO-10 | Документация: инвентарь модулей и BOM-каталог (9 типов, описание `hobOven`) | **DONE** |
| HBO-11 | Выпуск данных: `PRICING.version` → `demo-2026-02`, `LEGACY_IMPORT_EXCLUDED_IDS` для снятых материалов, миграция production SQLite (2 PriceItem + preset `hobOven` + публикация `price-demo-2026-02`, snapshot 97), пересборка образа и перезапуск, проверка live API | **DONE** |
| HBO-12 | «Варочная + духовка»: название, ручка фронта как у ящиков, выбор наполнения `hobOvenFill` (выдвижной ящик / глухой фасад), расчёт фурнитуры и состав в админке, тесты, пересборка и live-проверка | **DONE** |
| HBO-13 | Чипы модулей: «Плита» и «Плита + духовка» (`shortLabel` у `hob`/`hobOven`), тест названий, пересборка образа и проверка бандлов | **DONE** |

## Конфигуратор: расчёт стоимости и dev-хранилище (2026-11-23)

| ID | Task | Status |
|---|---|---|
| FIX-CALC-1 | Dev: `FORMAKUB_STORAGE=sqlite` в локальном `.env` — активный снимок правил/каталоги живут в SQLite, JSON-хранилище давало 422 `RULES_SNAPSHOT_MISSING` и вечное «Расчёт загружается…» | **DONE** — preview 200 (315 200 ₽ для `n67svtt9`), 200/200 конфигов `data/projects.json` → 200 |
| FIX-CALC-2 | `PriceSummary` показывает ошибку расчётного endpoint вместо бесконечного «загружается…» (ConfiguratorStudio, MiniConfigurator) | **DONE** — tsc PASS, vitest 19/19 |
| FIX-CALC-3 | Локальная SQLite отставала от контента 2026-11-20: добавлены 2 ставки + пресет `hobOven`, опубликована `price-demo-2026-02` (seq 3); цена для кухни с «Плита + духовка» считается (378 300 ₽) | **DONE** |
| FIX-CALC-4 | `recalculate` для старого проекта `n67svtt9` → 422 `ENGINE_CONTRACT_PINS_UNRESOLVED` (пины на снятые `countertop:ldsp_hpl`, нормализация → `compact_hpl`): нужна миграция пинов проекта | **OPEN** |

## Конфигуратор: полноэкранный режим (2026-11-23)

| ID | Task | Status |
|---|---|---|
| FOCUS-1 | Кнопка «На весь экран» для 2D-схемы и настроек; layout `100dvh`, сцена растягивается, настройки со скроллом, мобильная раскладка | **DONE** |
| FOCUS-2 | Тонкая нижняя панель: цена/диапазон/дельта/ошибка + CTA «Оформить заявку» + «Вернуться» | **DONE** |
| FOCUS-3 | Выход по кнопке, `Escape`, системному «Назад»; восстановление скролла и фокуса; блокировка body-scroll | **DONE** — CDP-проверки 1440×900 / 390×844 / 800×600, кухня и шкаф |
| FOCUS-4 | Слайдеры «Состава» в фокусе на ≥1700px: двухколоночные блоки настроек → один столбец, вкладки 2×2 | **DONE** — 319px треки, проверено 1920×1080/1440×900/390×844 |

| FOCUS-5 | «Состав» в фокусе: панель 26–36rem, container-query 2 колонки, «Высота рядов» без сворачивания — 4 ползунка в столбец | **DONE** — 1920×1080 без скролла, треки 193px; 1440×900 скролл 143px |

| BOTTLE-1 | Бутылочница: карго-отрисовка (рама + 2 корзины, бутылки/разделитель для 30 см) вместо линий-полок | **DONE** — 20/30 см проверено визуально (CDP) |
| BOTTLE-2 | Бутылочница: запрет полок/ящиков — нет контрола «Полок», нормализация обнуляет поля, Engine/pricing не считают полки | **DONE** — preview с shelves=5 равен shelves=0 (338 600 ₽) |

## Пенал с техникой (2026-11-23)

| ID | Task | Status |
|---|---|---|
| PANNAL-1 | Единый `tall`: поля техники (духовка/СВЧ 380/450, порядок), миграция `oven` → `tall`, удаление «Техника» из добавления | **DONE** |
| PANNAL-2 | Раскладка по высоте: низ по линии столешницы, слоты техники, верхний шкаф ≥30 см; ширина 60 при приборе, авто-высота | **DONE** — 220→223 см, верх 31 см |
| PANNAL-3 | UI: тумблеры техники, размер СВЧ, «Поменять» порядок, фикс ширины, полки только в верхнем шкафу | **DONE** — проверено CDP |
| PANNAL-4 | 2D: фронты духовки/СВЧ в слотах, в наполнении — ниши + усиление, полки только сверху | **DONE** |
| PANNAL-5 | Цена/валидация: ниша+усиление на прибор, контроль ширины/высоты; тесты `pannal.test.ts` | **DONE** — 6 тестов, полный прогон 1453 PASS |

| PANNAL-6 | Удалены пояснения в блоке техники; СВЧ только 450 мм (380 читается как 450), авто-высота 230 | **DONE** — CDP + полный vitest 1453 PASS |

| GRID-1 | Кнопка «Сетка модулей» + зелёные линии границ нижнего/верхнего рядов | **DONE** — CDP: 25 линий, aria-pressed |
| GRID-2 | Столешница одной плитой на участок тумб, без наложения на пенал; швы только в сетке | **DONE** — rect 59.2×180.8 при пеналах, тест geometry-ranges PASS |
| GRID-3 | Убрать drop-shadow верхнего ряда (тени на фартуке) | **DONE** |

| GRID-4 | Сетка: убрать горизонтали по столешнице, верхние линии — розовые, пенал не обводить | **DONE** — CDP: 0 горизонталей, 4 зелёные вертикали, 6 розовых |

| GRID-5 | Подсветка верхнего ряда: убрать разрывы glow на стыках модулей (непрерывная полоса) | **DONE** — CDP белая/графитовая плитка |

| PANNAL-7 | Духовка low/high (низ как «Плита + духовка», 1 ящик), правила СВЧ, без кнопки «Поменять» | **DONE** — low+mw разрешено, high блокирует |
| PANNAL-8 | Холодильник 179 см + верхний шкаф, отдельные фасады; взаимоисключение с приборами | **DONE** — CDP + API 371 300 ₽ |

| PANNAL-9 | Холодильник и верхний шкаф: ручка слева, тип как у кухни (профиль — вертикальная канавка) | **DONE** — CDP-снимок |

| PANNAL-10 | Зеркальные ручки пенала: крайний левый — справа, крайний правый — слева (холодильник, верхний шкаф, ящик, створка) | **DONE** — сцен-тесты x=116 / x=124 |

| HBO-14 | Убрана карточка «Плита» из добавления (legacy hob сохранён); «Плита + духовка»: отключение духовки, ящики от 2 или полки, блокировка с пеналом | **DONE** — 1461 тест PASS |

| SHELF-1 | Уровни хранения (чипы снизу вверх), расчёт просветов с равномерным остатком, запрет при нехватке + подсказка замены | **DONE** — 1468 тестов |
| SHELF-2 | UI уровней для модулей и секций мойки, отрисовка полок по фактическим позициям | **DONE** — CDP + сцена |

| FIX-KEYS-1 | Уникальные ключи пинов RangeField (дедупликация pins) | **DONE** — консоль чистая |

| SHELF-3 | Нумерация уровней снизу вверх (1 — нижний), корректные ↑/↓ | **DONE** — CDP 3/2/1 |

| PANNAL-11 | Переименование положений духовки: «Верхняя часть», без лишних пояснений | **DONE** |

| PANNAL-12 | Ящик под духовкой: ручка по центру; у глухого фасада ручки нет | **DONE** — 1469 тестов |

| PANNAL-13 | Ручка верхнего шкафа пенала — как у верхних модулей (низ, горизонтально) | **DONE** |

| PANNAL-14 | Убрать дублирующую generic-ручку пенала при технике/холодильнике | **DONE** |

| PANNAL-15 | Нижняя секция пенала без духовки: полки (слайдер + уровни) или ящики | **DONE** — 1469 тестов |

| PANNAL-16 | Разрешить нижние ящики пенала без ложной ошибки «Блок ящиков» | **DONE** — тест добавлен |

| DRAWER-1 | Внутреннее наполнение: пунктирные короба и направляющие ящиков | **DONE** — тесты 2 |

| DRAWER-2 | Видимые вертикальные стороны коробов и направляющие ящиков в наполнении | **DONE** — тест обновлён |

| DRAWER-3 | Зазоры ящиков в наполнении: 13 мм по бокам, 8 мм сверху/снизу и между | **DONE** — тест |

| DRAWER-4 | Зазоры 10/10/20 мм и красные направляющие ящиков | **DONE** — тест |

| DRAWER-5 | Не рисовать направляющие, оставить 13-мм зазор под них | **DONE** |

| DRAWER-6 | Боковой зазор ящиков 20 мм с каждой стороны | **DONE** — тест |

| DRAWER-7 | Зазоры ящиков: бок 13 мм, верх/низ 20 мм, между 20 мм | **DONE** — тест |

| DRAWER-8 | Обозначить ящик под духовкой в наполнении пенала | **DONE** — тест |

| DRAWER-9 | Мойка: в наполнении рисовать короба ящиков, не фасады; расчёт проверен | **DONE** — тест |

| DRAWER-10 | Ящик под духовкой в «Плита + духовка» отображается в наполнении | **DONE** — тест |

| UPPER-1 | Верхний шкаф: сушилка/хранение посуды + серая отрисовка | **DONE** — тест |

| PANNAL-17 | Очистка устаревших drawers пенала при нормализации (ложная ошибка после reload) | **DONE** — тест |

| UPPER-2 | Сушилка как обозначенный блок по уровням; «Посуда» удалена | **DONE** — тест |

| UPPER-3 | Сушилка: убрать решётку, блоки «Тарелки 350» и «Кружки 250» | **DONE** |

| UPPER-4 | Сушилка: остаток высоты занимают полки | **DONE** |

| UPPER-5 | Сушилка 600 мм, остаток под настраиваемые полки | **DONE** — тест |

| UPPER-6 | Полки над сушилкой в стиле обычных полок | **DONE** — тест |

| UPPER-7 | Первая полка над сушилкой сразу над пунктиром | **DONE** |

| HOOD-1 | Встроенная вытяжка в верхнем шкафу: ширина 60, корпус −50 мм, зона «Вытяжка», LED-разрыв, запрет наполнения | **DONE** — 1479 тестов |

| HOOD-2 | Зона «Вытяжка» в наполнении на весь объём шкафа | **DONE** |

| HOOD-3 | Подпись «Вытяжка» на видимой нижней панели | **DONE** — тест |

| HOOD-4 | Подпись «Вытяжка» только в наполнении | **DONE** |

| UPPER-8 | Верхний шкаф: убрать подсказку в заголовке панели | **DONE** |

| PUSH-1 | Push-to-open на модуль: флаг модуля, скрытие ручек, цена за створки/ящики; убрать «Без ручек» и глобальный тумблер | **DONE** — 1482 теста |

| PUSH-2 | Убрать пояснение у тумблера Push-to-open | **DONE** |

| PUSH-3 | Отдельный push-to-open для ящика под духовкой (пенал/hobOven) | **DONE** — тесты |

## Конфигуратор: Г-образный угловой модуль кухни (2026-11-25)

Честный L-вариант (выбран владельцем вместо визуального MVP): единый угловой корпус между двумя перпендикулярными стенами, вид сверху. Один тип угловой конструкции, новых вариантов открывания/фурнитуры нет.

| ID | Task | Status |
|---|---|---|
| CORNER-1 | Модель: типы `corner`/`wallCorner`, `row?: "main"/"side"`, `cornerSide?`, `orientation?: 0/90/180/270` в `types.ts`/`schema.ts`; пресеты в `KITCHEN_MODULES` (zone floor/upper, `basePrice: 0`), лимиты `KITCHEN_LIMITS` (max 1 угол на зону, `cornerSide` 60–200), нагрузки опор в `MODULE_LOAD_*` | **DONE** |
| CORNER-2 | Нормализация (`defaults.ts`): `cornerSide` по умолчанию = `width` (квадратный угол) и зажим 60–200; `row` очищается без угла (нет висячих ног); `orientation` нормализуется | **DONE** |
| CORNER-3 | Геометрия плана `cornerPlan.ts`: union двух прямоугольников одним замкнутым 6-вершинным SVG-путём (нет двойного контура/зазора), внутренняя линия стыка, единый фасад на основной ноге, раскладка ног вплотную, поворот 0/90/180/270 одним transform | **DONE** |
| CORNER-4 | Раскладка/перемещение: `kitchenRowLayout`/`upperRowLayout` учитывают ногу (`mainLegUnits`, угол всегда первый), новая `kitchenSideRowLayout`; `kitchenMove` перемещает только внутри своей ноги, угол закреплён в стыке стен | **DONE** |
| CORNER-5 | Режим «План»: новый `KitchenPlan.tsx` (стены по двум перпендикулярам, модули по ногам, угловой модуль одним контуром, размеры ног, invalid/выделение/перемещение), переключатель «Вид сверху/План» в шапке `ConfiguratorStudio`, автоплан при наличии угла (пока пользователь не выбрал вид вручную) | **DONE** |
| CORNER-6 | `SelectionOutline`: поддержка произвольного контура (`points`) — заливка и CAD-скобки по реальной геометрии (вогнутая вершина без скобки) | **DONE** |
| CORNER-7 | Панель: добавление `corner`/`wallCorner` (не больше одного в зоне), переключатель «Сторона кухни» (основная/ответвление), ползунок «Габарит вдоль второй стены», подписи габаритов | **DONE** |
| CORNER-8 | Валидация: ≤1 угла на зону, диапазон `cornerSide`/`width`, `row="side"` только при угле своей зоны, предупреждение о пустом ответвлении | **DONE** |
| CORNER-9 | Админка/импорт: пресеты с `basePrice = 0` (углы без подтверждённой ставки) не создают PriceItem/ModulePreset — контракты CA-T-208 (91 ставка / 88 snapshot / 9 пресетов) сохранены, алгоритм ценообразования не менялся; QA-генератор исключает угловые типы (строит прямые ряды) | **DONE** → ревизия 2026-11-25 (CORNER-P1…P5): углы тарифицированы, контракт 93/90/11 |
| CORNER-10 | Тесты: `cornerPlan.test.ts` (17: контур/площадь/стык, раскладка без зазоров и наложений, регресс прямой кухни, 4 ориентации, нормализация, перемещение), `KitchenPlan.render.test.ts` (5: стены, 6-вершинный контур, viewBox по ориентациям, регресс, invalid), `KitchenScene.render.test.ts` (1: фасад с углом) | **DONE** |
| CORNER-11 | Верификация: `tsc` PASS, `eslint .` PASS, `vitest` 142 файла / **1507 тестов PASS**, `next build` PASS | **DONE** |

### Ограничения (соблюдены)
- Расчёт стоимости, хранение проектов, API, архитектура конфигуратора, геометрия и поведение прямых модулей — не менялись; новых типов угловых конструкций (ровно один `corner`), открываний и фурнитуры нет; commit/push не выполнялись.
- Админ-правка ориентирована на данные: фильтр `basePrice > 0` (само значение, а не список типов) — чтобы ставка 0 ₽ не попала в реестр и preflight остался зелёным.

### Открытые вопросы владельцу
- **Тариф углового модуля:** решён 2026-11-25 — `corner` 8 200 ₽, `wallCorner` 6 800 ₽ (как base/wall), считается как остальные модули; см. блок CORNER-P1…P5 ниже.
- Габариты по умолчанию (90×90, глубина ног = глубина ряда) и сторона фасада (единая створка на основной ноге) — подтверждение владельца.

## Г-образный угол: тарификация как остальных модулей (2026-11-25, ревизия)

Решение владельца: угловой модуль рассчитывается так же, как остальные; вторая нога (`cornerSide`) отдельно не тарифицируется.

| ID | Task | Status | Факт |
|---|---|---|---|
| CORNER-P1 | Тарифы в контенте: `corner.basePrice = 8200`, `wallCorner.basePrice = 6800` (аналоги base/wall, правятся в админке) | **DONE** | `src/content/catalog.ts`; формула общая: `basePrice + площадь(ширина×высота) × ставка корпуса × max(0.5, глубина/60)` + фасад + фурнитура + опоры |
| CORNER-P2 | Столешница: угол входит в длину столешницы (как напольный модуль) | **DONE** | `pricing.ts:kitchenCountertopWidth` + inline-расчёт `engine.ts`; тест паритета поймал расхождение 8 550 ₽ (угол выпадал из столешницы) — исправлено |
| CORNER-P3 | Импорт/пресеты: ставки и ModulePreset для углов, контракт CA-T-208 91/88/9 → **93/90/11** | **DONE** | Фильтр `basePrice > 0` оставлен защитой; обновлены оракулы: import, bootstrap, bootstrap.apply, activation, module-preset-migration, admin-pages integration, catalog-model |
| CORNER-P4 | Состав: `corner`/`wallCorner` в `KITCHEN_MODULE_TYPES`, `KITCHEN_TYPE_META`, `KITCHEN_MODULE_GROUPS` | **DONE** | `composition-schema.ts`, `catalog-model.ts`; preflight `COMPOSITION_MODULE_COVERAGE` и `/admin/modules` покрывают углы |
| CORNER-P5 | UI: цена в карточке добавления угла; подсказка «вторая нога отдельно не тарифицируется» | **DONE** | `KitchenPanel.tsx` |
| CORNER-P6 | Тесты: `corner-pricing.test.ts` (5) — ставки в снимке (8200/6800), расчёт без «нет пресета», паритет corner=base и wallCorner=wall, `cornerSide` не влияет | **DONE** | vitest 143 файла / **1512 тестов PASS** |
| CORNER-P7 | Верификация: `tsc`, `eslint`, `next build` | **DONE** | PASS |
| CORNER-P8 | Production: новая опубликованная PricingVersion (93/90, 11 пресетов) | **DONE (локальное хранилище)** | `PRICING.version` → `demo-2026-03`; импорт + публикация: `price-demo-2026-03` seq 4, snapshot **99** (90 spec + 9 legacy), пресеты **11** (corner/wallCorner добавлены миграцией, т.к. создаются только bootstrap); предыдущая версия → superseded; backup до операции — `data/backups/formakub-before-corner-publish-*.db`. Live API `:3000` preview угловой конфигурации → 200, total 90 000 ₽, ставка угла 8 200 ₽ в снимке. Удалённый production-сервер не затрагивался |

## Конфигуратор: аксонометрическая схема угловой кухни (2026-11-25)

Единая мебельная схема: обе стороны угловой кухни одновременно, настраиваемый ракурс. Прямая кухня остаётся в существующей фронтальной проекции.

| ID | Task | Status | Факт |
|---|---|---|---|
| AXO-1 | Единая модель координат: X — основная стена, Y — ответвление, Z — высота; угол — origin; одна линейная проекция для всех элементов | **DONE** | `src/lib/configurator/axonometric.ts`: `projectionFor`, `projectWith`; масштаб сторон одинаковый, ракурс 10–60° |
| AXO-2 | Построение сцены из существующих раскладок (`kitchenRowLayout`/`upperRowLayout`/`kitchenSideRowLayout`), фасадов (`kitchenFacadeField`, `sinkLayout`), опор (`computeSupports`) | **DONE** | корпуса/фасады/панели/ручки/техника/цоколь/опоры/LED; бизнес-геометрия не дублируется |
| AXO-3 | Угловой модуль — один L-корпус: общие части ног не рисуются дважды | **DONE** | union-грани из `cornerPlan`-геометрии; тест площади и отсутствия наложений |
| AXO-4 | Столешница — единая L-плита без наложения на угол и без заезда на пеналы | **DONE** | `countertopRects` непересекающиеся; тесты площади/пересечения с tall |
| AXO-5 | Порядок отрисовки painter's algorithm | **DONE** | сортировка по глубине `dot(center, n)`, tie-break по роли; тест монотонности |
| AXO-6 | Выбор/выделение/перемещение: hit-полигоны по фактической проекции, L-контур для угла, `SelectionOutline` с `points` | **DONE** | SVG hit-testing, `moveAxis`, существующие `onSelect`/`canMoveKitchenModule` |
| AXO-7 | Адаптивность: единый bbox, один масштаб, резерв под размеры | **DONE** | `viewBox` по полному габариту, `xMidYMid meet`; тесты «все точки внутри bbox» |
| AXO-8 | Размеры обеих сторон и высоты выносятся за габарит, не пересекают модули | **DONE** | `outsideDimension`; тест «все точки геометрии по одну сторону линии» |
| AXO-9 | UI: режимы «Фасад/План/Угол», автовыбор аксонометрии для угловой, слайдер ракурса (локальное состояние, не в конфиг) | **DONE** | `ConfiguratorStudio.tsx`; `AX_DEFAULT_ANGLE=35`, диапазон 10–60 |
| AXO-10 | Все 4 ориентации угла (0/90/180/270) | **DONE** | поворот модели до проекции; тесты ориентаций |
| AXO-11 | Тесты: `axonometric.test.ts` (16), `KitchenAxonometric.render.test.ts` (6) | **DONE** | геометрия, проекция, hit, порядок, размеры, ориентации, ракурсы |
| AXO-12 | Верификация: tsc, eslint, полный vitest, build, браузерная проверка | **DONE** | 145 файлов / **1532 теста PASS**; `tsc`/`eslint`/`next build` PASS; скриншоты угловой и прямой кухни |

### Известные ограничения
- «Показать наполнение» в аксонометрии не рисует внутренние короба/полки (они остаются в фасаде/плане); фасады, техника и столешница отображаются.
- Плитка фартука в аксонометрии показывается цветом, без рисунка укладки.
- Чаши мойки/варочной панели не вырезаются на столешнице (отображаются фасады и техника); это не влияет на расчёт и выбор.
- Схема масштабируется целиком; при квадратном bbox в широкой сцене остаются поля (единый масштаб, без растяжения).

## Конфигуратор: связь глубин верхнего/нижнего рядов с угловыми модулями (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| DEPTH-1 | Аудит связи глубин: нормализация, панель, план, аксонометрия | **DONE** | найдены 2 связанности (см. ниже) |
| DEPTH-2 | Глубину ряда задаёт обычный модуль, а не угловой | **DONE** | `defaults.ts:normalizeKitchenDepth` + `KitchenPanel.depthRange/addModule`: угол следует за рядом независимо от порядка в массиве |
| DEPTH-3 | Верхний угловой модуль следует глубине верхнего ряда, а не нижнего | **DONE** | `axonometric.ts`: отдельные `mainUpperDepth`/`sideUpperDepth` для `wallCorner` (было: глубина нижнего ряда) |
| DEPTH-4 | Тесты связи глубин | **DONE** | `depth-coupling.test.ts` (6): независимость верх/низ, порядок в массиве, аксонометрия, план |
| DEPTH-5 | Верификация | **DONE** | tsc / eslint / **146 файлов / 1540 тестов PASS** / build PASS; визуальная проверка демо-проекта |

**Правило:** глубина унифицируется внутри ряда; ряды независимы. Нижний угол = глубина нижнего ряда, верхний угол = глубина верхнего ряда. Изменение глубины нижнего ряда не меняет верхний угол и наоборот.

## Конфигуратор: вид «на уровне глаз» (перспектива от первого лица) (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| EYE-1 | Перспективная камера: высота глаз 165 см (140–190), азимут 10–80°, FOV 55° | **DONE** | `axonometric.ts`: `AxonometricView`, `perspectiveCamera`, `normalizeView`; перспективное деление по вершинам |
| EYE-2 | Единый источник геометрии: та же модель X/Y/Z; hit-области, выделение и размеры выводятся из той же проекции | **DONE** | переиспользованы `context.project`/`depthOf`; painter sort по глубине камеры |
| EYE-3 | UI: режим «Угол» по умолчанию открывается на уровне глаз; переключатель «Глаза/Сверху», слайдеры «Ракурс» и «Высота» | **DONE** | `ConfiguratorStudio.tsx`; состояние локальное, не пишется в конфиг |
| EYE-4 | Симметричный кадр: кухня по центру независимо от выноса размеров | **DONE** | `viewBox` симметрично расширяется вокруг `geometryBBox` |
| EYE-5 | Тесты перспективы: камера 165 см, обе стороны, hit при азимутах 20/40/60 и высотах 150/165/180, порядок, размеры, normalizeView, высота камеры | **DONE** | `axonometric.test.ts` +6; `KitchenAxonometric.render.test.ts` +4 (перспектива, параметры, выделение, центрирование) |
| EYE-6 | Верификация | **DONE** | tsc / eslint / **146 файлов / 1550 тестов PASS** / build PASS; визуальная проверка демо-проекта |

**Ограничения:** перспектива физически уменьшает дальнюю сторону (это ожидаемо); размерные линии — экранные, вынесены за габарит. Параллельная аксонометрия («Сверху») сохранена переключателем. Прямая кухня — без изменений (фронтальная схема).

## Конфигуратор: «правый/левый угол» и вид на уровне глаз без настройки высоты (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| HAND-1 | Сторона ответвления как свойство кухни: `handedness?: "right" \\| "left"` у угловых модулей (additive, по умолчанию `right`) | **DONE** | `types.ts`/`schema.ts`/`defaults.ts`; старые проекты читаются как `right` |
| HAND-2 | Одно значение на нижний и верхний угол; приоритет нижнего; поле снимается с обычных модулей | **DONE** | `normalizeKitchen` + `makeKitchenModule` |
| HAND-3 | План: ответвление зеркалится в −Y, L-контур/стены/размеры перестраиваются | **DONE** | `cornerPlan.buildKitchenPlan` + `mirrorPlanY` |
| HAND-4 | Аксонометрия и перспектива: зеркалирование до поворота ориентации, камера ставится снаружи раскрытия | **DONE** | `axonometric.ts`: `kitchenHandedness`, `mirrorY` в параллельной и перспективной проекции |
| HAND-5 | UI: сегмент «Правый угол / Левый угол» в панели углового модуля | **DONE** | `KitchenPanel.tsx`; вид «Угол» подхватывает автоматически |
| HAND-6 | Убрана настройка высоты камеры — достаточно ракурса | **DONE** | `ConfiguratorStudio.tsx`: остался только «Ракурс»; высота глаз фиксирована 165 см |
| HAND-7 | Тесты | **DONE** | `handedness.test.ts` (11): нормализация/схема, план, аксонометрия, перспектива |
| HAND-8 | Верификация | **DONE** | tsc / eslint / **147 файлов / 1561 тест PASS** / build PASS; скриншоты правого и левого угла |

**Семантика:** «правый угол» — если встать в угол и смотреть вдоль основной стены, ответвление уходит вправо (текущее); «левый» — влево. Расчёт, API и хранение проектов не менялись (поле additive-optional).

### Уточнение 2026-11-25: вид «Сверху» удалён из интерфейса

| ID | Task | Status | Факт |
|---|---|---|---|
| HAND-9 | Убрать переключатель «Глаза/Сверху»: вид «Угол» — только камера на уровне глаз | **DONE** | `ConfiguratorStudio.tsx`: удалён сегмент и ветка «Сверху»; `KitchenAxonometric` принудительно строит перспективу, проп `angleDeg` удалён |
| HAND-10 | Оставить только «Ракурс» (азимут 10–80°); «Фасад» и «План» без изменений | **DONE** | высота камеры фиксирована 165 см; план/фасад не тронуты |
| HAND-11 | Верификация | **DONE** | tsc / eslint / **147 файлов / 1561 тест PASS** / build PASS; скриншот: в шапке только «Фасад/План/Угол» и «Ракурс» |

## Конфигуратор: фасад «по стене» для угловой кухни + удаление параллельной проекции (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| FACADE-1 | Угол на фасаде показывается только своей половиной: A − ts (основная стена), B − tm (ответвление) | **DONE** | `wallFacade.ts`: `cornerVisibleWidthsFor`, `buildWallFacadeConfig`; в основной стене 90/55.8 → 34.2 см, в ответвлении — 34.2 см |
| FACADE-2 | Переключение стены в режиме «Фасад»: показываются только модули выбранной ноги, от угла | **DONE** | `KitchenScene` строит фасад из урезанной конфигурации; порядок сохраняется, прямая кухня не меняется |
| FACADE-3 | Стрелка со стороны угла: «Стена A/B», переключение без потери выбора (если выбран модуль скрытой стены — выбирается угол) | **DONE** | `ConfiguratorStudio.tsx`, кнопка слева по центру, aria-label |
| FACADE-4 | Угол не перемещается: кнопки перемещения для него скрыты | **DONE** | `KitchenScene`: guard `isCornerType` |
| FACADE-5 | Тесты: видимые ширины (нижний/верхний угол, глубина рядов), фильтрация модулей, неизменность исходной конфигурации, SSR обоих фасадов, прямая кухня | **DONE** | `wallFacade.test.ts` (9) + `KitchenScene.render.test.ts` (+3) |
| REMOVE-PAR | Полностью удалить параллельную проекцию из кода | **DONE** | удалены `projectionFor`, `AxProjection`, `projectWith/depthOf`, `normalizeAxAngle`, `AX_*_ANGLE`, `AX_DEFAULT_TOP_VIEW`, ветки «Сверху»; библиотека и компонент — только перспектива |
| VERIFY | Верификация | **DONE** | tsc/eslint PASS, **148 файлов / 1568 тестов PASS**, build PASS; CDP-скриншоты: «Фасад» стена A (34+60+60+60, 214 см), стрелка → стена B (34+50, 105 см) |

**Правило:** на фасаде одной стены угол виден только половиной, принадлежащей этой стене; вторая половина — на фасаде другой стены. Расчёт, API, хранение не менялись.

### Отмена «правого/левого угла» (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| HAND-ROLLBACK-1 | Убрать UI «Правый/Левый угол» | **DONE** | `KitchenPanel`: сегмент и обработчик удалены |
| HAND-ROLLBACK-2 | Убрать геометрическое зеркалирование | **DONE** | `cornerPlan` (mirrorPlanY, kitchenHandedness) и `axonometric` (mirrorY, поле scene.handedness) удалены |
| HAND-ROLLBACK-3 | Совместимость старых проектов | **DONE** | поле `handedness` остаётся optional в схеме, но игнорируется и снимается при нормализации; план строится канонически (основная нога в комнате) |
| HAND-ROLLBACK-4 | Тесты | **DONE** | удалены 11 тестов handedness; добавлен compat-тест (поле снимается, план не зеркалится): **147 файлов / 1560 тестов PASS** |
| HAND-ROLLBACK-5 | Верификация | **DONE** | tsc/eslint/build PASS; UI без «Стороны угла», сервер перезапущен |

**Причина:** в комнате с фиксированными стенами (`x=0`, `y=0`) зеркальная L-геометрия физически невозможна — при `left` основная нога оказывалась за стеной (`y<0`). Стороны теперь смотрятся переключателем «Стена A/B»; ориентации 0/90/180/270 сохранены.

### Зеркальный вид «угол слева/справа» (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| MIRROR-1 | Кнопка «Отразить» в шапке (для угловой кухни): угол слева/справа | **DONE** | `ConfiguratorStudio`: локальное состояние, aria-pressed, стрелка стены переезжает на сторону угла |
| MIRROR-2 | План: зеркалит точки X, стены/размеры/выделение; текст остаётся читаемым | **DONE** | `kitchenPlanGeometry(config, mirror)`, `mirrorPlanX`; нормализация угла подписи (без «вверх ногами») |
| MIRROR-3 | Угол: зеркалит экранный X камеры; hit/выделение/размеры согласованы | **DONE** | `buildAxonometricScene(..., mirrorX)`; `KitchenAxonometric.mirror` |
| MIRROR-4 | Фасад: ряд отражается, угол уходит на правый край, порядок модулей обратный; столешница/цоколь/опоры/кнопки перемещения учитывают зеркало | **DONE** | `mirrorFacadePlacements` + `KitchenScene.mirror`; ширина плиты и цоколя пересчитаны от фактического диапазона |
| MIRROR-5 | Тесты: план/угол/фасад-хелпер + SSR зеркального фасада | **DONE** | `mirror-view.test.ts` (3), `KitchenScene.render.test.ts` (+1); всего **148 файлов / 1564 теста PASS** |
| MIRROR-6 | Верификация | **DONE** | tsc/eslint/build PASS; CDP: «Отразить» → фасад (угол справа, 60+60+60+34), план (подписи читаемы), угол (зеркало); стрелка стены — со стороны угла |

**Ограничение:** зеркалится отображение (позиции/порядок/камера); внутренние детали модулей (ручки, секции мойки, техника) остаются в обычной ориентации, чтобы не терять читаемость. Геометрия проекта не меняется.

## Конфигуратор/сайт: чипы, drag-and-drop, тёмная тема, план (2026-11-25)

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-1 | Чипы модулей идут в порядке 2D-схемы (основная нога от угла, затем ответвление), а не в порядке массива | **DONE** | `display.kitchenChipOrder` + `KitchenPanel`; в зеркальном виде порядок обратный |
| CHIPS-2 | Drag-and-drop чипов: перетаскивание и перестановка, перерисовка схемы | **DONE** | `kitchenMove.reorderKitchenModule`/`canReorderKitchenModules`; HTML5 DnD, подсветка цели, только в пределах ряда/ноги |
| CHIPS-3 | Тесты порядка и перестановки | **DONE** | `chips.test.ts` (4) |
| THEME-1 | Тёмная тема сайта: переключатель, localStorage, системная тема, без вспышки | **DONE** | `ThemeToggle`, inline-инициализация в `layout.tsx`, `html.dark` токены и оверрайды в `globals.css`; тёмная сцена и читаемые подписи |
| PLAN-1 | План: зеркальный вид (угол справа/слева) корректен; подписи размеров не пересекаются линией | **DONE** | `kitchenPlanGeometry(config, mirror)`, нормализация угла текста, сдвиг подписи по нормали; проверено скриншотами обоих направлений |
| VERIFY | Верификация | **DONE** | tsc/eslint PASS, **149 файлов / 1568 тестов PASS**, build PASS; CDP: тёмная тема, план слева/справа, чипы в зеркале |

### Уточнения 2026-11-25: слот при перетаскивании, плоская тёмная тема, разметка высот

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-4 | При наведении на место между чипами появляется слот (пространство) под перетаскиваемый чип; вставка до/после по позиции курсора | **DONE** | `KitchenPanel`: `.chip-drop-slot` шириной с dragged-чип, `place: before/after` в `reorderKitchenModule`; проверено CDP (слот появляется, порядок меняется, схема перерисовывается) |
| THEME-2 | Плоский стандартный тёмный фон без градиентов | **DONE** | `html.dark body { background:#121212 }`, панели `#1a1a1a`, сцена `#1c1c1c` |
| DIMS-1 | Разметка высот — напротив чипа угла: угол слева → размеры справа; угол справа → размеры слева | **DONE** | `KitchenScene.dimX`; тексты поворачиваются на ±90°, не пересекаются с чипом «Стена A/B» |
| VERIFY | Верификация | **DONE** | tsc/eslint PASS, **149 файлов / 1569 тестов PASS**, build PASS; CDP: слот при drag, смена порядка (Ящики↔Пенал) и перерисовка фасада, плоская тёмная тема, разметка справа/слева |

### Уточнения 2026-11-26: drag-слот, контраст разметки, согласование видов

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-5 | Стабильный слот при перетаскивании: один индикатор в зоне, цель — только модули той же ноги, корректная вставка до/после | **DONE** | `chipInsertIndex` по «замороженным» rect, per-zone `dropIndex`, `dragTargetRef`; проверено CDP: «Пенал» → перед «Ящики», порядок и схема обновились |
| THEME-3 | Плоская тёмная тема без градиента | **DONE** | `#121212` фон, `#1a1a1a` панели, `#1c1c1c` сцена |
| DIMS-2 | Разметка высот читаема на тёмной сцене, текст/линии контрастные | **DONE** | CSS-оверрайды для `#6f6356/#5d5348/#8d7f71/#a99b8b` |
| VIEW-1 | Согласование «План» и «Угол» по стороне угла | **DONE** | перспектива по умолчанию зеркалится по X, чтобы основная нога была справа, как в плане/фасаде A; «Отразить» переключает обе стороны |
| VERIFY | Верификация | **DONE** | tsc/eslint PASS, **149 файлов / 1569 тестов PASS**, build PASS; CDP: drag-слот, порядок, фасад с разметкой справа/слева, план/угол |

### Уточнение 2026-11-26: drag на pointer-events (drop срабатывает)

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-6 | Перетаскивание чипов на pointer-events: слот при наведении, вставка при отпускании, мышь и тач | **DONE** | `KitchenPanel`: pointerdown/move/up с захватом указателя, порог 6 px, frozen rect, слот на зону, `touch-action:none`; клик без движения по-прежнему выбирает модуль |
| VERIFY | Проверка реальными событиями (CDP Input) | **DONE** | «Пенал» → перед «Ящики»: слот 1, после отпускания порядок `Угол, База, Пенал, Ящики, База`, схема перерисована |

### Уточнение 2026-11-26: точная вставка при перетаскивании через несколько чипов

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-7 | Цель вставки — ближайший чип по расстоянию до центра (учитывает перенос строк), а не «первый чип ряда» | **DONE** | `resolveDropTarget`: nearest по (x,y), сторона до/после по центру |
| CHIPS-8 | При отпускании цель пересчитывается по точке release, а не по последнему pointermove | **DONE** | `onPointerUp` вызывает `resolveDropTarget` с `event.clientX/Y` |
| VERIFY | Проверка через реальные события (CDP) | **DONE** | «База60» через две ячейки → после «Пенал»: `Угол, Ящики, Пенал, База60, База50`; слот 1; схема обновилась |

**Причина:** старый индекс вставки возвращался на первом чипе ряда, а при быстром drag использовалась последняя позиция move, а не release. Теперь — ближайший чип и пересчёт при отпускании.

### Уточнение 2026-11-26: перетаскивание «в предыдущую» — причина и фикс

| ID | Task | Status | Факт |
|---|---|---|---|
| CHIPS-9 | Цель вставки — любой чип зоны (включая ответвление); при переносе на другую стену модуль меняет `row` | **DONE** | `canReorderKitchenModules` разрешает смену стены, `reorderKitchenModule` выставляет `row`; угол не перетаскивается |
| CHIPS-10 | Drop строго в показанный разрыв (WYSIWYG) | **DONE** | на pointerup используется `dragTargetRef` (последний показанный слот), fallback — пересчёт |
| VERIFY | Реальные события (CDP) | **DONE** | В→D вправо 2: `Угол, Ящики, База60, Пенал`; D→B влево 2: `Угол, Пенал, База60, Ящики`; перенос «База60» за «База50» — модуль ушёл в ответвление (последний чип) |

**Причина:** цели ограничивались только своей ногой, и при броске через чипы ответвления ближайшим «разрешённым» оказывался предыдущий модуль. Теперь разрыв и итог совпадают.

### Тёмная тема: плоский фон (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| THEME-4 | Убрать градиентный фон в тёмной теме | **DONE** | декоративные радиальные свечения (Hero/Footer/карточки) скрыты в `html.dark`, шумовая текстура отключена, `html`/`body` — ровный `#121212`; проверено скриншотами главной и конфигуратора |

### Ползунки калькулятора: видимые линии трека (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| RANGE-1 | Трек ползунков виден в светлой и тёмной теме | **DONE** | `.range` — 3px, тёмный трек `rgba(22,19,16,0.22)`; `html.dark .range` — `rgba(255,255,255,0.24)`; добавлен `::-moz-range-track` |
| RANGE-2 | Проверены все ползунки калькулятора (RangeField, «Ракурс», мини-конфигуратор) | **DONE** | общий класс `.range`; риски/pins поверх трека; скриншоты тёмной и светлой темы — линии на месте |

### Вид «Угол»: высоты и разметка (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| DIMS-3 | Высота высокого модуля не пересекает линии измерений | **DONE** | высотные линии вынесены за `geometryBBox` вправо (`geometryBBox.x1 + 22 + i*16`), подписи разнесены по высоте (0.5 / 0.3 / 0.72) |
| DIMS-4 | В «Угле» показаны высоты нижнего ряда, пенала и верхнего ряда, как в «Фасаде» | **DONE** | значения: низ до столешницы (98), пенал (220, если есть), верх от пола (226); сохранены длины сторон |
| VERIFY | Проверка | **DONE** | тесты `axonometric.test.ts` (18), скриншот «Угол»: 226/220/98 справа, пенал линии не пересекает; tsc/eslint/build PASS, 149 файлов / 1571 тест PASS |

## Вид «Угол»: паритет с «Фасадом» (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| PARITY-1 | Палитра и градиенты как в фасаде | **DONE** | градиенты фасада/корпуса/столешницы (те же stop'ы), ручки `#9a7a4f`, техника — тёмный стеклянный градиент, мойка — металлический градиент |
| PARITY-2 | Столешница: мойка, варочная, смеситель, без внутренних швов | **DONE** | вырез мойки + внутренняя чаша + смеситель, чёрная панель варочной (hob/hobOven), угловой квадрат без кромок; вырезы рисуются поверх (не скрываются большой плоскостью) |
| PARITY-3 | Цоколь — непрерывная полоса на ногу (как в фасаде) | **DONE** | ровно 2 полосы (основная/ответвление), угол продолжает полосу, без швов между модулями |
| PARITY-4 | Ручки по правилам | **DONE** | нижние створки — сверху справа, верхние — снизу справа, ящики — по центру сверху, пенал — вертикально слева, бутылочница — по центру |
| PARITY-5 | Техника пенала, холодильник, вытяжка, бутылочница | **DONE (схематично)** | ниши приборов (pannalLayout), линия холодильника, тёмная зона вытяжки, рама/корзины бутылочницы |
| PARITY-6 | «Сетка модулей» в «Угле» | **DONE** | кнопка передаётся в угол, модули обводятся зелёным пунктиром |
| PARITY-7 | Тесты компонентов | **DONE** | `axonometric.test.ts` (19): sink/sinkInner/hob/tech/2 полосы цоколя, столешница |
| LIMIT-1 | Рисунок плитки фартука | **OPEN** | в «Угле» пока только цвет плитки, без раскладки/швов |
| LIMIT-2 | «Показать наполнение» в «Угле» | **HIDDEN** | кнопка скрыта в этом виде; наполнение доступно в «Фасаде»/«Плане» |
| LIMIT-3 | Детализация мойки/техники | **PARTIAL** | чаша/смеситель схематичны; ниши приборов и холодильник — упрощённые зоны |

## Камера вида «Угол»: сохранение и dev-режим (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| CAMERA-1 | Сохранение текущей камеры между сессиями | **DONE** | `cameraStore.ts`: `localStorage["formakub-camera"]` хранит `view` (азимут, наклон, дистанция, крен, пан, FOV) и `mirror`; загрузка при старте, запись при каждом изменении |
| DEV-CAM-1 | Свободная камера для разработчика | **DONE** | включается `?devcamera=1` (или `NEXT_PUBLIC_FORMAKUB_DEV_CAMERA=1`); панель «Камера (dev)»: азимут, наклон, дистанция, крен, FOV, «Сброс» |
| DEV-CAM-2 | Управление мышью | **DONE** | ПКМ — орбита, СКМ или Shift+ПКМ — пан, колесо — зум; текст не зеркалится, hit/выделение/размеры следуют за камерой |
| DEV-CAM-3 | Модель камеры | **DONE** | `AxonometricView`: `elevationDeg`, `distanceScale`, `rollDeg`, `panX/panY` с clamp; проекция с наклоном/дистанцией/креном/паном |
| VERIFY | Проверка | **DONE** | CDP: панель, слайдеры, колесо, ПКМ-орбита; значения сохраняются в localStorage и переживают reload; tsc/eslint/build PASS, 149 файлов / 1575 тестов PASS |

**Обычные пользователи dev-камеру не видят** — она включается только параметром/environment. Текущие настройки (азимут 40°, высота 165 см, FOV 55°) остались по умолчанию.

### Камера разработчика: видимая кнопка (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| DEV-CAM-4 | Кнопка «Камера» в шапке сцены (вид «Угол») — открывает dev-панель без URL | **DONE** | `ConfiguratorStudio`: иконка Camera, aria-pressed, переключатель панели; `?devcamera=1`/env по-прежнему авто-открывают |
| VERIFY | Проверка | **DONE** | CDP: кнопка найдена и кликается, панель открывается (5 ползунков), камера сохраняется; tsc/eslint/build PASS, 149 файлов / 1575 тестов PASS |

### Dev-камера: свободное перемещение по всем осям (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| DEV-CAM-5 | Свободное перемещение цели по X/Y/Z (см) + сохранение | **DONE** | `targetX/Y/Z` в `AxonometricView`, clamp ±2000; слайдеры «Сдвиг X/Y/Z»; цель смещается до поворота ориентации |
| DEV-CAM-6 | Клавиатура: WASD по X/Y (относительно камеры), Q/E — вниз/вверх, Shift — ускорение; стрелки — орбита | **DONE** | обработчик keydown в dev-режиме, игнорирует поля ввода; проверено CDP (W/D/E меняют target) |
| DEV-CAM-7 | Орбита левой кнопкой по фону/стене; ПКМ — орбита, СКМ/Shift — пан, колесо — зум | **DONE** | ЛКМ по модулю остаётся выбором; проверено: азимут 64→80, наклон 55→60 |
| VERIFY | Проверка | **DONE** | CDP клавиатура/ЛКМ/панель, localStorage сохраняет target; tsc/eslint/build PASS, 149 файлов / 1575 тестов PASS |

### Dev-камера как отдельный свободный 3D-вид (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| DEV-CAM-8 | Dev-камера отделена от пользовательской: вход снимает снимок текущего вида, изменения не пишутся в пользовательскую камеру, выход возвращает её | **DONE** | `ConfiguratorStudio`: `devView` (локальный), `sceneView = dev ? devView : axView`; `cameraStore` не трогается в dev |
| DEV-CAM-9 | В dev-режиме убран «Ракурс» (не блокирует поворот), скрыто «Отразить» | **DONE** | полный азимут 0–360°, наклон −85…85°, дистанция 0.2–5, FOV 25–100 (восстановлено по запросу, см. CAM-13) |
| DEV-CAM-10 | Свободное перемещение по осям в dev | **DONE** | WASD (X/Y), Q/E (Z), Shift — быстрее; слайдеры «Сдвиг X/Y/Z»; ЛКМ по фону/ПКМ — орбита, СКМ/Shift — пан, колесо — зум |
| DEV-CAM-11 | Возврат к пользовательскому виду | **DONE** | после выхода из «Камеры» сцена использует сохранённый пользовательский вид (проверено CDP: viewBox и store не изменились) |
| VERIFY | Проверка | **DONE** | CDP: в dev «Ракурс» скрыт, азимут 300°/наклон −30° применяются, store пользователя не меняется, после выхода вид восстановлен; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS |

### «Угол»: устранены пропадания и просвечивание (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| RENDER-1 | Отсечение задних граней корпусов (боковины/верх/торцы) | **DONE** | `bodySide`/`bodyTop`/торцы рисуются только если камера с их стороны; при отвёрнутом фасаде рисуется задняя стенка |
| RENDER-2 | Столешница не пропадает при смене азимута | **DONE** | верхняя плоскость режется на тайлы 20 см — painter sort по граням больше не теряет большую плоскость |
| RENDER-3 | Стены не просвечивают | **DONE** | стены/фартук режутся на тайлы; стена, за которую ушла камера, скрывается (вместо «кухня сквозь стену») |
| RENDER-4 | Угловой модуль: торцы/фасады/задние стенки по камере | **DONE** | end caps и фасады угла (нижний/верхний) рисуются только видимые; добавлены back-панели |
| VERIFY | Проверка | **DONE** | скриншоты азимутов 40/120/220; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS |

### Исправление 2026-11-26: тайлинг отменён (квадраты)

| ID | Task | Status | Факт |
|---|---|---|---|
| RENDER-5 | Убрать разбиение столешницы/стен на квадраты — оно давало видимые швы и «сломанную» картинку | **DONE** | столешница снова одна грань; стены/фартук — одна плоскость; сохранены отсечение задних граней, задние панели и скрытие стены за камерой |
| RENDER-6 | Проверка на ракурсах | **DONE** | CDP-скриншоты 40°/120°/220°: без сетки квадратов, столешница на месте, боковины не просвечивают; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS |


### «Угол»: финальное решение — z-buffer, закрытые корпуса, полный dev-облёт (2026-11-26)

> Записи RENDER-1…6 выше — история итераций (back-face culling, тайлинг, откат тайлинга).
> Актуальное состояние — в этой таблице.

| ID | Task | Status | Факт |
|---|---|---|---|
| RENDER-7 | Заменить painter's algorithm честным z-buffer | **DONE** | новый `lib/configurator/rasterize.ts`: грани растеризуются по пикселям в canvas, ближайшая глубина побеждает; SVG оставлен для выбора, размеров и выделения |
| RENDER-8 | Перспективно-корректная глубина | **DONE** | вершины хранят `1/расстояние`: линейно интерполируется в экране; убраны диагональные артефакты на больших наклонных гранях (столешница, боковины) |
| RENDER-9 | Вернуть качество фасада: обводки и градиенты | **DONE** | у граней снова мягкий вертикальный градиент и контурная обводка (по ролям), рендер не выглядит плоским |
| RENDER-10 | Закрытые корпуса с любой стороны | **DONE** | у каждого модуля есть задняя панель (`bodyBack`); при взгляде снизу — дно (`bodyBottom`); у столешницы — низ; стена за камерой скрывается |
| RENDER-11 | Подсветка | **DONE** | LED-полосы + аддитивное мягкое свечение на фартук/столешницу, как в фасаде |
| CAM-12 | Пользовательская камера не должна наследовать dev-поля | **DONE** | `normalizeUserCamera`: из localStorage берутся только азимут/высота/FOV; наклон, дистанция, панорама, цель и крен сбрасываются; dev-изменения в store не пишутся |
| CAM-13 | Полный dev-облёт | **SUPERSEDED** | орбита вокруг цели заменена свободной камерой (см. FREE-1…FREE-5) |
| RENDER-12 | Проверка | **DONE** | CDP: дефолт 40° на уровне глаз, dev 120/220/300/359°, наклон −60/20/80°, выбор модуля и кнопки перемещения, «Отразить», dev-вход/выход, санитизация старого localStorage; tsc/eslint/build PASS, 151 файл / 1584 теста PASS |


### Возврат управления мышью в «Угле» (2026-11-26)

Причина: canvas с z-buffer был абсолютно позиционирован **над** SVG и перехватывал все события; SVG-слой с обработчиками и hit-полигонами оказался снизу.

| ID | Task | Status | Факт |
|---|---|---|---|
| MOUSE-1 | Вернуть орбиту/пан/зум и выбор модулей мышью | **DONE** | canvas — `pointer-events-none`; SVG поднят (`relative z-10`) и получил прозрачную подложку на весь viewBox; события снова доходят до обработчиков и hit-полигонов |
| MOUSE-2 | Пан не должен компенсироваться авто-фитом | **DONE** | панорама применяется к `viewBox`, а не к проекции; сцена реально сдвигается (проверено: hit-прямоугольник модуля смещается) |
| MOUSE-3 | Колесо — предсказуемый зум | **SUPERSEDED** | колесо теперь двигает свободную камеру вперёд/назад (см. FREE-3) |
| VERIFY | Проверка | **DONE** | CDP реальные мышиные события: ЛКМ орбита 40°→61°, Shift+ЛКМ пан, колесо ±, клик по модулю; dev-вход/выход, tsc/eslint/build PASS, 151 файл / 1584 теста PASS |


### Свободная dev-камера, только «Сброс» (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| FREE-1 | Убрать орбиту вокруг точки | **DONE** | камера хранит позицию и направление (yaw/pitch); стартует ровно из пользовательского вида, дальше ничем не привязана к центру |
| FREE-2 | Не давать авто-фиту центрировать сцену | **DONE** | в dev-режиме кадр фиксируется по пользовательскому виду; при движении камеры сцена приближается/уходит, а не перекадрируется |
| FREE-3 | Полная свобода движения | **DONE** | WASD — вперёд/назад/в стороны, Q/E — вниз/вверх, **ЛКМ — обзор**, **ПКМ/СКМ — перемещение**, колесо — вперёд/назад, Shift — быстрее; движение с коллизиями |
| FREE-4 | Убрать панель dev-камеры | **DONE** | панель со слайдерами удалена; в dev-режиме остаётся единственная кнопка «Сброс» в шапке |
| FREE-5 | Сброс к пользовательской камере | **DONE** | «Сброс» выходит из dev и восстанавливает пользовательский вид байт-в-байт; store пользователя в dev не пишется |
| FREE-6 | Выбор модулей не сломан | **DONE** | простой клик по модулю выбирает его; перетаскивание левой кнопкой с модуля (после 4 px) — обзор и не меняет выбор |
| FREE-7 | Кадр по пропорциям области | **DONE** | viewBox расширяется до aspect контейнера с сохранением центра — чёрных полей по бокам нет; в dev кадр фиксирован и не перецентровывается |
| FREE-8 | Камера не проходит сквозь текстуры | **DONE** | коллизии с корпусами/столешницами/стенами/фартуком/полом: радиус 2.5 см (стены тоже не ближе 2.5 см), дробление шага 1.5 см, скольжение; можно близко, но не сквозь |
| FREE-9 | ЛКМ — угол, ПКМ — перемещение | **DONE** | ЛКМ/перетаскивание — обзор (yaw/pitch); ПКМ/СКМ — движение камеры по screen-right и мировой Z; простое ЛКМ по модулю — выбор |
| VERIFY | Проверка | **DONE** | CDP: вход = пользовательский кадр; ЛКМ-обзор, ПКМ-влево/вправо/вверх/вниз, колесо до упора в корпус (без прохода), WASD/QE/стрелки; клик выбирает, drag с модуля крутит; «Сброс» возвращает 106×127; кадр без чёрных полей (aspect 1.6); tsc/eslint/build PASS, 152 файла / 1591 тест PASS |

### Качество изображения «Угол» (2026-11-26)

Фактический визуализатор — собственный SVG + canvas z-buffer; Three.js/R3F в проекте отсутствуют. Улучшения сделаны внутри существующей архитектуры.

| ID | Task | Status | Факт |
|---|---|---|---|
| HQ-1 | Убрать пикселизацию при приближении | **DONE** | canvas рендерится в разрешении CSS × DPR × quality (HD ≥1.5× CSS, до 4 Мп), а не фиксированные 2 px/ед.; качество HD/Баланс/Быстро в шапке |
| HQ-2 | Плавность при движении | **DONE** | во время вращения/движения сначала быстрый плоский draft (26–66 мс при DPR2), через 140 мс — финальный проход выбранного качества |
| HQ-3 | Материалы и свет | **DONE** | нормальное освещение, ключевой/заполняющий свет, спек, environment, процедурные дерево/камень/металл/микротекстура; материалы переиспользуются |
| HQ-4 | Цвет и тональная компрессия | **DONE** | highlight-only ACES + лёгкая насыщенность/тёплые света; тёмные декоры и белые фасады сохраняют детали |
| HQ-5 | Мягкие контактные тени | **DONE** | прозрачные градиентные наложения под верхним рядом на фартук и под столешницей на фасады; глубина не пишется, тени не «съедают» мебель |
| HQ-6 | Плитка фартука | **DONE** | из существующих `tilePatternGeometry`/формата/паттерна строятся плитки и шов-основание; виден реальный расклад, а не только цвет |
| HQ-7 | Производительность | **DONE** | HD DPR2 4 Мп: финал 215–360 мс, draft 26–66 мс; Balanced 276 мс; Performance 65 мс. Draw calls не применимы: рендер CPU-растровый |
| VERIFY | Проверка | **DONE** | скриншоты demo/close-up, HD/Баланс/Быстро; tile/shadows; tsc/eslint/build PASS, 152 файла / 1594 теста PASS |
| LIMIT | Фотореализм | **PARTIAL** | нет истинного PBR/HDRI/GI/SSAO/SSR и shadow maps; контактные тени — наложения; нет пола/презентационного режима; diagonal-паттерн плитки без поворота; Cycles/Blender не внедрялись |

### Phase 2: WebGL / React Three Fiber (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| WEBGL-1 | Three.js / R3F / drei | **DONE** | Установлены `three@0.187.0`, `@react-three/fiber@9.8.2`, `@react-three/drei@10.7.9`; совместимы с React 19.3.1; production build PASS |
| WEBGL-2 | 3D Visualization Adapter | **DONE** | `threeAdapter.ts`: существующая конфигурация → полная геометрия (`fullGeometry` без отсечения) → группы по PBR-материалам + модули/ID/боксы; бизнес-логика не дублируется |
| WEBGL-3 | Параметрическая геометрия | **DONE** | корпуса/фасады/панели/столешницы/цоколь/плитка/ручки из существующей сцены; панели/ручки/техника/мойка/варочная/плитка/цоколь получают толщину (призмы), реальные зазоры и кромки; пол/стены/фартук |
| WEBGL-4 | PBR-материалы | **DONE** | MeshStandard/MeshPhysical; color/bump/roughness CanvasTexture; дерево/камень/ламинат/металл/керамика/стекло; envMap; материалы кешируются, GPU-ресурсы освобождаются |
| WEBGL-5 | Освещение/тени/окружение | **DONE** | PMREM Environment через Lightformer, directional key + fill + ambient/hemisphere, PCF shadow map 2048/1024/512, ACES tone mapping, sRGB; пол/стены/фартук |
| WEBGL-6 | Интерактивность | **DONE** | R3F raycasting hit-боксов по ID модуля; выделение тоном/Edges; синхронизация selectedId ↔ существующая панель; OrbitControls + «Сброс ракурса» |
| WEBGL-7 | Переключение и fallback | **DONE** | WebGL/Canvas кнопка в шапке; динамический чанк (`ssr:false`); при отсутствии WebGL/ошибке автоматический возврат к старому Canvas; старый рендерер сохранён |
| WEBGL-8 | Качество | **DONE** | HD/Баланс/Быстро: dpr, shadow map, environment resolution, antialias; геометрия/конфигурация не меняются |
| VERIFY | Проверка | **DONE** | tsc/eslint/build PASS, 153 файла / 1599 тестов PASS; CDP: WebGL 1213×758 (DPR1), orbit, выбор из 3D и из левого списка, «Сброс ракурса», переключение WebGL↔Canvas, fallback без WebGL; ошибок нет |
| LIMIT | Полная фотореализация | **PARTIAL** | Не реализованы SSAO/GTAO, SSR, полноценный HDRI-ассет, Cycles/Blender, presentation mode и 3 световых сценария; мойка/смеситель/внутренние полки/стеклянные фасады — упрощённо; tile diagonal без поворота; FPS в headless не показателен (SwiftShader/фон) |

### Phase 2.1: ракурсы, угловой модуль, материалы (2026-11-26)

| ID | Task | Status | Факт |
|---|---|---|---|
| P21-VIEW-1 | Переименовать режимы | **DONE** | кнопки и заголовки: `2D`, `Сверху`, `3D`; внутренние id не менялись; обновлены title, мобильные подписи и текст KitchenPanel |
| P21-VIEW-2 | Пять ракурсов | **DONE** | 2D (SVG-фасад), Сверху (SVG-план), 3D «Слева» −34°, «Основной» −16°, «Справа» 0°; общие константы в `viewPresets.ts`; 3D больше не зеркалит сцену при входе — угол слева, как в 2D/Сверху |
| P21-VIEW-3 | Камера | **DONE** | пресеты, OrbitControls, «Сброс ракурса» → Основной; WebGL-камера сохраняет направление при изменении габаритов (перенос/масштаб), не сбрасывается на material/quality; зеркалирование сцены — только по явному «Отразить», не при входе в WebGL |
| P21-CORNER-1 | Геометрия углового модуля | **DONE** | причина дефекта — две перекрывающиеся горизонтальные грани верх/низ у двух L-коробов (z-fighting); адаптер отбрасывает их и строит один L-полигон для верха и низа; 3D-координаты берутся из modelPoints, не из 2D-проекции |
| P21-MAT-1 | Графит и материалы | **DONE** | ACES заменён на AgX (тёмные декоры читаемы, белые не пересвечены); добавлен clearcoat фасадам; проверены white matte, dark walnut, PVC gloss, quartz, metal + текущий graphite |
| P21-VERIFY | Проверка | **DONE** | 5 ракурсов + угловой модуль (верх/низ/столешница) + material matrix; fallback без WebGL; tsc/eslint/build PASS, 154 файла / 1602 теста PASS |
| P21-LIMIT | Остаточное | **PARTIAL** | правый ракурс частично перекрыт высоким пеналом; stone/gloss-рисунок на дистанции малозаметен; 2D/Сверху — существующие SVG-виды; прямая кухня проверена адаптером, не отдельным визуальным проектом; presentation/3 light scenarios/Cycles не реализованы |

### Phase 2.2: согласование стороны угла в 3D с 2D/Сверху (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P22-VIEW-1 | 3D WebGL: угол слева, как в 2D и «Сверху» | **DONE** | причина — канонический план левый (X вправо, Y вниз), а поворот в правый мир three.js давал зеркальное изображение; сцена и камера теперь зеркалятся по X относительно центра габарита (`threeView.ts`: `threeMirrorX`, `threeCameraHome`) |
| P22-VIEW-2 | «Отразить»: согласованное зеркало сцены и камеры | **DONE** | при `mirror=false` группа `scale.x=-1` + камера зеркалится; при `mirror=true` — исходная ориентация; смена флага сбрасывает камеру в зеркальный пресет, картинка — точное горизонтальное отражение |
| P22-VIEW-3 | Регрессионные тесты ориентации | **DONE** | `threeView.test.ts` (3): для «Слева/Основной/Справа» угол слева в нормали и справа при «Отразить»; камера зеркалится вместе со сценой |
| P22-VERIFY | Проверка | **DONE** | CDP: 2D/Сверху/3D (Основной, Слева, Справа, Отразить) — угол и пенал на одной стороне; выбор модуля в WebGL работает; tsc/eslint/build PASS; **155 файлов / 1605 тестов PASS** |
| P22-UX-1 | «Сторона A / Сторона B» вместо «Основная / Ответвление» | **DONE** | `KitchenPanel`: карточки «Сторона A» (вдоль стены A) и «Сторона B» (вдоль стены B); поля угла — «Габарит вдоль стены A/B»; для выбранного угла переключатель скрыт (угол стоит на стыке); тексты validation обновлены |
| P22-UX-2 | Проверка A/B и добавления за угол | **DONE** | CDP: карточки A/B отображаются, «Пенал60» переезжает с A на B (план), новый модуль встаёт в конец A и получает A/B; у угла только два габарита; tsc/eslint PASS |
| P22-FACADE-1 | Фасад стены B: направление от угла | **DONE** | `facadeMirrorFor(wall, mirror)`: при левом угле (`mirror=false`) стена B зеркалится — угол справа, модули идут справа налево; при «Отразить» — наоборот. `ConfiguratorStudio` передаёт `facadeMirror` в `KitchenScene` и ставит кнопку «Стена A/B» со стороны угла; title/aria переименованы в A/B |
| P22-FACADE-2 | Тесты направления фасада | **DONE** | `wallFacade.test.ts` (+2): правило зеркала A/B и раскладка стены B (угол справа, модули слева); всего **155 файлов / 1607 тестов PASS** |
| P22-DND-1 | Бросок модуля на чип «Угол» | **DONE** | `reorderKitchenModule(..., mirror)` + `cornerDropRow`: бросок слева/справа от угла ставит модуль на B/A вплотную к углу; `chipPlaceForTarget` пересчитывает before/after для развёрнутой стороны; тесты в `chips.test.ts` |
| P22-ADD-1 | Добавление сразу на открытую стену | **DONE** | `KitchenPanel` получает `wall`; `addRowForWall`: на стене B новый модуль сразу получает `row: side` (если в зоне есть угол), на A — `main`; выбор стороны подтверждать не нужно |
| P22-CHIPS-1 | Чипы: B слева от угла (левый угол) | **DONE** | `kitchenChipOrder`: [B от угла влево][угол][A] при левом угле; при правом — [A влево][угол][B]; drag корректно пересчитывается в порядок конфигурации |
| P22-PLAN-1 | Вид «Сверху»: читаемая отрисовка | **DONE** | толща стен 7 см, подписи модулей (тип + габарит) с контрастным `style.fill` (CSS больше не перекрывает), подписи нижнего ряда уведены от стены из-под верхнего; размеры наследуют цвет темы; aria A/B |
| P22-CLEAN-1 | Удалены ракурсы «Слева/Основной/Справа» | **DONE** | удалены `viewPresets.ts`/тест, состояние `viewPreset`, кнопки и ветки заголовка; `KitchenWebGL`/`threeView` используют один ракурс `THREE_VIEW_AZIMUTH_DEG`; `VIEW_MODE_LABELS` — в `viewModes.ts`; «Сброс ракурса» оставлен |
| P22-HINT-1 | Вернуть видимость подсказки над схемой | **DONE** | подсказка «Нажмите на модуль…» была обычным `text-ink/40` поверх сцены: на тёмном WebGL-фоне в светлой теме пропадала, в тёмной была слишком бледной. Сделана контрастная плашка `bg-black/55` + `text-white/85` + border/backdrop, одинаковая во всех режимах и темах; `max-w-full` для мобильных |
| P22-HINT-2 | Читаемость «?»-подсказок в тёмной теме | **DONE** | HelpHint-поповер имел фиксированный светлый фон `#f7f2ea` и `text-ink/60`; в тёмной теме текст светлый на светлом. Заменено на токены `bg-cream` + `text-ink/70` + `border-ink/15` — читаемо в обеих темах |
| P22-3D-LEGS | Опоры в 3D и выключенный цоколь | **DONE** | причина «падения на пол»: `plinthCm` был 0 при выключенном цоколе и использовался как z0 корпуса. Введён `baseGapCm` (всегда `plinthHeight`), `plinthCm` — только декоративная планка. 3D-опоры строятся из `computeSupports` (front/back пары + одиночные), 6 граней на ножку, в Canvas и WebGL; **рисуются всегда, в том числе при включённом цоколе — сбоку видны**, цоколь закрывает только передний ряд. Тесты `axonometric.test.ts` (+3) |
| P22-VERIFY-2 | Проверка | **DONE** | CDP: add на B → новый чип слева от угла и модуль на фасаде B; drag «Мойка60» на левую половину угла → B вплотную к углу (план + фасад B); чипы при «Отразить» зеркальны; в шапке только 2D/Сверху/3D; подсказка видна в 2D/Сверху/3D в тёмной и светлой темах; «?»-поповер читаем; цоколь off → корпус на ножках в Canvas/WebGL; **154 файла / 1613 тестов PASS**, tsc/eslint/build PASS |
| P22-LIMIT | Остаточное | **PARTIAL** | 2D и «Сверху» остаются SVG; зеркалирование меняет направление текстуры дерева в 3D; presentation/HDRI/Cycles не реализованы |

### Phase 2.3: бытовая техника в 3D (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P23-APPL-1 | Материалы техники | **DONE** | роли `appliance` (нержавейка) и `hobRing` (конфорки); отдельные материалы в Canvas и WebGL (`metalness/roughness` подобраны, чтобы детали читались в тёмной сцене) |
| P23-APPL-2 | Мойка и варочная | **DONE** | **реальный вырез в столешнице (верх и низ)**, чаша глубиной 18 см (дно + 4 стенки), стальной борт, слив, объёмный смеситель; варочная — объёмная чёрная панель + 4 конфорки (кольцо + центр), сенсорная полоса и индикаторы; для обеих ног |
| P23-APPL-3 | Духовка/СВЧ/холодильник/вытяжка | **DONE** | **объёмные накладки**: hobOven и пенал с духовкой — стеклянная дверца, стальная рамка, 3D-ручка, дисплей, вентиляция; СВЧ: стекло, рамка, управление, 3D-ручка; **встроенный холодильник полностью скрыт за фасадом пенала — без панели, ручек и дисплея**; встроенная вытяжка: стальная рамка, фильтр-решётка, LED |
| P23-HOOD-2 | Вытяжка занимает низ шкафа | **DONE** | корпус вытяжки на всю ширину/глубину нижней части шкафа; дно шкафа не рисуется — вместо него корпус, фильтр-решётка и LED; фронт вытяжки вынесен на 1,4 см. 2D: полоса вытяжки на всю ширину. Тест на нижние грани `appliance`/`tech`/`led` |
| P23-VERIFY | Проверка | **DONE** | CDP WebGL/Canvas: мойка/смеситель, конфорки, духовка в пенале, вытяжка; тесты `axonometric.test.ts` (+2), `threeAdapter.test.ts` (+1); **154 файла / 1615 тестов PASS**, tsc/eslint/build PASS |
| P23-LIMIT | Остаточное | **PARTIAL** | модели процедурные, без реальных CAD/GLB; чаша прямоугольная (без скруглений); мелкие детали на дистанции частично теряются; встроенный холодильник в открытом разрезе показывается условно |

### Phase 2.4: аудит ящиков — фасады и ручки (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P24-DRAWERS-1 | 3D: фронты ящиков как в 2D | **DONE** | 3D-панели для `drawers`, `base` с ящиками, `hobOven` без духовки, ящиков мойки и нижних ящиков пенала строятся через `facadeStack` (равные фронты, зазор 0,2 см), а не одним высоким фронтом |
| P24-DRAWERS-2 | Ручки | **DONE** | каждая фронт-панель ящика получает **ящичную** ручку (bar — 36% от верха, profile — врезная канавка у верхней кромки, knob — круглая накладка), а не вертикальную ручку пенала; глухой фронт (`hobOvenFill=blank`, нижний blank) без ручки; push-to-open (`module.pushToOpen`, `ovenDrawerPushToOpen`) отключает ручку; створки — 10,1 см от кромки и 4 см от бока; пенал — вертикально у бока; бутылочница — по центру |
| P24-DRAWERS-3 | Артефакты и высоты | **DONE** | фронты вынесены на 0,12 см, ручки — на 0,3 см (нет coplanar z-fighting); высота фасада пенала больше не уменьшается на цоколь дважды; ящики под духовкой/нижние ящики пенала позиционируются от дна корпуса; **ящик под духовкой в пенале больше не перехватывается веткой tall-ручки** |
| P24-VERIFY | Проверка | **DONE** | CDP: демо «Ящики60» (3 ящика) — 3 фронта/3 ручки; пенал с духовкой внизу — ящик под духовкой с ящичной ручкой (profile — канавка у кромки); тесты: 3 ящика, hobOven stack, blank без ручки, hobOven shelves = дверь, паннал-ящики, мойка с ящиками, push-to-open, позиция ручки 36%; **154 файла / 1623 теста PASS**, tsc/eslint/build PASS |
| P24-LIMIT | Остаточное | **PARTIAL** | ящики внутри шкафа (Wardrobe) — это внутренние короба за дверьми, не фасады; их геометрия не менялась |

### Phase 2.5: плита + духовка без духовки — 3D как 2D (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P25-HOBOVEN-1 | Полное поле под плитой без духовки | **DONE** | в 3D `kitchenFacadeField` получал тип `hobOven` и всегда вычитал зону духовки (59,5 + 3 см), поэтому ящики/полки сжимались в нижнюю полосу. Теперь при `hobOvenOven=false` тип `hob`, как в 2D: всё поле от столешницы (с монтажными зазорами) доступно под ящики или одну дверь с полками |
| P25-VERIFY | Проверка | **DONE** | CDP проекта `bqj5maky` (hobOven без духовки): 3 ящика занимают всю высоту, полки — один дверной фронт на всю высоту; 2D и 3D совпадают; тесты на высоту поля (>60 см); **154 файла / 1623 теста PASS**, tsc/eslint/build PASS |
| P25-LIMIT | Остаточное | **PARTIAL** | с духовкой (`hobOvenOven=true`) сохраняется зона духовки и нижний ящик/глухой фронт — это отдельный корректный сценарий |

### Phase 2.6: аудит соответствия 2D / «Сверху» / 3D (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P26-VIEW-1 | Сверка рядов, угла, сторон A/B и зеркала | **DONE** | порядок/стороны/угол/зеркало проверены в 2D, «Сверху» и 3D; расхождений не найдено |
| P26-VIEW-2 | Фасады: двери, ящики, мойка, пенал, hobOven | **DONE** | 3D использует те же `kitchenFacadeField`/`facadeStack`/`sinkLayout`/`pannalLayout`, что 2D; исправлен hobOven без духовки (полное поле) и 3D-стопки ящиков; панель бутылочницы мойки без ручки |
| P26-VIEW-3 | Ручки: типы, стороны, кромки, push-to-open | **DONE** | 3D: bar/profile/knob/none; створки — 10,1 см от кромки и 4 см от бока с учётом створки/модуля; пенал — вертикально у края открывания; ящики — 36%/канавка/кнопка; бутылочница — по центру; push-to-open и `ovenDrawerPushToOpen` убирают ручку |
| P26-VIEW-4 | Техника и цоколь/опоры | **DONE** | мойка с чашей/смесителем, варочная, духовка, СВХ/холодильник/вытяжка, ножки при цоколе on/off — сверены с 2D/спецификацией; встроенный холодильник скрыт за фасадом |
| P26-VERIFY | Проверка | **DONE** | CDP-сверка 2D/3D на демо, hobOven без духовки, пенале с низкой духовкой, мойке, угловой кухне; тесты: стороны ручек, бутылочница без ручки, ящики/hobOven/полки/паннал/мойка/push-to-open; **154 файла / 1623 теста PASS**, tsc/eslint/build PASS |
| P26-LIMIT | Остаточное | **PARTIAL** | «Сверху» — схема без техники/ручек; 3D-модели процедурные; мелкие детали на дистанции теряются |

### Phase 2.7: верхний ряд, широкая створка, мойка-бутылочница (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P27-UPPER-1 | Широкий верхний шкаф: две ручки | **DONE** | 3D для двух створок теперь использует `lowerDoorAnchor(panelIndex, count)` (левая — справа, правая — слева), как 2D; раньше обе ставились по `upperDoorAnchor(rowIndex)` в одну сторону |
| P27-UPPER-2 | Верхний модуль на стороне B прижат к верхнему углу | **DONE** | 3D `upperSide` начинался от `corner.cornerSide` нижнего угла (130), а не от `wallCorner.cornerSide` (110) → разрыв 20 см. Введён `upperCornerSide` для расстановки, подсветки и тени верхней стороны |
| P27-UPPER-3 | Верхний шкаф в плане не «за пеналом» | **DONE** | `buildKitchenPlan` для верхнего ряда использовал последовательную раскладку и рисовал шкаф над пеналом. Теперь `kitchenPlanGeometry` передаёт config, и план берёт `upperRowLayout` — те же свободные пролёты, что 2D/3D |
| P27-SINK-1 | Бутылочница в мойке получает ручку | **DONE** | в 2D добавлена ручка `bottleAnchor()` (центр/верх), в 3D панель больше не blank, а door с `handleAlign: center`; ручка bar/knob/profile отображается |
| P27-VERIFY | Проверка | **DONE** | тесты: верхняя сторона B = 110, широкий upper — ручки слева/справа от стыка, план upper = `upperRowLayout` и не пересекает пенал, бутылочница мойки с ручкой; **154 файла / 1627 тестов PASS**, tsc/eslint/build PASS |
| P27-LIMIT | Остаточное | **PARTIAL** | «Сверху» остаётся схемой без ручек/техники; 3D-модели процедурные |

### Phase 2.8: зазор ящик — пенал (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P28-GAP-1 | Проверить зазор ящик — пенал в 2D/3D | **DONE** | 2D-расчёт: правый край фронта ящика 59,9 см, левый край фасада пенала 60,1 см → **0,2 см (2 мм)**. 3D-грани: те же 59,9 / 60,1 → 0,2 см. Числового расхождения нет; визуальная разница — перспектива, тень в стыке и толщина линий |
| P28-VERIFY | Проверка | **DONE** | добавлен тест `tallLeft − drawerRight = 0,2` с обеих сторон (2D-формула и 3D-грани); **154 файла / 1628 тестов PASS** |
| P28-GAP-2 | Визуально выделить зазоры во фронте | **DONE** | базовая плоскость фасада переведена в тёмный `reveal`, вокруг каждой панели — фаска 0,35 см; при зазоре 0,2 см шов читается в лоб, геометрия/размеры не менялись. Работает в WebGL и Canvas 3D |
| P28-LIMIT | Остаточное | **PARTIAL** | в 3D тень/перспектива могут усиливать восприятие стыка; геометрия и зазоры при этом одинаковые |

### Phase 2.9: полный аудит — верхняя сторона B и пенал (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P29-UPPER-4 | Верхняя нога B обходит пенал/технику на B | **DONE** | `kitchenSideRowLayout(config,"upper")` раскладывал модули последовательно, поэтому при пенале на стороне B верхний шкаф попадал над/за ним. Добавлен `upperSideRowLayout`: свободные пролёты по нижней стороне B, старт от `wallCorner.cornerSide`; 3D и план используют его |
| P29-VERIFY | Проверка | **DONE** | тесты: `upperSideRowLayout` ws 190–250, 3D ws minY=190, план ws.y0=190 и не пересекает пенал; зазор ящик–пенал 2D=3D=0,2 см; **154 файла / 1631 тест PASS**, tsc/eslint/build PASS |
| P29-LIMIT | Остаточное | **PARTIAL** | «Сверху» — схема без ручек/техники; 3D процедурный; зазор 2 мм в 3D визуально усилен перспективой/тенью |

### Phase 3.0: материалы и пол (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P30-FLOOR-1 | Пол: ламинат, декоры и укладки | **DONE** | `floor.ts`: ламинат, 4 декора (светлый/натуральный дуб, орех, графит), 3 укладки (вдоль 0°, поперёк 90°, диагональ 45°); только оформление, без цены |
| P30-FLOOR-2 | Текстура пола из открытого источника | **DONE** | CC0 WoodFloor040 (ambientCG): color/normal/roughness в `public/textures/floor/`, лицензия рядом; тонирование цветом декора + поворот UV |
| P30-FLOOR-3 | Хранение/UI | **DONE** | additive-optional `floor` в KitchenConfig и схеме; дефолт/нормализация; блок «Пол» в «Столешница и освещение» |
| P30-MAT-1 | Цвета/текстуры остальных материалов | **DONE (first batch)** | CC0 PBR: Wood066 для oak/walnut/ash (корпус/фасады), Marble012/020/016 для светлых/тёплых/тёмных столешниц; пол — WoodFloor040. Остальные декоры — sRGB + процедурные; точные фабричные swatches принимаются по `docs/MATERIALS/ASSET_REQUEST.md` |
| P30-VERIFY | Проверка | **DONE** | CDP: пол с текстурой и разными укладками; UI «Пол»; тесты floor/schema/adapter; **155 файлов / 1637 тестов PASS**, tsc/eslint/build PASS |

### Phase 3.1: пенал с духовкой и СВЧ — верхняя створка (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P31-PANNAL-1 | Ручка верхнего шкафа пенала в 3D | **DONE** | при `pannal.mode=appliances` и `upperCm>1` 3D добавляет отдельную верхнюю створку (overlay) с `handleEdge=bottom` и стороной `pannalHandleAlign`; раньше 3D рисовал только базовую tall-створку, и верхняя часть оставалась без ручки |
| P31-PANNAL-2 | Сторона ручки tall-створки | **DONE** | одна tall-створка использует `pannalHandleAlign` (крайний левый — справа, иначе слева), как 2D; две створки — `lowerDoorAnchor` |
| P31-VERIFY | Проверка | **DONE** | тест: пенал с духовкой внизу + СВЧ даёт ≥3 панели и ≥3 ручки (базовая, ящик, верхний шкаф); **155 файлов / 1638 тестов PASS**, tsc/eslint/build PASS |

### Phase 3.2: подсветка углового верхнего модуля (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P32-LIGHT-1 | Расчёт подсветки верхнего угла и стороны B | **DONE** | `computeLighting`/`availableLength`: угловой верхний модуль даёт две кромки (A−ts и B−tm), добавлен верхний ряд стороны B (`upperSideRowLayout`); раньше считалась только основная ширина, сторона B не входила |
| P32-LIGHT-2 | 3D: LED под угловым модулем | **DONE** | `wallCorner` больше не пропускается: две LED-грани (основная и сторона B) + LED под верхними шкафами стороны B; engine price использует тот же расчёт |
| P32-VERIFY | Проверка | **DONE** | тест длины: 55+75+60+50 − торцы; 3D: LED-грани `wc1` и `ws1`; CDP 2D/3D; **155 файлов / 1640 тестов PASS**, tsc/eslint/build PASS |

### Phase 3.3: реалистичная подсветка и различимость вариантов (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P33-LED-1 | Световое пятно подсветки в WebGL | **DONE** | `ThreeSceneData.ledWash`: аддитивная геометрия на фартуке под каждым верхним шкафом (включая обе кромки угла и сторону B), градиентная CanvasTexture; точечные источники усилены (`lightIntensity`/`lightDistance` из `ledVisual`) |
| P33-LED-2 | 2D и Canvas 3D | **DONE** | 2D: прозрачность `ledFade` от `washOpacity`; Canvas 3D: overlay-грани `ledWash` + `glowStrength` от мощности; стороны A/B |
| P33-LED-3 | Варианты реально меняют картинку | **DONE** | CDP-клики в панели: 2700↔6000 K, 4.8↔19.2 Вт/м, прозрачный↔матовый — замеры пикселей фартука отличаются (напр. 6000/19.2: +49 к яркости у шкафа, 2700/4.8: +14); профиль меняет offset/высоту полосы и яркость пятна |
| P33-FIX | SelectionOutline: невалидный SVG path | **DONE** | `polygonPath` не начинался с `M`, консоль сыпала ошибками `<path> attribute d`; исправлено, тест проверяет `M ` |
| P33-VERIFY | Проверка | **DONE** | **156 файлов / 1648 тестов PASS**, tsc/eslint/build PASS; CDP WebGL/Canvas3D/2D/Сверху — 0 ошибок консоли, 200 |

### Phase 3.4: фасадные ряды и притопленный цоколь (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P34-FACADE-1 | Верхний модуль не должен уезжать за пенал в 2D | **DONE** | `buildWallFacadeConfig` сжимал нижний и верхний угол на разную глубину (55.8 vs 35 см) → верхний ряд начинался на 20.8 см правее нижнего, и шкаф «перепрыгивал» пенал. Теперь оба ряда используют общий видимый угол (`min` по рядам); блокеры пенала и верхние модули в одной системе координат |
| P34-FACADE-2 | Регрессия на обеих стенах | **DONE** | тесты: стена A и B — угол нижнего/верхнего ряда с одной координаты, модуль вплотную к пеналу, следующий — за пеналами только если реально не влезает; обновлены aria-ожидания (видимая ширина 34.2) |
| P34-PLINTH-1 | Цоколь притоплен | **DONE** | цоколь больше не на фронте: передняя плоскость на `depth − inset + 1.6 + 0.2`, задняя — на линии передних ножек; толщина вынесена в `PLINTH_THICKNESS_CM` (используется и в WebGL-экструзии), отступ ножек — `LEG_FRONT_INSET_CM` |
| P34-PLINTH-2 | Геометрия цоколя | **DONE** | тест: все точки цоколя на `55.8 − 5 + 1.6 + 0.2 = 52.6 см`, задняя плоскость — 51.0 (у ножек); 2D/3D угловая кухня — цоколь под обеими ногами |
| P34-PLINTH-3 | Цоколь в углу без зазора | **DONE** | обе планки доводятся до передней плоскости соседней (`mainStart = sideFront`, `sideStart = mainFront`); внутренний угол сходится без щели при любых глубинах ног; тест угла проверяет стык в точке (52.6; 52.6) |
| P34-VERIFY | Проверка | **DONE** | CDP: 2D стены A/B — верхний шкаф перед пеналом; WebGL — цоколь с отступом; **156 файлов / 1653 теста PASS**, tsc/eslint/build PASS, 0 ошибок консоли |

### Phase 3.5: профили подсветки и распределение света (2026-11-27)

| ID | Task | Status | Факт |
|---|---|---|---|
| P35-LED-1 | Положение профилей | **DONE** | накладной/врезной — на середине глубины дна (`depth × 0.5`), угловой — у стены (`≈1 см`); накладной выступает на 6 мм, врезной заподлицо (1.2 мм), угловой 5 мм |
| P35-LED-2 | Распределение света | **DONE** | фартук: угловой сильнее и до столешницы, накладной умеренно, врезной слабо/узко; добавлено пятно на столешнице (`ledCounter`): накладной — от середины к комнате, врезной — уже и ярче, угловой — узко у стены |
| P35-LED-3 | Рассеиватель без визуальных изменений | **DONE** | `ledVisual` больше не зависит от `diffuser`; прозрачный = матовый (пиксельное сравнение clear/frosted — 0 отличий), цена/расчёт по-прежнему различаются |
| P35-LED-4 | Мощность → интенсивность | **DONE** | линейный `powerFactor` (4.8…19.2 = 0.5…2): свет, emissive, яркость фартука и пятна столешницы; 4.8 и 19.2 визуально различаются |
| P35-VERIFY | Проверка 2D и пенала | **DONE** | 2D стены A (qggadez4) и B (5gjurcng): верхние шкафы перед пеналом, без перекрытия; **156 файлов / 1655 тестов PASS**, tsc/eslint/build PASS, 0 ошибок консоли |

### Phase 3.6: плавная смена цвета и чистая плитка (2026-11-28)

| ID | Task | Status | Факт |
|---|---|---|---|
| P36-SMOOTH-1 | Плавная смена цвета сцены | **DONE** | материалы новых ресурсов стартуют с предыдущего цвета и за 260 мс переходят к новому (`useLayoutEffect` + rAF); убрано «моргание» при смене цвета корпуса/фасада/столешницы |
| P36-SMOOTH-2 | Меньше пересборок | **DONE** | процедурные и PBR-текстуры кэшируются на сессию и не диспозятся; Environment мемоизирован; настройки Canvas (`gl`, `dpr`) стабильны — смена цвета не перерисовывает 512×512 canvas и не перезаливает текстуры |
| P36-TILE-1 | Мерцание/артефакты плитки | **DONE** | убрана экструзия `apronTile` (боковые грани уходили в стену/шов → z-fighting); плитка — плоская плоскость на 0.13 см впереди шва; анизотропия текстур 16 |
| P36-TILE-2 | Остаточные артефакты в движении | **DONE** | фартук исключён из receive/castShadow (shadow acne), roughness плитки 0.45, bumpScale 0.04, плитка 0.2 / шов 0.1 / засветка 0.5 / пятно столешницы 0.15 см; дедупликация «завёрнутых» плиток (ёлочка/вразбежку) — никаких совпадающих граней |
| P36-VERIFY | Проверка | **DONE** | screencast: переход цвета 73.64→66.81→…→65.02 за ~14 кадров; повороты/зум — плитка чистая, 0 ошибок консоли; **156 файлов / 1656 тестов PASS**, tsc/eslint/build PASS |

### Phase 3.7: верхний шкаф у пенала в 2D (2026-11-28)

| ID | Task | Status | Факт |
|---|---|---|---|
| P37-UPPER-1 | Новый верхний шкаф не «убегает» от пенала | **DONE** | при добавлении верхнего модуля ширина заполняет свободный пролёт до пенала в пределах каталога (40…100/50…100): rhfqkrs8 — новый шкаф 80 см вплотную к пеналу, панель показывает «Примыкает к пеналу» |
| P37-UPPER-2 | Нет прыжка при нехватке места | **DONE** | `upperRoomCm` считает свободное место в текущем пролёте без перескока; при загрузке/изменении модуль подрезается вплотную к пеналу (даже ниже min — валидация делает исключение для пенала); добавление при остатке < min блокируется с причиной |
| P37-UPPER-4 | Маленькая щель у пенала | **DONE** | если после последнего верхнего модуля остаётся остаток меньше minWidth, модуль растягивается до пенала (qggadez4: 60 → 80, вплотную); при загрузке проекта конфиг нормализуется (`clampUpperWidths`) |
| P37-UPPER-3 | Обе стороны | **DONE** | расчёт вынесен для main/side (`upperSideSpans`/`upperRoomCm`), добавление на стене B использует тот же механизм |
| P37-UPPER-5 | Переполненный ряд не перепрыгивает пенал | **DONE** | если весь набор в пролёте помещается на минимальных ширинах, `clampUpperWidths` поджимает предыдущие модули и оставляет последний перед пеналом; в 2D добавлена страховка `clampUpperWidths(facade)`. Проверено на 5 верхних модулях: ряд сжимается до пенала, чёрного разрыва нет |
| P37-VERIFY | Проверка | **DONE** | CDP: rhfqkrs8 add → 80 см, вплотную; qggadez4 add → disabled с причиной; 0 ошибок консоли; **156 файлов / 1662 теста PASS**, tsc/eslint/build PASS |

### Phase 3.8: декоры ЛамПлит (2026-11-28)

| ID | Task | Status | Факт |
|---|---|---|---|
| P38-LAMPLIT-1 | Текстуры ЛДСП с сайта ЛамПлит | **DONE** | добавлены 10 декоров Ультрадекор/Kronospan: 101SM, 162PE, 112PE, 5981BS (sRGB) и 3025PR, 3356PR, 3354PR, K003PW, 9459PR, K001PW (фото 1024², `public/textures/materials/lamplit-*.jpg`) |
| P38-LAMPLIT-2 | Интеграция | **DONE** | декоры в `LAMPLIT_LDSP_FINISHES` (корпус и фасад ЛДСП), реальные swatch-превью в панели, PBR-карта в 3D без тонирования цветом; нормали/roughness — нейтральные Wood066 |
| P38-LAMPLIT-3 | Документация/права | **DONE** | `docs/MATERIALS/LAMPLIT.md` + `SOURCES.md`: карточки, кроп, состав; фото — собственность ЛамПлит, использование в рамках работы, публикация после подтверждения; цены пока базовые ЛДСП |
| P38-VERIFY | Проверка | **DONE** | WebGL: корпус 3025PR + фасад 3354PR — текстуры видны, 0 ошибок; 2D/панель — 10 новых вариантов с превью; **156 файлов / 1666 тестов PASS**, tsc/eslint/build PASS |

### Phase 3.9: снятие цветов, равномерность текстур, столешницы и ламинат (2026-11-28)

| ID | Task | Status | Факт |
|---|---|---|---|
| P39-COLORS-1 | Убрать орех, молочный, песочный, графит, венге цаво | **DONE** | LDSP-цвета `milk/sand/walnut/graphite`, а также `lamplit-3354pr`, `lamplit-9459pr` скрыт; в МДФ сохранены «Тёплый белый/Песок» (другие названия), скрыт только «Графит». Старые проекты мигрируют: молочный→101SM, песочный→5981BS, орех→3025PR, графит→162PE/Тёплый белый. Дефолт: корпус — Белый 101SM, фасад — МДФ «Тёплый белый». Столешницы light/dark и пол орех/графит скрыты |
| P39-TEX-1 | Равномерность и стыковка текстур | **DONE** | у декоров ЛамПлит убраны чужие normal/roughness (двойное зерно), выполнена flat-field коррекция освещения; UV-repeat: дерево 200 см, столешницы 400 см; пол ЛамПлит — своя плитка на декор (тайл 480×120 см, 4×6 плашек 120×20 см, 24 разные плашки, repeat от габаритов, мягкая фаска 2+1 px, normalScale 1.5); oak-light/oak-natural удалены с миграцией; базовый пол — WoodFloor040 |
| P39-TEX-2 | Качество текстур столешниц ЛамПлит | **DONE** | взяты `large_default` 1400×1400 вместо 400² thumbnail; кроп 1.2%, контраст 1.05, unsharp r=1.2/70%; repeat 0.4 (2,5 м) вместо 0.25 (4 м) — плотность выше в ~2,2 раза; проверено WebGL (мрамор/цемент/сонома/оникс) |
| P39-TEX-3 | Качество текстур ЛДСП и МДФ ЛамПлит | **DONE** | вместо 1024² взяты исходные `large_default` 1400×1400 (6 ЛДСП + 4 ЛМДФ), кроп 1.2%, контраст 1.03, unsharp r=1.0/55%; repeat 0.5 (2 м) — 7 px/см; проверено WebGL (корпус K003PW, фасады МДФ K003), 0 ошибок консоли |
| P39-TEX-4 | Максимальное качество ЛДСП/МДФ/столешниц | **DONE** | официальные фото UltraDecor 1893×2560 → 2048² для 3025PR, K001PW, K003PW, ЛМДФ K001–K004; столешницы: 2600 2560×1280 (нейтрализован каст, repeat 0.4/0.8), C509 2560²→2048², 3025 повёрнут по волокну; 2710 оставлен 1400 (официальный только 433×1000); проверено WebGL |
| P39-MAT-1 | Скрытие МДФ и чистка палитры МДФ ПВХ | **DONE** | материал `mdf` заглушён (`hidden`, запись сохранена для переиспользования), в выборе ЛДСП + МДФ ПВХ; старые проекты mdf → mdf_pvc; из МДФ ПВХ удалены Тёплый белый/Песок/Олива/Терракота с миграцией на 0101SM/5981BS/0171PE/0522PE; дефолт кухни — mdf_pvc + 0101SM; проверено UI, 157/1672 PASS |
| P39-TILE-1 | Фотоколлекции плитки для фартука | **DONE** | 5 коллекций ДКВ с фактическими размерами: Катана белый 25×60, Пинто беж 25×60, Ametis TL00 60×120, Формворк Вайт 20×60, Респект коричневый 60×20; текстура 2×2 плитки, repeat от размера, шов/цвет у коллекции; 2D+3D, дефолт — Катана 25×60; проверено WebGL и 2D |
| P39-TILE-2 | Плитка: только коллекции, 8 декоров, фикс отрисовки | **DONE** | убран «Свой цвет»; добавлены Катана серый 25×60, Ваби-Саби зелёный 30×90, Оникс Шарм Эво 25×75; формат фиксируется, укладка снова выбирается; фартук начинается от столешницы (убран зазор 2,6 см); микрофаска 1 мм + normal maps, швы темнее; 2D/3D проверены |
| P39-TILE-3 | Укладка во всех форматах + мелкая плитка и мозаика | **DONE** | исправлена 3D-диагональ (повёрнутая решётка с обрезкой; раньше 3D игнорировал поворот); «вразбежку» оставлена только там, где помещается 2+ ряда; добавлены Монти Беж/Блю 10×20 (ёлочка), мозаика Монца Крим и Астро Оушн 30×30; всего 12 коллекций |
| P39-TILE-4 | Разнообразие плитки: атласы и UV по плиткам | **DONE** | вместо повтора 2×2 в 3D — атласы 4×4/6×6/3×3 на коллекцию; UV каждой плитки выбирает ячейку (repeat 1), normal-атлас; диагональ/ёлочка/вразбежка получают корректные фрагменты; 1–2 одинаковые плитки больше не циклятся |
| P39-CT-1 | Столешницы ЛамПлит | **DONE** | материал «Столешницы Ультрадекор» (compact_hpl, 9500 ₽/м): 4 декора (Мрамор Марквина Белый, Цемент Чёрный, Дуб Сонома светлый, Азул Оникс), выбор декора в панели, PBR-карта в 3D |
| P39-FLOOR-1 | Ламинат ЛамПлит | **DONE** | 6 декоров Eurohome (2613, 7876, 2976, 5940, K051, 2621) с фототекстурами; выбор декора, укладки, PBR в 3D |
| P39-MDF-1 | МДФ с сайта ЛамПлит | **DONE** | в материал «МДФ» добавлена палитра ЛМДФ Ultra M (13 декоров: белые/серые/бежевые/чёрный + Дуб Крафт K001–K004); для K001–K004 — фототекстуры, остальные sRGB. Палитра общая с МДФ ПВХ |
| P39-VERIFY | Проверка | **DONE** | WebGL: корпус/фасад/столешница/пол — текстуры ровные, 0 ошибок; панели: снятые цвета отсутствуют, новые декоры с превью; **157 файлов / 1670 тестов PASS**, tsc/eslint/build PASS |

### Phase 4.0: качество 3D-картинки — свет, тени, PBR, постобработка (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P40-ENV-1 | Реальное студийное окружение | **DONE** | `public/textures/env/studio_small_08_1k.hdr` (Poly Haven, CC0) + `LICENSE.txt`; `Environment files` с PMREM 512/256/128 и `environmentIntensity` 0.78/0.68/0.55. Металл/кварц/стекло больше не отражают чёрный куб |
| P40-LIGHT-1 | Баланс света и экспозиция | **DONE** | ambient 0.12, hemisphere 0.20, key 1.5 (тёплый), fill 0.45 (холодный), контровой 0.5; AgX exposure 1.02/1.00/0.98. Убрано «выжигание» белых фасадов |
| P40-LIGHT-2 | Мягкие тени и контакт | **DONE** | `shadows="percentage"` (PCF) + `shadow.radius=3`, mapSize 2048/1024/512, normalBias 0.2, bias −0.00015, tighter shadow camera ±1.9R; `ContactShadows` 1024/512 под кухней (far 90–180 см), пересчёт по геометрии/зеркалу |
| P40-LIGHT-3 | LED без клиппинга | **DONE** | intensity 60→0.12 (см-мир: ~4 лк на 17 см), distance 320→120, emissive 2.4×power; bloom threshold 1.8 — светится лента, а не стены |
| P40-POST-1 | Постобработка | **DONE** | `EffectComposer`: RenderPass → GTAO (только HD, 16 samples + denoise) → UnrealBloom (0.16/0.11, threshold 1.8) → OutputPass (AgX) → SMAA. RenderPass пишет linear HDR, tone mapping один раз |
| P40-MAT-1 | Единый PhysicalMaterial | **DONE** | clearcoat у МДФ/ПВХ 0.4, ЛДСП 0.14, кварца 0.55 (roughness 0.18); anisotropy 0.55 у металла/0.4 у мойки; стекло — transmission без `transparent`, варочная панель — чёрный глянец без transmission |
| P40-MAT-2 | Цвет фототекстур | **DONE** | белая база для всех photo-декоров (шпон/камень/ЛамПлит), иначе hex умножался на фото; tile normalScale из каталога (0.4–0.6) вместо жёсткой 1.1 |
| P40-TEX-1 | Микрорельеф фототекстур | **DONE** | Собель-normal 512² из цветной карты для декоров без normal-map (ЛамПлит/ЛМДФ/столешницы), кэш по URL, normalScale 0.28–0.35; асинхронно, без блокировки первого кадра |
| P40-SCENE-1 | Сцена и кадр | **DONE** | 3D-стена продлена на +160 см (только WebGL), пол +2200 см (нет обрыва), фон-градиент 512² с дизерингом, near/far от радиуса вместо 1/10000 |
| P40-SELECT-1 | Выделение модуля | **DONE** | вместо `Edges` (lineWidth не работает) — `Outlines` silhouette 3 px, сплошной контур; клик по 3D выбирает пенал (CDP-проверка) |
| P40-VERIFY | Проверка | **DONE** | CDP: HD/Баланс/Быстро, выбор модуля, 0 ошибок консоли (только сторонний Clock-warning); **157 файлов / 1680 тестов PASS**, tsc/eslint/build PASS; 60.1 FPS при 1440×1000 @ dpr 1.75 |

### Phase 4.1: исправление перегрева глянца, тёмных прямоугольников и зазоров (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P41-ROUGH-1 | Причина зеркальной столешницы | **DONE** | roughness-map мрамора ambientCG почти чёрная (среднее 0.048–0.114) и **умножалась** на базовую roughness 0.18 → эффективная ~0.01–0.02. Убраны roughness-map у `MARBLE_*`; для остальных карт `roughness=1` (карта абсолютная). Столешница стала сатином, тёмные прямоугольники HDRI ушли |
| P41-MAT-1 | Сатин вместо зеркала | **DONE** | МДФ ПВХ roughness 0.28→0.42, clearcoat 0.4→0.14, clearcoatRoughness 0.55, specularIntensity 0.6; кварц 0.18→0.3, clearcoat 0.55→0.25; плитка clearcoat 0.06, roughness ≥0.34; пол clearcoat 0.03; металл env 1.05; убрана roughness-map-подмена процедурным bump |
| P41-LIGHT-1 | Мягче свет, без «очков» | **DONE** | env 0.78→0.45, key 1.5→1.35, fill 0.6→0.65, rim 0.5→0.24, ambient 0.18, hemi 0.28, exposure 0.96→1.04; убран пересвет панелей |
| P41-TILE-1 | Плитка без пятен | **DONE** | возвращён `receiveShadow=false` для tile (регрессия P40), clearcoat 0.32→0.06, roughness max(0.34, каталог) — плитка равномерная, без «тёмных/светлых» плиток |
| P41-AO-1 | Без тёмных ореолов | **DONE** | GTAO radius 9→5, thickness 2.5→1.2, blend 0.92→0.55; counter больше не casts shadow (4 тонкие полосы давали self-shadow acne), receive оставлен |
| P41-BLOOM-1 | Bloom только для LED | **DONE** | strength 0.16→0.07, threshold 1.8→2.6, radius 0.3; emissive LED 2.4→4×power; лента светится, панели не цветут |
| P41-GAP-1 | Читаемые зазоры | **DONE** | reveal 0.35→0.6 см, offset 0.14→0.18 (overlay 0.24), цвет #2a2521, roughness 0.95; на dpr 1.75–2 линии сплошные, не пунктирные |
| P41-GRADE-1 | «Сочность» без клиппинга | **DONE** | после OutputPass/SMAA добавлен мягкий grade: saturation 1.06, contrast 1.04, vignette 0.12; стена #ded9d2 для контраста с белыми фасадами |
| P41-VERIFY | Проверка | **DONE** | CDP HD/Баланс/Быстро, белый и wood-декор, dpr 2 close-up; 0 ошибок консоли (Clock warning); **157 файлов / 1681 тест PASS**, tsc/eslint/build PASS; 60 FPS при 1440×1000 @ dpr 1.75 |

### Phase 4.2: зазоры фасадов — непрерывные, без разрывов (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P42-GAP-1 | Причина разрывов | **DONE** | reveal-полосы были **за** передней плоскостью двери: frontPanelFrame +0.12, но фактический front двери +0.24, а panelEdgeFrame +0.18 → полоса выглядывала только 1 px на кромке. Отсюда пунктир и «исчезающие» зазоры |
| P42-GAP-2 | Реальный тёмный зазор | **DONE** | за фасадами добавлена тёмная подложка (`gapFrame +0.04`, покрывает поле), в щели видна плоскость, а не светлый корпус; подложка не видна за дверьми |
| P42-GAP-3 | Полоса шва впереди двери | **DONE** | `panelEdgeFrame +0.30`, `overlayEdgeFrame +0.32`, ширина 0.35 см; полоса теперь целиком перед дверью, а не за ней |
| P42-GAP-4 | Стабильный материал шва | **DONE** | reveal переведён на `MeshBasicMaterial` (без бликов/теней/AO), `castShadow=false`, `receiveShadow=false`; шов не распадается на светлые/тёмные участки |
| P42-GAP-5 | Разрешение тонких линий | **DONE** | high dpr min 1.25 (было 1.0): на обычном мониторе шов 0.35 см = 1–2 px, на retina 1.75 — сплошной; 60 FPS сохраняются |
| P42-VERIFY | Проверка | **DONE** | CDP dpr 1.25 и dpr 2: зазоры дверей/ящиков/пенала сплошные, backing виден только в щелях; 2D не сломан; **157 файлов / 1681 тест PASS**, tsc/eslint/build PASS, 60 FPS; прод на :3000 перезапущен |

### Phase 4.3: угол и мягкие зазоры (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P43-CORNER-1 | Причина «нет зазора у угла» | **DONE** | угловой модуль рисуется отдельной веткой `corner`/`wallCorner` и не использовал общий reveal-механизм: полные facade-квады были светлыми, панели — без полос шва. Угол оставался белым |
| P43-CORNER-2 | Тёмная подложка угла | **DONE** | полные facade-квады угла заменены на reveal-подложку со смещением +0.04 (как у обычных модулей); панели угла вынесены на +0.06 — зазор 0.4 см виден на обеих ногах L |
| P43-CORNER-3 | Полосы шва на угловых панелях | **DONE** | для обеих панелей угла добавлены 4 reveal-полосы по 0.3 см (order 5) — стык у самого угла читается, как у обычных дверей |
| P43-SOFT-1 | Смягчение зазоров | **DONE** | цвет шва #2a2521 → #4a443d (тёплый тёмно-серый), ширина 0.35 → 0.3 см; чёрная «рамка» ушла, шов читается как тень |
| P43-VERIFY | Проверка | **DONE** | CDP: угловая кухня (низ+верх), белый и wood, dpr 1.25/2; зазор на обеих ногах угла; **157 файлов / 1681 тест PASS**, tsc/eslint/build PASS, 60 FPS; прод на :3000 перезапущен |

### Phase 4.4: реальная толщина фасадов, кромка, глубина (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P44-THICK-1 | Толщина из конфига | **DONE** | `threeAdapter.extrusionFor` для `panel` больше не hardcode 1.9: берётся `facadeThickness/10` (16/18/19/22 мм), для стекла — 6 мм. Дверь/ящик — накладной prism: фронт на толщине, задняя плоскость у корпуса |
| P44-THICK-2 | Боковины-кромка | **DONE** | боковые грани prism уходят в отдельный `edge`-материал (цвет финиша, темнее на 8%; для стекла — алюминий), а не в текстуру лица |
| P44-EDGE-1 | Кромка 1 мм по периметру | **DONE** | на фронте каждой панели — 4 полосы 0.1 см (`edge`); тёмный шов (0.3 см) смещён внутрь на 1 мм; 2D-роль `edge` добавлена в paint |
| P44-DEPTH-1 | Столешница и пенал | **DONE** | столешница = корпус + фасад + ХДФ 0.3 + 20 мм (≈60 см); пенал/духовка — глубина из конфига считается **полной**, корпус короче на фасад (фронт 60, корпус 58.1) |
| P44-SELECT-1 | Выделение по двери | **DONE** | `ThreeModule.boxes` удлинены на толщину фасада; selection-бокс/Outlines и клик покрывают дверь, а не только корпус |
| P44-VERIFY | Проверка | **DONE** | CDP: белый/wood, база/верх/пенал/угол, dpr 1.25/2; кромки и зазоры читаются; **157 файлов / 1683 теста PASS**, tsc/eslint/build PASS, 60.2 FPS; прод :3000 перезапущен |

### Phase 4.5: соответствие ЛДСП ↔ МДФ (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P45-LDSP-1 | Фасады ЛДСП = корпус | **DONE** | Добавлен «Светлый дуб» (`oak`) в фасады ЛДСП: видимый набор теперь совпадает с корпусом (101SM, 162PE, 112PE, 5981BS, 3025PR, 3356PR, K003PW, K001PW + oak) |
| P45-MDF-1 | МДФ-эквиваленты ЛДСП | **DONE** | Добавлены `lmdf-162pe` (Графит Серый), `lmdf-112pe` (Серый 112PE), `lmdf-3025pr` (Дуб Сонома, фото ЛДСП), `lmdf-3356pr` (Ясень Шимо, фото ЛДСП), `lmdf-oak` (Wood066). `lmdf-k001`/`lmdf-k003` переведены с ЛМДФ на фото ЛДСП |
| P45-MDF-2 | Дополнительные МДФ-цвета с сайта | **DONE** | Favorit 2.0: 096 UM, 514 UM, 7045 UM, 7166 UG, Макиато, Дымчатый Зелёный, Сумеречный Голубой; палитра МДФ/МДФ ПВХ 25 позиций |
| P45-TEX-1 | Текстуры | **DONE** | `lmdf-3025pr`/`3356pr` → `lamplit-3025pr.jpg`/`3356pr.jpg`; K001/K003 → `lamplit-k001pw.jpg`/`k003pw.jpg`; K002/K004 остаются ЛМДФ; `lmdf-oak` → Wood066 |
| P45-VERIFY | Проверка | **DONE** | CDP: body 3025PR + facade MDF 3025PR — одинаковая текстура; **157 файлов / 1686 тестов PASS**, tsc/eslint/build PASS; прод :3000 перезапущен. Ограничение: LMDF Ultra M не содержит 3025PR/3356PR/162PE как плиты — для МДФ ПВХ это плёнка/фотокарта ЛДСП |

### Phase 4.6: техника в пенале снова видна (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P46-TECH-1 | Причина исчезновения | **DONE** | после реальной толщины фасада техника осталась на `boxFrame +1.4`, а дверь ушла на 1.9 см → приборы оказались за фасадом |
| P46-TECH-2 | Фронт техники перед фасадом | **DONE** | `boxFrame = panelThickness + 0.2`, `detailFrame = panelThickness + 0.35`; приборы (духовка, СВЧ, слоты) на 2 мм впереди двери, ручки — на прежнем `+3.1` |
| P46-VERIFY | Проверка | **DONE** | CDP: пенал с духовкой и СВЧ — чёрные фронты видны, не перекрыты дверью; **157 файлов / 1687 тестов PASS**, tsc/eslint/build PASS; прод :3000 перезапущен |

### Phase 4.7: фасады, зазоры, цоколь, ручки, свет, техника, крышки (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P47-TALL-1 | Пенал вровень с фасадами | **DONE** | убрано укорочение корпуса пенала на толщину фасада; теперь `module.depth` — корпус, фронт = корпус + t, как у остальных; фасад пенала в одной плоскости с базой |
| P47-GAP-1 | Естественный зазор | **DONE** | убраны 1-мм накладная кромка и передние тёмные reveal-полосы, а также `Outlines` выделения; остаётся реальная щель: 19-мм боковины, backing +0.04, зазор 0.4/0.2 |
| P47-PLINTH-1 | Цоколь в цвет корпуса | **DONE** | `plinth` использует `bodyColorBase` (hex финиша), а не белую базу текстуры |
| P47-HANDLE-1 | Чёрные ручки | **DONE** | отдельный материал `handle` #1c1b19 (не серебристый metal); 2D-ручка тоже тёмная; опоры остаются металлом |
| P47-LIGHT-1 | Без теней-прямоугольников на столешнице | **DONE** | counter больше не receiveShadow; тени верхних шкафов на столешнице убраны |
| P47-LIGHT-2 | Светлые стены и плитка | **DONE** | wall больше не receiveShadow; добавлен боковой fill 0.55, ambient 0.26, hemi 0.38, fill 0.75 — обе стены/фартук светлее |
| P47-TECH-1 | Техника во всех модулях | **DONE** | `boxFrame = t+0.2`, `detailFrame = t+0.35` для pannal и hobOven; тесты на оба типа; не утоплена в корпус |
| P47-SEAM-1 | Крышка/дно по модулям | **DONE** | у верхних модулей на границе соседей — тёмный шов 0.25 см по дну и крышке; ряд больше не читается одной плитой |
| P47-VERIFY | Проверка | **DONE** | CDP: wood-корпус — цоколь beige, ручки чёрные, столешница без прямоугольных теней, стены светлые, техника видна; **157 файлов / 1689 тестов PASS**, tsc/eslint/build PASS; прод :3000 перезапущен |

### Phase 4.8: кромка, зазоры, LED-профиль, угол, столешница (2026-11-30)

| ID | Task | Status | Факт |
|---|---|---|---|
| P48-EDGE-1 | Кромка 1 мм на торце | **DONE** | 19-мм торцы двери делятся на 1-мм полосу `edgeBand` у фронта и остальной `edge`; полоса в цвет финиша, с лёгким блеском. Передней накладной обводки нет |
| P48-GAP-1 | Видимые зазоры | **DONE** | восстановлена тёмная reveal-полоса 0.3 см по периметру панели (без 1-мм передней кромки); зазор читается, но не является рамкой |
| P48-PLINTH-1 | Цоколь с текстурой корпуса | **DONE** | `plinth` получает `bodyTextureSet` (map/normal/roughness/repeat), как корпус; 2D-цоколь в цвет корпуса |
| P48-LED-1 | Светильник-профиль | **DONE** | LED-лента заменена на профиль: рамка 1.2 мм (`ledProfile`, металл) + плафон (`led`, emissive); diffuser clear/frosted меняет прозрачность |
| P48-LED-2 | Тени от ленты | **DONE** | `led`/`ledProfile`/`ledWash`/`ledCounter` исключены из cast/receive; прямоугольные тени на столешнице и плитке убраны |
| P48-CORNER-1 | Фасад угла | **DONE** | у видимых боковин углового модуля добавлен 19-мм передний возврат с 1-мм `edgeBand`; гейбл больше не выглядит утопленным |
| P48-COUNTER-1 | Столешница по краю модуля | **DONE** | убран боковой выступ 2 см; столешница заканчивается на краю последнего модуля (передний свес остаётся) |
| P48-SEAM-1 | Дно/крышка по модулям | **DONE** | шов верхних модулей увеличен до 0.4 см; граница соседних корпусов читается на дне и крышке |
| P48-VERIFY | Проверка | **DONE** | CDP: wood/угол/техника; кромка 1 мм, зазоры, профиль LED, столешница по краю; **157 файлов / 1689 тестов PASS**, tsc/eslint/build PASS; прод :3000 перезапущен |

### Phase 4.9: верхний угловой модуль — крышка, дно, фасад (2026-12-01)

| ID | Task | Status | Факт |
|---|---|---|---|
| P49-CORNER-1 | Крышка/дно верхнего угла | **DONE** | у `wallCorner` добавлены **светло-серые** швы 0.4 см по верху и низу на обоих концах L (x=A и y=B), к соседним верхним модулям; L-плита больше не читается единой |
| P49-CORNER-2 | Разделение в самом углу | **DONE** | в внутреннем углу `wallCorner` добавлена вертикальная diagonal-reveal-плоскость между кромками двух панелей; угол получил видимый шов, а не слипшийся фасад |
| P49-CORNER-3 | Фасад не утоплен | **DONE** | панели угла идут через тот же `panel`-prism (фронт = корпус + t), что и обычные модули; боковины получили 19-мм передний возврат — лицевая плоскость вровень |
| P49-GAP-1 | Естественный зазор | **DONE** | передние 1-мм/тёмные накладные полосы убраны; 3D-панель дополнительно ужата на 0.18 см с каждой стороны, зазор читается из тени/глубины, а не из обводки |
| P49-VERIFY | Проверка | **DONE** | CDP: верхний угол с «Угол верх» — верхний/нижний светло-серый шов, вертикальный шов в углу, фасад вровень, зазор без обводки; **157 файлов / 1690 тестов PASS**, tsc/eslint/build PASS; прод :3000 перезапущен |

### Phase 4.10: кромка корпуса в цвет корпуса (2026-12-01)

| ID | Task | Status | Факт |
|---|---|---|---|
| P50-EDGE-1 | Кромка корпуса — цвет корпуса | **DONE** | 1-мм кромка на 19-мм возврате боковины углового корпуса вынесена в отдельный `bodyEdgeBand`; материал берёт `bodyColorBase` (hex финиша корпуса), а не цвет фасада. Фасадная кромка (`edgeBand`) осталась в цвете фасада |
| P50-EDGE-2 | 2D и материал | **DONE** | `KitchenAxonometric` рисует `bodyEdgeBand` цветом/материалом корпуса; `threeAdapter.materialKey` + материал `bodyEdgeBand`; тест на corner: цвет #C1A890 (корпус) vs #F5F3EE (фасад) |
| P50-EDGE-3 | Передние грани всех модулей | **DONE** | для каждого не-углового модуля добавлена 19-мм полоса `bodyEdgeBand` по периметру фасадного проёма (лево/право/верх/низ) на +0.07 см перед `reveal`, но за передней плоскостью фасада; в зазорах виден цвет корпуса, а не тёмная подложка |
| P50-VERIFY | Проверка | **DONE** | `threeAdapter.test.ts` 28 PASS, `axonometric.test.ts` 58 PASS, полный `vitest` **157 файлов / 1691 тест PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 white/wood: кромки корпуса белые на фоне wood-фасадов, 2D без регрессий; сервер перезапущен |

### Phase 4.11: верхний угловой модуль — дно, крышка, кромки (2026-12-01)

| ID | Task | Status | Факт |
|---|---|---|---|
| P51-CORNER-TOP-1 | Два отдельных корпуса, дна и крышки | **DONE** | `wallCorner` и `corner`: длинный main-корпус x=0..A, y=0..tm; короткий side-корпус x=0..ts, **y=tm..B** (а не y=0..B). У каждого свои дно/крышка: main A×tm, side ts×(B−tm); площадь суммарно 5075 см², перекрытия нет |
| P51-CORNER-EDGE-1 | Кромка передних граней угла | **DONE** | общий `bodyEdgeFrame` (19-мм `bodyEdgeBand` на +0.07 перед reveal, за фасадом) применён и к обеим ногам `wallCorner`; обычные модули переведены на тот же helper |
| P51-CORNER-EDGE-2 | Текстуры дна/крышки не поверх фасада | **DONE** | side-корпус больше не заходит в зону main, поэтому его текстура не ложится на main/фасад/соседа; на стыке y=tm добавлен шов 0.4 см (сверху и снизу), торцы закрыты `bodyEdgeBand` |
| P51-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 61 PASS (main 3150 + side 1925 = 5075 см², side.y0=55.8/35, 2+2 квада, ≥8 `bodyEdgeBand`), полный `vitest` **157 файлов / 1694 теста PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 white/wood и wood/white, высокий ракурс — два отдельных топа/дна и шов, без наложений; сервер перезапущен |

### Phase 4.12: подтверждение визуального артефакта угла (2026-12-01)

| ID | Task | Status | Факт |
|---|---|---|---|
| P52-VISUAL-1 | Локальное подтверждение | **DONE** | high-angle Canvas/WebGL :3000 (body 3025PR + facade 101SM и наоборот): видны два отдельных топа/дна, side-корпус начинается с y=tm, шов 0.4 см; наложений на фасад нет |
| P52-VISUAL-2 | Воспроизведение у владельца | **OPEN** | визуально «ничего не изменилось»; нужен скриншот именно проблемного места + размеры угла (A, B, глубины) и выбранные цвета корпуса/фасада. Без этого нельзя отличить: остаточный кэш старого чанка, текстура торца, наложение соседнего модуля или другой ракурс/бэкенд (WebGL vs Canvas) |
| P52-RESTART-1 | Полная перезагрузка сборки | **DONE** | остановлен `next-server` :3000, `.next` перемещён в резерв, выполнен чистый `next build`, сервер запущен заново; `GET /configurator/kitchen` → 200; CDP с `ignoreCache` загрузил новые чанки и сцену |
| P52-FLUSH-1 | Фасады не утоплены, кромка не поверх | **DONE** | убраны верхние/нижние полосы `bodyEdgeFrame` (остались только боковые); зазор угла 0.4→0.2 см; 3D-inset фасада 0.18→0.05 см; Canvas-бэкенд исключает `bodyEdgeBand` из растрирования, чтобы кромка не рисовалась перед плоским фасадом |
| P52-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 61 PASS, `threeAdapter.test.ts` 28 PASS, полный `vitest` **157/1694 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 WebGL/Canvas high-angle: кромка не поверх фасада, двери вровень; сервер перезапущен |
| P53-FLUSH-2 | Угловые фасады на всю высоту | **DONE** | `corner`/`wallCorner`: панель фасада `y=0`, `height=frame.height` (было `y=0.2`, `height-0.4`) — верхний/нижний торец корпуса больше не выглядывает над/под дверью. Проверено: side-фасад выступает на `ts+t` (x=36.9 при t=1.9), не внутрь |
| P53-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 62 PASS (полная высота панелей угла), `threeAdapter.test.ts` 28 PASS, полный `vitest` **157/1695 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP high-angle WebGL/Canvas — двери вровень, кромка корпуса не поверх фасада; сервер перезапущен |
| P54-SELECT-1 | Рамка выделения угла | **DONE** | 3D selection-бокс угла больше не удлиняется по обеим осям: main — только `y1 += t` (x1=A), side — только `x1 += t` (y1=B). Было: main `x1=A+t, y1=tm+t`, side `x1=ts+t, y1=B+t` — наезд 1.9 см на соседа. Масштаб выделения 1.012 убран (перекрывал соседей) |
| P54-VERIFY | Проверка | **DONE** | `threeAdapter.test.ts` 29 PASS (selection-боксы wc1: main 90×36.9, side 36.9×90), `axonometric.test.ts` 62 PASS, полный `vitest` **157/1696 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP selected corner :3000; сервер перезапущен |
| P55-SELECT-2 | Без мерцания выделения | **DONE** | selection-меш для выделенного модуля увеличен на 0.04 см наружу: полупрозрачный тинт больше не копланарен с гранью корпуса/фасада (z-fighting → мерцание). Хит-бокс/рамка остаются по корпусу + фасаду |
| P55-SNAPSHOT | Снапшот для владельца | **DONE** | CDP-снапшот `selected-corner.png` (wood-facade) сохранён в `/private/var/folders/7d/hwtz7gkj0zd8hvgm3v59hdq40000gn/T/opencode/`; деревянная текстура фасада видна на дверях, светлая полоса сверху — стена/потолок, не корпус |
| P55-VERIFY | Проверка | **DONE** | `vitest` **157/1696 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP selected corner :3000; сервер перезапущен |
| P56-EDGE-FLUSH | Торец фасада виден и в цвет фасада | **DONE** | 3D-inset панели 0.05→0 (фасад вровень с корпусом, верхний торец не закрыт крышкой корпуса сверху); материал `edge` — `facadeColorBase` без затемнения 0.92 → торец ровно в цвет фасада. Снапшот `blue-edge-after.png`: переход белая крышка → синий торец → синий фасад |
| P56-VERIFY | Проверка | **DONE** | `vitest` **157/1696 PASS**, `tsc --noEmit` PASS, `eslint .` PASS (unused `darkenHex` удалён), `next build` PASS; CDP blue corner top :3000; сервер перезапущен |
| P57-CORNER-L | Крышка/дно угла не z-fight'ят с торцом фасада | **DONE** | L-полигон дна/крышки в `threeAdapter` строился из **удлинённых selection-боксов** (`y1+t`, `x1+t`) и заходил под фасад → z-fighting с верхней/нижней гранью двери (древесина мерцала поверх синего). Теперь L строится по реальным торцам корпуса (`y1−t`, `x1−t`) и отступает на 0.01 см от плоскостей фасада |
| P57-VERIFY | Проверка | **DONE** | `threeAdapter.test.ts` 30 PASS (L не заходит в зону фасада: x>ts ⇒ y≤tm, y>tm ⇒ x≤ts), полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP blue+wood body top :3000 — древесная крышка → синий торец → синий фасад, без мерцания; сервер перезапущен |
| P58-BODY-INSET | Боковины/крышка/дно не z-fight'ят с рёбрами фасада | **DONE** | `insetBodyFace` в `threeAdapter`: `bodyTop` −0.05 по Z, `bodyBottom` +0.05 по Z, `bodySide` — на 0.05 внутрь к центру ближайшего бокса. Плоскости корпуса больше не копланарны с рёбрами двери → торец фасада впереди, без мерцания и перекрытия деревом |
| P58-VERIFY | Проверка | **DONE** | L-отступ увеличен 0.01→0.05; полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP wall B :3000 — синий торец двери перед деревянной торцевой панелью, без z-fighting; сервер перезапущен |
| P59-PERIMETER | Корпус угла меньше фасада по периметру | **DONE** | для `corner`/`wallCorner` корпус утапливается на `panelThicknessCm` по периметру: `bodyTop`/`bodyBottom`/`bodySide` — на толщину фасада внутрь; L-полигон крышки/дна — `z1−t`/`z0+t` и по внешнему периметру (лево/назад/право/перед side) на `t`; внутренний стык и фасадная плоскость не тронуты. Швы угла перенесены на утопленные кромки (`A−t`, `B−t`, `z1−t`/`z0+t`) |
| P59-VERIFY | Проверка | **DONE** | `threeAdapter.test.ts` 30 PASS (L не заходит под фасад), `axonometric.test.ts` 62 PASS, полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP top/front :3000 — фасад перекрывает корпус по периметру, без мерцания; сервер перезапущен |
| P60-CORNER-REGULAR | Верхний угол строится как обычный «Верх» | **DONE** | `wallCorner` разобран: обе ноги L идут через `addModuleFaces` с полем `type: "wall"` — стандартные зазоры `FACADE_EDGE_GAP`/`NEIGHBOR`, панели, ручки, `bodyEdgeFrame`, швы и reveal, как у обычного модуля. Убран bespoke-код угла (крошка/дно/боковины/панели/ручки/швы/возвраты). `addModuleFaces` получил флаг `pushModule` — угла сохранён один selection-запись с двумя боксами. В `threeAdapter` убран skip `bodyTop/bodyBottom` для угла и L-полигон; индивидуальные грани инсетятся на `panelThicknessCm` |
| P60-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 62 PASS (фасады угла — стандартный зазор `FACADE_EDGE_GAP`), `threeAdapter.test.ts` 30 PASS, полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP front/top :3000 — угол выглядит как обычный «Верх»; сервер перезапущен |
| P61-CORNER-NO-INSET | Угловой корпус не утоплен (как обычный модуль) | **DONE** | откат утопления корпуса угла на толщину фасада: `insetBodyFace` для corner снова использует `BODY_INSET` (0.05 см), как у обычного модуля. Утопление на 1.9 см давало «странную фигуру» (корпус меньше фасада, ступеньки по периметру). Восстановлен внутренний шов main/side по верху и низу (`y=tm`) |
| P61-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 62 PASS, `threeAdapter.test.ts` 30 PASS, полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP front/top :3000 — корпус угла полноразмерный, без ступенек; сервер перезапущен |
| P62-LED-FIX | Лед-лента как светильник, свет вниз, без «прямых» теней | **DONE** | `materialKey("ledProfile")` → отдельная группа `ledProfile` (алюминий #c9cdd0), а не `metal` — профиль больше не кастит прямоугольные тени; светильник — `spotLight` с целью на 45 см ниже (свет вниз, не в стороны); `surface.protrudeCm` 0.6→1.1 мм, плафон виден снизу/с фасада; тест позиции света/пятна сохранён (середина глубины) |
| P62-VERIFY | Проверка | **DONE** | `axonometric.test.ts` 62 PASS, `threeAdapter.test.ts` 30 PASS, полный `vitest` **157/1697 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 — светящаяся полоса под шкафом видна, столешница освещена без прямоугольных теней от профиля; сервер перезапущен |
