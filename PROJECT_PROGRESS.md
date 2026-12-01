# PROJECT_PROGRESS

## Stage 10 / Block 4 — COMPOSITION → ENGINE INTEGRATION DESIGN (2026-11-16)

**Status: DONE (только исследование и дизайн; код не изменялся).**

Создан `docs/CALCULATION_ADMIN/COMPOSITION_ENGINE_INTEGRATION_DESIGN.md` (17 разделов).

### Фактические выводы (подтверждены кодом)

- Engine composition не читает (`engine.ts` — 0 упоминаний; purity-тест запрещает admin/server-импорты); `CalculationInputs` замкнут whitelist'ом (`contract.ts:890`).
- Composition подключена **только preflight-гейтом** (`data-resolver.ts:1360–1415`); `quantityRef`/`condition` валидируются (`composition.ts:838–880`), но **не исполняются** — потребителя нет.
- Нормы: формулы в коде; нормы петель шкафа — из `rulesSnapshot` (fail-closed, `engine.ts:953`); параметры — из immutable manifest; `MODULE_COMPOSITION` — read-model для seed, в расчёт не входит.
- Данные: 200 проектов, 0 `rulesSnapshotId`, 0 `compositionVersionId` → все legacy; расчёт по правилам Q7-11 уже заблокирован.
- Рекомендован **вариант B**: новый `src/lib/server/composition-resolver.ts` (quantityRef → rules/code/fixed; condition → whitelist-evaluator; тарифы → тот же `PriceSnapshot`), trace — read-only в Inspector; **totals всегда от Engine**; вариант «composition в `CalculationInputs`/меняет количества» вынесен в отдельный ADR (требует правки контракта ADR-06 + `calcVersion`).

### Проверки

| Команда | Результат |
|---|---|
| Архитектурные проверки (grep/read по целевым файлам, `data/projects.json`) | выполнены; ссылки в документе сверены |
| Тесты / typecheck / lint / build | **не запускались** — код не изменялся (запуск разрешён только для подтверждения вывода; все выводы подтверждены чтением кода) |

**Следующий шаг:** решения владельца В-1…В-7 (§16 дизайна) → этап E1.

---

## Stage 10 / Block 3 — COMPOSITION REMEDIATION Q1–Q8 (2026-11-16)

**Status: 35 FIXED / 0 PARTIAL / 0 NOT REPRODUCED / 0 BLOCKED.**

### Verification

| Command | Result |
|---|---|
| targeted composition tests | 3 files / 28 tests **PASS** (composition + resolver + benchmark) |
| `npx vitest run` | 119 files / 1235 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** |

### Implemented

- full-version validation before write; duplicate line IDs impossible;
- contentHash verification on read/validation/preflight/journal/transition;
- Q1: snapshot-aware rules, project/composition pair check, independent versions;
- Q2: preliminary lines block publication; Q3: controlled owner confirmation;
- Q4: CatalogItem/PriceItem/PricingVersion pins in contentHash;
- Q5: Production Gate separate from published, production DataResolver gate;
- Q6: no priceRole; configurable slot cannot have one explicit price;
- Q7: `ADR-08-COMPOSITION-VERSIONING.md`;
- Q8: conditional/code refs validated against registry;
- per-record collection reading; migration.skipped persisted;
- transition journal/recovery; UI dirty-state/confirmation/status.

### Residual

- CM-A21 FIXED: create/update/delete/confirm/approve use the shared operation journal + recovery; publication/transition journals remain.
- CM-A33 FIXED: benchmark at 100/500/1000 — 1000 versions: list 18.7 ms, get 19.1 ms, board 77.9 ms; no optimization required.
- OIDC E2E: disposable Keycloak + isolated DB + Chrome; all Composition checks passed. Existing unrelated public configurator price-text checks fail (2) and one editor marker check was false-negative; see remediation report.
- Engine/component trace remains out of scope by ADR.

---

## Stage 10 / Block 2 — COMPOSITION MANAGEMENT (2026-11-13)

**Status: DONE (managed composition) / PARTIAL (Engine integration) / BLOCKED (component trace).**

### Verification

| Command | Result |
|---|---|
| targeted composition tests | 2 files / 16 tests **PASS** |
| `npx vitest run` | 118 files / 1223 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** (composition API/UI routes собраны) |

### Built

- `CompositionVersion` (`composition-versions.json`): draft/published/superseded, immutable published, `version`/`expectedVersion`, `contentHash`, `rulesSnapshotId?`, audit.
- `CompositionLine`: componentCatalog/componentId, priceItemId, relation/alternativeGroup, quantityRef (`code|managed_rule|fixed`), condition, source/sourceRef, sortOrder; суммы не хранятся.
- Publication journal + recovery (`composition-journal.ts`, startup `instrumentation.ts`); expectedVersion, audit, delete protection.
- Deterministic seed `composition-seed.ts` из `MODULE_COMPOSITION` (draft, preliminary, idempotent, без фиктивных строк).
- API `/api/admin/compositions/**` и project composition-transition; RBAC `catalog.write`/`price.publish`/`recalc.run`.
- UI `/admin/modules`, `/admin/modules/[type]`: draft-редактор, validate, publish, history, seed actions.
- `StoredProject.compositionVersionId?` (optional; schemaVersion не повышен), pin UI в Inspector, audit `project.composition_transition`.
- `DataResolver` preflight для закреплённой published-версии: покрытие типов, наличие тарифов в PriceSnapshot; без pin расчёт не блокируется.

### Explicit limitations

- Engine/формулы/суммы не изменены; состав не управляет количествами. Component-level trace (`CalculationBreakdown`) **не реализован** — требуется отдельное ADR/контрактное изменение.
- `usedPriceItems` не заполняется.
- Новые CatalogItem kinds фурнитуры не добавлялись (нет подтверждённых данных).
- Состав шкафа не создавался (шкаф — конфигурация).
- Браузерный E2E под реальной OIDC-сессией не выполнялся.

---

## Stage 10 / Block 1 — CALCULATION ADMIN: CATALOGS, DATA SOURCES, INSPECTOR (2026-11-13)

**Status: DONE (read-only UI + read-model).**

### Verification

| Command | Result |
|---|---|
| targeted vitest (catalog-model, data-sources, inspector, navigation, admin-pages integration) | 5 files / 25 tests **PASS** |
| `npx vitest run` | 116 files / 1207 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| `npm run build` | **PASS** (включая `/admin/materials`, `/admin/data-sources`, `/admin/calculations`, `/admin/calculations/[projectId]`, `/admin/modules/[type]`) |

### Built

- Группированная навигация A–K; новые разделы `/admin/materials`, `/admin/data-sources`, `/admin/calculations`, `/admin/calculations/[projectId]`.
- Read-model `catalog-model.ts`: 16 логических групп каталогов с покрытием CONFIRMED/PARTIAL/NOT_FOUND; 8 типов кухни + конфигурация шкафа; состав модуля с типом связи, условием, источником количества, PriceItem и ссылкой на реализацию.
- `data-sources.ts`: confirmed / preliminary / legacy / missing / conflict; конфликт «каталог → отсутствующий PriceItem»; проектные pins.
- `calculation-inspector.ts`: список проектов и карточка «проект → модули → строки → правила → версии». Явно показано, что сохранённый `PriceBreakdown` не содержит id строки/priceItemId/нормы количества.
- Обзор: реальные счётчики каталогов/модулей/норм/версий и битых ссылок.
- Каталоги: логические группы + резолв priceRefs в PriceItem/сумму опубликованного снимка + связанные Managed Rules.
- Версии: раздельные блоки PricingVersion, RulesSnapshot, publication journal, project transitions, audit.
- Диагностика: отсутствующие тарифы, preliminary, битые ссылки, проблемы состава.

### Explicit limitations

- Component-level runtime trace (количество + цена + правило на строку) не реализована: контракт `PriceBreakdown` этого не хранит. Требуется отдельное архитектурное решение.
- BOM/раскрой, плотность материалов, отдельные справочники кромки/петель/направляющих/крепежа отсутствуют в фактической модели; фиктивные коллекции не создавались.
- Новые API и мутации не добавлялись; production gate/RBAC/CSRF/rate-limit не изменялись; production DB/seed не затрагивались.

---

## Stage 9 / Block 1 — CALCULATION AUDIT & TEST COVERAGE BASELINE (2026-11-12)

**Status: DONE (diagnostic block; no fixes performed, as required).**

### Verification (this block, after all experiments)

| Command | Result |
|---|---|
| `npx vitest run` | 94 files / 948 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |

### Task results

| ID | Task | Result |
|---|---|---|
| S9-B1-01 | Инвентаризация расчётного ядра | **DONE.** 37 core modules, 11 279 prod. lines, 126 exported functions; 103 formulas/algorithms catalogued with evidence status. Entry points: legacy `pricing.ts` and runtime `engine.ts`, sharing `facade-geometry/sink/wardrobe-*`. |
| S9-B1-02 | Коммерческие расчёты | **DONE.** 34 commercial formulas (`F-PR-*`) traced from config → Engine → PriceItem/PricingVersion/Snapshot → PriceBreakdown → PriceHistory. 7 dead/unused commercial rules confirmed (`bodyFactor` + 4 inert rates + dead PSU margin + unasserted `formatRange`). |
| S9-B1-03 | Геометрические алгоритмы | **DONE.** 54 geometry/layout formulas (`F-GK/F-GW/F-SK/F-SL` + `F-CV`); shared by price and 2D scenes. `WardrobeScene` has no render test; `KitchenScene` render test asserts only 3 labels. |
| S9-B1-04 | Реальное покрытие | **DONE with a documented limitation.** No coverage provider (`@vitest/coverage-v8`, istanbul, c8) is installed and installing is forbidden → Statements/Branches/Functions/Lines **н/д**. Reported explicitly-labelled static proxies: direct 78/126 (61.9 %), reachable 117/126 (92.9 %), untested 9/126. |
| S9-B1-05 | Качество тестов | **DONE.** 699 tests across configurator/content/admin: 683 exact-value (97.7 %), 9 relational-only, 7 presence-only. 0 snapshots, 0 skipped, 0 mocks in the calculation core. 1 test with zero assertions (`regen-golden-tmp.test.ts`). |
| S9-B1-06 | Независимая проверка + mutation | **DONE.** Oracle catalogue built (§9 of the audit). 22 manual mutants over 18 critical functions: **17 killed / 5 survived = 77.3 %**; every mutant byte-verified restored (`restored-OK` × 22). |
| S9-B1-07 | `FORMULA_AND_ALGORITHM_CATALOG.md` | **DONE** — 103 rows, 10 marked `REQUIRES_DOMAIN_CONFIRMATION`. |
| S9-B1-08 | `TEST_COVERAGE_AUDIT.md` | **DONE** — 12 sections + prioritised Test Gap list (3 CRITICAL / 4 HIGH / 8 MEDIUM / 4 LOW). |
| S9-B1-09 | Финальная верификация | **DONE** (see table above). |

### Key findings (evidence-backed)

1. **TG-C1 (CRITICAL)** — the Engine's complexity cap `min(1.12, …)` is untested: removing it changed no test result (mutant M3). Max valid kitchen = 25 modules → up to +28 % on the subtotal.
2. **TG-C2 (CRITICAL)** — the promo `minSubtotal` gate is untested in both paths (mutant M12 survived).
3. **TG-H1 (HIGH)** — `engine.ts` keeps private copies of the supports and lighting computations; their run-splitting and leg-count-clamp branches are unexercised (mutants M17, M18 survived).
4. **TG-H2 (HIGH)** — no negative test for the Engine's `fail()` guards on missing/duplicate `PriceItem`, missing role, duplicate signed adjustment, invalid `rules.rounding`.
5. **TG-H3 (HIGH)** — 66 validation issue sites vs 18 dedicated tests, no rule↔test mapping.
6. **Geometry is the strongest area** — 7/7 geometry mutants killed, hand-computed independent oracles in `facade-geometry.test`, `geometry-ranges.test`, `facade-depth.test`.
7. **Golden expected values are Engine snapshots** (audit U-1) — regression evidence, not an independent financial baseline.

### Explicitly NOT done (per constraints)

No formula, geometry, tariff, `calcVersion`/`schemaVersion`, storage structure or UI change; no Git operations; no dependency installation; no existing test deleted or rewritten; no expected value adjusted to match the Engine.

---

## Stage 9 / Block 2 — SINGLE SOURCE OF TRUTH AUDIT (2026-11-12)

**Status: DONE (diagnostic block; no production code changed, as required).**

### Verification (this block, after all work)

| Command | Result |
|---|---|
| `npx vitest run` | 94 files / 948 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |

### Task results

| ID | Task | Result |
|---|---|---|
| S9-B2-01 | Область A (кухня) | **DONE.** 6 подобластей проверены; источники параметров/тарифов/геометрии/supports/lighting/валидации установлены, все пути стоимости сходятся в один `data-resolver → calculateBreakdown`. |
| S9-B2-02 | Область B (шкаф) | **DONE.** Та же структура источников; в матрице расхождений нет (11+ конфигов + 8 golden). |
| S9-B2-03 | Область C (общая инфраструктура) | **DONE.** 11 семейств источников: PriceItem/PricingVersion, PriceSnapshot, AdminParameter (не участвует в runtime), округление/правила, промокоды, RecalculationBatch/worker, calcVersion/priceVersion, API. Исторические снимки отделены от опасного дублирования. |
| S9-B2-04 | Карта потребителей | **DONE.** 18 production-потребителей: все 13 точек получения цены — через engine; 3 UI-компонента читают content напрямую (отображение); 22 тестовых файла используют legacy как оракул. |
| S9-B2-05 | Параллельные реализации | **DONE.** 2 полные ветви (`pricing.ts` legacy ↔ `engine.ts` runtime) + приватные copies `supportPlanned`/`lightingPlanned` + общий геослой. Временный parity-харнесс (вне репозитория): **53 конфига → 48 equal / 5 mismatch / 0 engine errors**; харнесс удалён. |
| S9-B2-06 | Реестр дублирования/расхождения | **DONE.** D-1…D-11; **доказанное расхождение D1**: при нулевом метраже LED-ленты (кухня без верхнего ряда) engine начисляет БП+управление (1730 ₽), legacy — нет; итог 118000 ↔ 119700 (percent-промо усиливает до 148900 ↔ 150500). |
| S9-B2-07 | Канонические источники/неопределённости | **DONE.** 7 подтверждены (snapshot, общий геослой, parameter-registry, validation, versions, rules); 5 вопросов `REQUIRES_DOMAIN_CONFIRMATION`. |
| S9-B2-08 | `SINGLE_SOURCE_OF_TRUTH_AUDIT.md` | **DONE** — 10 разделов + приоритетный реестр (CRITICAL 0 / HIGH 5 / MEDIUM 4 / LOW 3). |
| S9-B2-09 | Финальная верификация | **DONE** (см. таблицу выше). |

### Key findings (evidence-backed)

1. **CRITICAL = 0** — второй коммерческий production-путь не найден: все серверные/клиентские точки получения цены идут через один `data-resolver → calculateBreakdown`.
2. **HIGH D-1/D-2** — legacy `pricing.ts` и runtime `engine.ts` — полные параллельные ветви; 48/53 совпали, но 5 конфигов разошлись (D1), а legacy остаётся оракулом для 22 тестовых файлов.
3. **HIGH D-3/D-4** — `engine.ts` содержит приватные копии supports/lighting; lighting-копия уже доказанно расходится с `lighting.ts` (D1), supports-слабо закреплён тестами (M17).
4. **HIGH D-5** — два независимых списка промокодов: content (сайт) и опубликованная версия (engine).
5. **MEDIUM** — UI-подсказки ставок из content; SINK_RULES ↔ parameter-registry (паритет закреплён тестом); `PRICING.rounding/minOrder` ↔ `priceSnapshot.rules`; ~11 мелких дублей helper-ов.
6. **Исторические копии** (`StoredProject.price`, `priceHistory`, per-request snapshot, история версий) — обоснованы, дублированием не считаются.

### Explicitly NOT done (per constraints)

Production code, formulas, Store/Admin/API, storage schemas, versions and UI unchanged; no dependencies installed; no Git operations; no existing tests removed/rewritten; no fixes applied to the found divergences; full Block 1 re-audit not repeated. Temp parity harness kept outside the repository (`$TMPDIR/stage9/`).

---

## Previously completed (Stage 8 and earlier)

- Stage 8: 93 test files / 945 tests PASS, typecheck and lint PASS.
- See `docs/CALCULATION_ADMIN/*` and `CALCULATION_ADMIN_IMPLEMENTATION_PLAN.md`.

---

## Stage 9 / Block 3 — CRITICAL CALCULATION TEST CLOSURE (2026-09-12)

**Статус: COMPLETE** (TG-C3 на этом этапе был BLOCKED — закрыт позже в Block 4 после решения владельца: см. ниже, «TG-C3 DONE»).

- Закрыты: TG-C1, TG-C2, TG-H1, TG-H2, TG-H3 (существенные ветки), TG-H4. TG-C3 — `it.todo` + точный вопрос владельцу (U-2).
- LED (DOMAIN_CONFIRMED): 8 тестов в `led-domain.test.ts` — 5 PASS (полный комплект, выключенное состояние, UI-доступность при наличии верхнего ряда), 3 `it.fails` фиксируют нарушения R1 (переключатель не блокируется), R2 (Engine начисляет PSU+control = 1730 ₽ при нулевом метраже, D1), R6 (нет автогашения при удалении последнего верхнего модуля). UI и ядро проверены раздельно.
- Добавлено 42 тестовые записи в 3 файлах (`engine-rule-gaps`, `validation-rule-gaps`, `led-domain`); ожидалось 948 PASS → **986 passed + 3 expected fail + 1 todo = 990** (97 файлов), typecheck PASS, lint PASS.
- Production-код не изменялся; зависимости не устанавливались; Git-операций не было; существующие тесты не трогались.
- Источники ожидаемых значений: опубликованные правила price-2026.11.1, каталог формул (F-PR-17/19/20, F-SL-01/02/04/05/06, F-CT-06, F-VD-01), parameter manifest, правила LED владельца. Legacy использован только в TG-H4 как дополнительный источник.
- Требуют отдельного production-исправления (с разрешения владельца): D1/R2, R1, R6.

---

## Stage 9 / Block 4 — CRITICAL CALCULATION DEFECT FIXES (2026-09-12)

**Статус: COMPLETE** (A16-4 остановлен на исторических материалах — решение владельца).

- **R1 DONE** — `SharedPanels.tsx`: без верхних модулей переключатель `disabled`, показана подсказка «Чтобы включить подсветку, добавьте верхние модули.», кнопка питания и чипы настроек LED не рендерятся.
- **R2 DONE** — `engine.ts lightingPlanned`: при `lengthM = 0` возвращается нулевой комплект (лента, профиль, рассеиватель, торцевые, коннекторы, **БП, контроллер**, монтаж = 0; `psuW/psuCount = 0`). Начисление 1730 ₽ устранено.
- **R6 DONE** — `defaults.ts normalizeKitchen`: без верхних модулей `underCabinetLighting = false` (идемпотентно; автогашение срабатывает в `KitchenPanel` → `onChange(normalizeKitchen(next))`); **R7** — повторное добавление модулей подсветку не включает (новый тест).
- **TG-C3 DONE** — правило владельца: самостоятельная бутылочка (`type === "bottle"`, 150/200/300 мм) входит в столешницу, встроенный механизм (`sinkStorage[].bottle`) — нет. Исправлены обе ветви: `pricing.ts kitchenCountertopWidth` и inline-сумма `engine.ts`.
- **A16-4 DONE частично** — неизвестный id → `Legacy pricing: неизвестный …` (контролируемая ошибка) вместо молчаливого 0/1; `handle: "none"` (ставка 0 в каталоге) и исторические материалы фасада сохранены. Исторические материалы оставлены без изменений с примером риска (A17-2) — нужен владелец.
- Новых тестов: **+19 записей** (`countertop-bottle.test.ts` — 14, R7 — 1, TG-H4 — 3→6, `it.todo` TG-C3 → 2 теста). Итог: **98 файлов / 1009 passed**; typecheck PASS; lint PASS.
- Изменения golden-expected (A17-4) — арифметическое следствие правила: +0.2 м × 9 500 = +1 900 ₽ и +0.3 м × 9 500 = +2 850 ₽, проверено построчно.
- Production-код изменён в 4 файлах строго в scope; архитектура, шкаф, округление, minOrder, промокоды, UI вне R1 — не менялись. Документация обновлена (каталог §8, coverage §13, SSOT D1 → FIXED, backlog/progress/audit).


---

## Stage 9 / Block 5 — OWNER DECISION PREPARATION (2026-09-12)

**Статус: COMPLETE (диагностика).** Production-код, тесты, `golden.expected.ts`, БД и сохранённые проекты не изменялись; зависимости не устанавливались, Git-операций не было.

- **A17-2 — PREPARED.** Источники: `CA-515-04/05`, `CA-516-02/03`, `CALCULATOR_TECHNICAL_AUDIT.md:133,374–375`, `MATERIALS_AND_FACADES_AUDIT.md:62–64,112–114`, `CALCULATION_CORRECTNESS_AUDIT.md:168,179,186`, `import.ts LEGACY_IMPORT_EXCLUDED_IDS`, `import-legacy.test.ts`. Тарифы 11 800/14 400/18 600 ₽/м² задокументированы, но не подтверждены владельцем; `LEGACY_FACADE_MATERIALS` тарифа не содержит → 0 ₽. Пересчёт заблокирован (C) и выдача по снимку (D) уже реализованы; production-вызовов legacy-расчёта нет → денежного влияния сейчас нет. Рекомендация: C+D, B — после подтверждения. Тесты: 9 файлов используют legacy-материалы; в текущих golden их нет.
- **A17-4 — VERIFIED, расхождений нет.** Ручной расчёт по опубликованным правилам (fixtures + `PRICING` + `COUNTERTOPS.ldsp_hpl = 9500`): promo-complexity 2.40→2.60 м (+1 900 ₽) → Σ 281 593 → ×1.12 = 315 384.16 → round100 = 315 400 → DEMO10 10 % = 31 540 → cap 30 000 → **285 400** (Δ +2 100 ₽ = 2 128 − 28 из-за разницы эффектов округления); min-order 0.00→0.30 м (+2 850 ₽) → raw 36 509 → 39 359 → round100 39 400 → пол 45 000 → **45 000 без изменений**. Все 12 показателей совпали с `golden.expected.ts`. Оговорка: ±2 ₽ округление строк — проверено на устойчивость.
- **A17-3 — PREPARED.** Объявлен в `content/catalog.ts:541`; 0 ссылок в коде/тестах; `dependency-map.ts:405` → `NOT_USED`; в `parameter-registry.ts` (опубликованные параметры) отсутствует; признака «готовая/изготавливаемая» в `CountertopOption`/Admin/UI нет. Фактически: минимальная длина не применяется, стоимость = длина × тариф; на сохранённые проекты не влияет (константа контента). Рекомендация: оставить `status=dead` (OI-011), не подключать, не удалять до решения (OI-054).
- Документ: `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK5.md` (факты, источники, неизвестные, варианты A–D, рекомендации, 9 точных вопросов владельцу).

---

## Stage 9 / Block 6 — OWNER DECISIONS INTEGRATION & NEXT BLOCK SELECTION (2026-09-12)

**Режим:** документация + проверка согласованности + планирование. Production-код, тесты и `golden.expected.ts` **не изменялись**.

**Зафиксированные решения (окончательные):**
- **A17-2 / A16-4 — OWNER CONFIRMED:** исторические тарифы `veneer 11 800`, `glass 14 400`, `solid 18 600 ₽/м²`. Подтверждение ≠ разрешение использовать материалы в новых проектах или автоматически пересчитывать старые проекты. Политика старых проектов: только чтение, исторический `PriceSnapshot` сохраняется, перерасчёт запрещён, сохранённая конфигурация и историческая стоимость не изменяются. Зафиксировано в `OWNER_DECISIONS_STAGE9_BLOCK5.md` §1.6.
- **A17-3 — OWNER CONFIRMED / RESOLVED:** `minCountertopMeters = 0.8` не применяется, не используется в ориентировочном калькуляторе, минимальная оплачиваемая длина не вводится, параметр не удаляется без отдельного согласования. Зафиксировано в §3.8.
- **A17-4 — без изменений:** независимая проверка Block 5, расхождений нет; решение владельца не запрашивалось.

**Проверка согласованности (5 вопросов):** 1 — read-only ✓; 2 — исторический snapshot сохраняется ✓; 3 — обхода запрета пересчёта нет ✓; 4 — для новых проектов ✓, **но найден пробел A18-1** (`create`/`preview` и лиды не проверяют материал фасада); 5 — `minCountertopMeters` не применяется ✓. Детали: `PROJECT_AUDIT.md` A18.

**Новая запись:** **A18-1** (без исправления кода, требуется отдельное разрешение на production-изменение).

**Следующий блок предложен** по приоритету 2 (проверка корректности коммерческих правил): Block 7 — TG-M1 (фиксированный промокод `DEMO5000`, матрица ворот F-PR-19/20) + TG-M7 (мёртвые коммерческие правила как инертные) + независимая ручная проверка шкафных golden-сценариев (приоритет 3). Не требует решений владельца, production-изменений и UI-работ.

---

## Stage 9 / Block 7A — A18-1 LEGACY FACADE GUARD CLOSURE (2026-09-12)

**Статус: COMPLETE.** Изменён production-код строго в объёме A18-1 (разрешение владельца) + тесты.

- **Единый контракт:** `src/lib/configurator/materials.ts` → `LEGACY_FACADE_BLOCK_MESSAGE` + `legacyFacadeBlockIssue()`; одно сообщение во всех точках отказа, коды ошибок слоёв не менялись.
- **`data-resolver.ts`:** guard распространён со `recalculate` на **все** операции (`create`/`preview`/`recalculate`) — отказ до сборки входов: исторический `PriceItem` не читается, материал не подменяется.
- **`leads.ts`:** исторический материал → `{ok:false}` до расчёта, лид не записывается; `/api/leads` → 422.
- **`projects.ts`:** 4 существующих guard-а переведены на общий текст (поведение/коды не менялись).
- **`validation.ts` НЕ менялся** намеренно: `getProject` использует `validateConfig` при чтении, повышение severity заблокировало бы просмотр старых проектов (требование «read-only не ломать»).
- **Тесты:** новый `src/lib/server/legacy-facade-guard.test.ts` — **18** тестов по всем 10 пунктам приёмки (create/preview ×3 материала, API 422, лиды ×3 + API 422, разрешённые материалы считаются, все обходы, чтение старого проекта, неизменность snapshot, запрет save/recalculate).
- **Дополнительно закрыт последний обход:** guard добавлен в `calculatePriceFromInputs` (последний шлюз перед Engine) — итого **8** защищённых входных точек, включая прямой вызов сервиса с вручную собраным `CalculationRequest`.
- **Итог:** 98 → **99 файлов**, 1009 → **1027 тестов PASS** (1009 + 18); typecheck PASS; lint PASS. `golden.expected.ts`, UI, миграции, production DB, U-3/U-4/U-5, D-5/D-6 и коммерческий Block 7 не затрагивались.
- Документация: `FORMULA_AND_ALGORITHM_CATALOG.md` §9 (контракт + входные точки), `PROJECT_AUDIT.md` A18-1 закрыт, `PROJECT_BACKLOG.md` A18-1 → DONE.

---

## Stage 9 / Block 7A.2 — Q-A17-2.3 LEGACY PRICING FAIL-CLOSED (2026-09-12)

**Статус: COMPLETE.** Изменён 1 production-файл строго в объёме Q-A17-2.3.

- **Использование Legacy pricing (установлено):** вне тестов модуль импортируется только в `validation.ts` и только геометрическими helper; вызовов `calculateKitchenPrice`/`calculateWardrobePrice`/`calculatePrice` вне тестов **нет**; реэкспортов/динамических импортов нет; `src/lib/admin/pricing.ts` — другой модуль; `engine.ts` pricing не импортирует (runtime-путь не затронут). **Production-вызовов legacy-расчёта нет.**
- **Изменение:** `pricing.ts facadeRate` — материал без действующего тарифа (`veneer`/`glass`/`solid`) → ошибка `Legacy pricing: нет действующего тарифа для facadeMaterial "<id>"; расчёт фасадов невозможен` вместо 0 ₽; исторический тариф не подставляется; фасады не пропускаются. Неизвестный id → прежняя ошибка; `handle: "none"` и действующие материалы — без изменений.
- **Тесты:** +4 (3 исторических материала + позитивный контроль действующих) в `validation-rule-gaps.test.ts` (TG-H4 → 9 тестов) и +1 в `legacy-facade-guard.test.ts` (чтение старого проекта не зависит от legacy pricing, `PriceSnapshot` без изменений).
- **Итог:** 1027 → **1031 тест PASS** (99 файлов); typecheck PASS; lint PASS. `golden.expected.ts`, Engine, A18-1, UI, тарифы, миграции не менялись.

---

## Stage 9 / Block 7 — COMMERCIAL RULES VERIFICATION (2026-09-12)

**Статус: COMPLETE.** Production-код и `golden.expected.ts` не изменялись; добавлены 3 тестовых файла.

- **TG-M1 (11 тестов):** матрица правил промокодов на runtime Engine — 5 ворот F-PR-19 (неизвестный, неактивный, чужая категория, ниже порога, ровно на пороге), percent, **fixed (`DEMO5000` — ветка выполняется впервые)**, cap 30 000 ₽ (uncapped 31 500), скидка больше заказа → итог 0, округление 100 ₽, последовательность minOrder → ворота → скидка → округление (raw 39 359 → 45 000 → скидка 4 500 → 40 500). Противоречий в правилах не обнаружено.
- **TG-M7 (17 тестов):** `wardrobe.bodyFactor`, `kitchen.countertopDepthAllowance/underCabinetLightPerMeter/sinkPartition/plinthPerMeter` инертны для Engine: идентификаторов в `engine.ts` нет, 4 kitchen-поля не попадают в `snapshot`/`rules`, мутация значений не меняет breakdown; контроль чувствительности (мутация живого PriceItem) результат меняет. Уточнение: `PRICING.wardrobe.plinthPerMeter` — отдельный **живой** тариф (в §4 не входит).
- **Wardrobe golden (6 тестов):** `wardrobe-default` — Σ 128 287 → 128 300 → **128 300**; `wardrobe-custom-promo` — Σ 154 454 → 154 500 → WARDROBE7 7 % = 10 815 ≤ 18 000 → **10 800** → **143 700**. Компоненты Engine ↔ legacy совпали, тарифы snapshot ↔ content совпали, расхождений с golden **нет**.
- **Итог:** 99 → **102 файла**, 1031 → **1065 тестов PASS**; typecheck PASS; lint PASS.

---

## Stage 9 / Block 8 — OWNER DECISION PREPARATION (2026-11-13)

**Статус: COMPLETE.** Только документация; production-код, тесты и `golden.expected.ts` не изменялись.

- **Создан** `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK8.md` — пять самостоятельных разделов (U-3, U-4, U-5, D-5, D-6), каждый: текущее состояние / подтверждение / проблема / варианты / последствия / рекомендация / вопрос владельцу; статусы VERIFIED / ASSUMPTION / UNKNOWN разделены; сводная таблица готовности (§6).
- **U-3 (шкаф):** текущая формула `bodyCost = Σ площадь деталей × тариф` подтверждена probe-тестом: валидные 1×120 vs 2×60 → корпус 21 656 vs 28 907 ₽ (перегородка 1.3944 м² оплачивается: +7 251 ₽). Утверждения `CALCULATION_CORRECTNESS_AUDIT §4/§11` и `MATERIAL_CONSUMPTION_AUDIT §8` («формула ×1.15, перегородка не оплачивается, 1×120 ≡ 2×60») **на текущем коде не воспроизводятся** — помечены устаревшими (причина расхождения UNKNOWN: Git-история не использовалась).
- **U-4 (кухня):** формула `preset.basePrice + фронтальная площадь × тариф × max(0.5, глубина/60)` подтверждена по `engine.ts:741–743` / `pricing.ts:346–347`.
- **U-5 (сложность):** scope подтверждён — `factor` умножает всю сумму, включая столешницу/опоры/цоколь/LED; probe на кухне 13 модулей: вклад умножения опций ≈ **7 500 ₽** (360 400 vs 352 900); на golden promo-complexity ≈ **8 700 ₽**. Шкаф: `complexityFactor = 1` всегда.
- **D-5:** сайт читает `content:PROMOS` (`PromotionsSection.tsx:6,56`), Engine — `snapshot.promos` (`engine.ts:154`); равенство только от посева (`bootstrap.ts:596`, `import.ts:519`); риск R-3 после первого редактирования промокода в Admin.
- **D-6:** 6 точек числовых подсказок UI из `content/*` (SharedPanels:140/256/362/441/507; KitchenPanel:311); итоговые цены идут с сервера из snapshot — корректны; риск R-4 только для подсказок.
- **Временный probe-тест** (`src/lib/configurator/block8-probe.test.ts`) создавался для подтверждения U-3/U-5 и **удалён**; результаты зафиксированы в документе. Полный набор тестов не запускался (production-код и тесты не изменялись).
- **Изменённые файлы (4):** `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK8.md` (создан), `PROJECT_BACKLOG.md`, `PROJECT_PROGRESS.md`, `PROJECT_AUDIT.md` — только фиксация результата Block 8 и статусов пяти вопросов.
- **Не сделано (по ограничениям):** решения владельца не получены и не зафиксированы; U-3/U-4/U-5/D-5/D-6 остаются OPEN (готовы к решению); Q-A17-2.4 не затрагивался.

---

## ADR-07 — MANAGED ASSEMBLY RULES: SLICE 1 (2026-11-13)

**Статус: DONE (service layer, без HTTP и без интеграции в расчёт).** Реализован первый вертикальный срез по ADR-07 (утверждённые решения Q7-03/04/07/08а/10/11/13): контракт, draft-хранение, whitelist-валидация, публикация неизменяемого снимка, разрешение снимка (fail-closed).

### Что работает

- `src/lib/admin/managed-rules.ts` — zod-контракт `ManagedRule` (§9/Q7-13), условия по whitelist §10.1 (операторы, предметы, типы значений, глубина ≤ 2, ≤ 8 предикатов), `createManagedRule`/`updateManagedRule` (draft, `expectedVersion`, инкремент `version`, published → новая редакция), `publishRulesSnapshot` (полная копия содержимого, только `published` и `source≠preliminary`, монотонный `publishedSeq`), `resolveActiveRulesSnapshot`/`resolveRulesSnapshotById` (fail-closed: повреждённый/неразрешимый снимок → error, подстановка запрещена).
- `managed-rules.json`, `rules-snapshots.json` — новые коллекции Storage Adapter (пустые/отсутствующие коллекции безопасны).
- `contract.ts` — пятая группа `CalculationInputs.rulesSnapshot` (ADR-06 §5.3 addendum), рантайм-валидация: draft/preliminary/дубликаты/пустой снимок блокируются; `CALCULATION_LINE_IDS` вынесен в runtime-константу для проверки `line:*`.
- `audit.ts` — события `rule.create`, `rule.update`, `rule.publish`.
- Публикация снимка **не** запускает перерасчёт; `PricingVersion`, движок, формулы и DataResolver не изменялись.

### Проверки

| Command | Result |
|---|---|
| `npx vitest run` | 104 files / **1096 passed** |
| targeted (`managed-rules`, `contract-rules`, `contract`) | 39 passed |
| `npm run typecheck` | PASS |
| `npm run lint` (изменённые файлы) | PASS |

### Следующий срез (не начат)

Интеграция с `DataResolver`/`CalculationInputs`: разрешение активного снимка для create/preview и закреплённого `StoredProject.rulesSnapshotId` для recalculate, поведение при активации слоя (до первой публикации / legacy-проекты) — см. отчёт задания.

---

## ADR-07 — MANAGED ASSEMBLY RULES: SLICE 2 (2026-11-13)

**Статус: DONE (интеграция в DataResolver; HTTP/UI и операция перехода не реализованы).**

### Что реализовано

- **`StoredProject.rulesSnapshotId?: string`** — optional-метаданные-ссылка, `schemaVersion` не повышен (Q7-07).
- **DataResolver:** create/preview используют **активный опубликованный** снимок; recalculate — **только закреплённый** `project.rulesSnapshotId`; разрешённый снимок передаётся пятой группой `CalculationInputs.rulesSnapshot` (ADR-06 §5.3 addendum).
- **Fail-closed коды:** `RULES_SNAPSHOT_MISSING` (нет активного снимка / legacy-проект без привязки), `RULES_SNAPSHOT_UNKNOWN` (ссылка на несуществующий снимок), `RULES_SNAPSHOT_CORRUPT` (повреждённый файл / недопустимое содержимое). Подстановка пустого набора или актуального снимка запрещена.
- **Legacy (Q7-11):** новый расчёт блокируется, чтение сохранённых данных/истории не затрагивается; автоназначение отсутствует.
- **`saveProject`:** новый проект закрепляет снимок, фактически использованный при создании (не является миграцией legacy-проектов).
- **Снимок неизменяем:** правка исходного правила после публикации не меняет расчётные входы (проверено интеграционным тестом).
- **Операция перехода между снимками не реализована** (следующий этап Q7-11); автоматический/пакетный перерасчёт не вводился.

### Проверки

| Command | Result |
|---|---|
| `npx vitest run` | 104 files / **1103 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

### Интеграционные тесты (DataResolver)

Добавлены: create с активным снимком; create без опубликованного снимка; recalculate с закреплённым снимком; legacy без `rulesSnapshotId`; неизвестный снимок; повреждённый файл; изменение правила после публикации. Существующие тесты дополнены тестовой фикстурой опубликованного снимка (`src/lib/server/rules-test-fixture.ts`); production-сид не добавлялся.

### Эксплуатационное предусловие (следствие утверждённых Q7-02/Q7-11)

До появления **активного опубликованного** снимка правил новые расчёты (create/preview) fail-closed; существующие проекты без `rulesSnapshotId` не пересчитываются (чтение доступно). Это прямое следствие утверждённой rollout-семантики; production-наполнение правилами и операция перехода — отдельные этапы.

---

## ADR-07 — MANAGED ASSEMBLY RULES: CA-T-612 (2026-11-13)

**Статус: DONE.** Реализован контролируемый переход проекта на другой опубликованный `RulesSnapshot` (Q7-11); HTTP/UI не добавлялись.

### Что реализовано

- **`transitionProjectRulesSnapshot`** (`src/lib/admin/project-rules-transition.ts`):
  - вход: `projectId`, `targetRulesSnapshotId`, `expectedVersion`, `operationId`, actor;
  - preflight до записей: проект существует; снимок существует; опубликован (запись в `rules-snapshots.json`); структура валидна; нет draft/preliminary; ссылки `assigns` разрешимы;
  - optimistic locking: `expectedVersion = StoredProject.updatedAt` (отдельного revision-поля у проекта нет); при несовпадении — 409, проект и аудит не изменяются;
  - меняются только `rulesSnapshotId` и `updatedAt`; перерасчёт не запускается, `price/priceHistory/config/pins/version` не затрагиваются;
  - идемпотентность — по `operationId` в `AdminAuditLog.requestId` (существующий журнал); повтор возвращает исходный результат, другие параметры при том же ключе → 409; повтор на тот же снимок — no-op без записи аудита;
  - аудит `project.rules_transition` пишется до записи проекта внутри сериализованной операции: ошибка аудита → проект не изменён.

### Атомарность (ограничение хранилища)

Storage Adapter атомарен в пределах одной коллекции; межколлекционной транзакции нет. Порядок «аудит → запись проекта» гарантирует отсутствие закрепления без записи аудита; при сбое записи проекта после аудита журнал может содержать событие при неизменённом проекте (ошибка пробрасывается). Это документированное ограничение, транзакционность не заявляется.

### Проверки

| Command | Result |
|---|---|
| targeted (`project-rules-transition`) | 13 passed |
| `npx vitest run` | 105 files / **1116 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

---

## ADR-07 — LIFECYCLE PUBLICATION + TRANSITION REPLAY (2026-11-13)

**Статус: DONE (CA-T-610 lifecycle, CA-T-612 replay/audit).** ADR-07 переведён в APPROVED (D-1); зафиксированы D-1–D-6.

### Lifecycle (CA-T-610, D-2)

- Публикация снимка требует **явного непустого выбора** draft-правил (`id` + `expectedVersion`); авто-публикация всех draft запрещена; дубликаты/неизвестные/archived/устаревшие версии/`preliminary` отклоняются.
- Снимок содержит все опубликованные правила + выбранные draft; `contentHash` (canonical JSON) проверяется при разрешении → подмена = `RULES_SNAPSHOT_CORRUPT`.
- Опубликованная редакция **неизменяема**: `updateManagedRule` для published запрещён; изменение — только `createManagedRuleRevision` (новая запись draft, `version`+1, связь в `managed-rule-lineage.json`).
- При публикации новой редакции предыдущая опубликованная редакция линии → `archived` и в новый снимок не входит.
- Повтор идентичного содержимого возвращает существующий снимок (`replay`) без дубликата и повторного аудита; сбой между снимком и статусами восстанавливается повторным вызовом.

### Replay и аудит (CA-T-612, D-4)

- Replay по `operationId` возвращает **результат исходной операции** (`previousRulesSnapshotId`, `rulesSnapshotId`, `updatedAt`; `project: null`), а не текущее состояние; последующие переходы replay не меняют.
- Добавлен журнал намерения `rules-transition-journal.json`: аудит пишется после изменения проекта; при ошибке аудита — откат закрепления (без ложного `result=ok`); `recoverPendingRulesTransitions()` дописывает недостающий аудит или отбрасывает незавершённую запись.
- Конкурентные переходы: optimistic locking по `updatedAt`, ровно один успех.
- **Ограничение:** межколлекционной транзакции Storage Adapter нет — строгая атомарность не заявляется; NEW-N3 зарегистрирована отдельно.

### Проверки

| Command | Result |
|---|---|
| targeted (`managed-rules`, `project-rules-transition`) | **47 passed** |
| `npx vitest run` | **105 files / 1126 passed** |
| `npm run typecheck` | PASS (после правок) |
| `npm run lint` | PASS |

### Не начато (вне scope)

CA-T-613 (HTTP/UI), N1 (перенос норм + движок), N2 (инспектор), CA-T-511 (production provisioning), NEW-N3 (транзакция Storage Adapter).

---

## ADR-07 — CA-T-613: ADMIN API / UI (2026-11-13)

**Статус: DONE (кроме архивации draft — доменной операции нет).**

### API

- Read: `GET /api/admin/rules` (фильтры status/q), `GET /api/admin/rules/[id]` (+ редакции линии), `GET /api/admin/rules/snapshots`, `/snapshots/active`, `/snapshots/[id]`.
- Draft: `POST /api/admin/rules` (draft), `PATCH /api/admin/rules/[id]` (только draft), `POST /api/admin/rules/[id]/revision` (новая draft-редакция от published).
- Publication: `POST /api/admin/rules/publish` — явный `selection` (`id`+`expectedVersion`), `confirmed`, `expectedStateVersion`; production gate (`NODE_ENV=production` без `FORMAKUB_RULES_PUBLICATION_ENABLED=1` → отказ).
- Transition: `POST /api/admin/projects/[id]/rules-transition` — поверх `transitionProjectRulesSnapshot`, replay возвращается как `replay: true`.
- RBAC: read — любая админ-сессия; draft/revision — `catalog.write`; publish — `price.publish`; transition — `recalc.run`. Мутации — `guardAdminMutation` (same-origin + rate-limit 6/10 мин).

### UI

`/admin/rules` + навигация `06A`: список/поиск, карточка и редакции, создание/редактирование draft, новая редакция, выбор draft для публикации с подтверждением, просмотр снимков и active, переход проекта. Ошибки валидации/версий выводятся из ответов API.

### Проверки

| Command | Result |
|---|---|
| targeted API + UI helpers | **18 passed** (13 + 5) |
| `npx vitest run` | **107 files / 1144 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

### Ограничения

Архивация draft не реализована (нет операции в доменном слое). Production-публикация выключена до CA-T-511. NEW-N3 (транзакция), N1 (нормы), N2 (инспектор) не начаты.

---

## ADR-07 — NEW-N1: НОРМЫ 1.1/1.2 В MANAGED RULES + ENGINE (2026-11-13)

**Статус: DONE (с документированным остатком: кодовые константы только для legacy/validation).**

### Перенос

| Норма | Значения | Managed Rules |
|---|---|---|
| Полосы петель (1.1) | 8 диапазонов: (600мм,5кг,2), (900,8,2), (1300,12,3), (1600,15,4), (2000,19,4), (2200,22,5), (2400,27,5), (2700,35,6) | `rule-wardrobe-hinge-band-<n>-max-height/-max-mass/-count` (24 правила), `source=owner_confirmed` |
| Плотности фасадов (1.2) | 16мм → 11.5; 19мм → 14.8; 22мм → 16.8 кг/м² | `rule-wardrobe-facade-density-16/19/22` (3 правила), `source=owner_confirmed` |

### Engine

- `wardrobeHingeNormsFromRules(inputs.rulesSnapshot.rules)` — единственный источник норм в расчёте; проверяет полноту/типы/монотонность.
- `calculateWardrobeBreakdown` → при отсутствии/некорректности норм бросает `Engine input: rulesSnapshot: ...` (fail-closed); кодовый fallback в Engine отсутствует.
- `calcVersion` → `calc-2026.11.2`; добавлен manifest `calc-2026.11.2` с integrity.
- Дубли `AdminParameter` (`wardrobe.hingeBand.*`, `wardrobe.density*`) удалены.
- Константы `WARDROBE_HINGE_BANDS`/`WARDROBE_FACADE_DENSITY_KG_M2` остались только для legacy `pricing.ts` и предупреждения валидации (не Engine).

### Тесты

- Парсер: полный набор (parity с кодовыми значениями), отсутствие/неверный тип/немонотонность → `null`; изменённые значения меняют массу/количество.
- Engine: fail-closed без `rulesSnapshot`; изменение count-правил меняет итог и `wardrobe.fittings`.
- Resolver: active snapshot меняется, закреплённый snapshot проекта остаётся прежним.

### Проверки

| Command | Result |
|---|---|
| `npx vitest run` | **107 files / 1150 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

### Совместимость

Старые проекты без `rulesSnapshotId` остаются заблокированными для расчёта (Q7-11); проекты с pin используют закреплённый снимок; автоматического переключения/перерасчёта нет.

---

## ADR-07 — NEW-N2: ДИАГНОСТИКА MANAGED RULES (2026-11-13)

**Статус: DONE (read-only; полная трассировка не реализована — требует изменения контракта).**

### Диагностика проектов

`src/lib/admin/rules-diagnostics.ts`: статусы и причины — `legacy_no_snapshot`, `snapshot_unknown`, `snapshot_corrupt`, `snapshot_invalid`, `rules_invalid`, `required_rules_missing`, `ok`; показываются закреплённый и активный снимки, применённые правила, отсутствующие обязательные нормы, ошибки условий/ссылок.

### Диагностика правил

Снимок: структура/`contentHash`, правила (id, версия, статус, source, assigns), `line:<CalculationLineId>`, отсутствующие нормы 1.1/1.2, проекты, использующие снимок.

### API / UI (read-only)

- `GET /api/admin/rules/diagnostics/projects`
- `GET /api/admin/rules/diagnostics/projects/[id]`
- `GET /api/admin/rules/diagnostics/snapshots/[id]`
- UI `/admin/rules/diagnostics` + `/admin/rules/diagnostics/[projectId]`; ссылка из `/admin/rules`.
- Доступ: admin-сессия (`requireAdminApi`), без прав на мутации. Никаких публикаций/переключений/перерасчёта.

### Проверки

| Command | Result |
|---|---|
| targeted (service + API) | **15 passed** (10 + 5) |
| `npx vitest run` | **109 files / 1165 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

### NEW-N1 review (без изменений механизмов)

1. `source=owner_confirmed`: исходный код описывал нормы как предварительные до подтверждения паспортами; документ-подтверждение отсутствует. **Открытый вопрос владельцу** до production-наполнения.
2. `calculatePrice` в runtime не вызывается; `configurator/pricing.ts` используется только для kitchen-хелперов валидации; `wardrobeHingePlan(config)` с кодовыми default — validation и legacy pricing, не Engine. Кодовые константы не участвуют в расчётном пути.

---

## NEW-N4 — D-7–D-11: SEED, GATE, PUBLICATION JOURNAL (2026-11-13)

**Статус: DONE (техническая часть).** Production cutover не выполнялся.

- **D-7:** `managed-rules-seed.ts` + `POST /api/admin/rules/import` — 27 фиксированных id (Engine), только `draft`, идемпотентно, конфликт содержимого/статуса → ошибка без перезаписи; snapshot/active/проекты не меняются.
- **D-8:** seed `source=preliminary`; публикация preliminary запрещена; `owner_confirmed` — только после документального подтверждения владельцем. Диагностика показывает seed и публикуемость.
- **D-9:** `rules-publication-config.ts` — `FORMAKUB_ENV` (production marker), `FORMAKUB_RULES_PUBLICATION_ENABLED=1`, startup-проверка, блокировка противоречий/невалидных значений; `.env.example`/compose обновлены.
- **D-10:** `rules-publication-journal.ts` — journal фаз, audit с `requestId`, инвариант snapshot → audit, replay-проверка.
- **D-11:** recovery при старте (`instrumentation.ts`) и перед публикацией; без фонового процесса; конкурентное восстановление защищено claim/токеном.

### Проверки

| Command | Result |
|---|---|
| seed tests | 5 passed |
| gate tests | 6 passed |
| journal/recovery tests | 7 passed |
| `npx vitest run` | **112 files / 1185 passed** |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |

### Ограничения

- CA-T-511 не закрыт: требуется подтверждение 27 норм владельцем и production provisioning/backup/runbook execution; publication flag не включался.
- Межколлекционная атомарность не заявляется (NEW-N3).

---

## NEW-N4 — D-10 FINAL CLOSURE (2026-11-13)

**Статус: DONE.** Устранён последний путь публикации без publication journal.

- `publishRulesSnapshot` больше не имеет legacy-ветки без journal: `operationId` генерируется сервером (`rules-publish-*`), если не передан; journal создаётся всегда.
- Replay по существующему audit проверяет и при необходимости создаёт/завершает journal (инвариант snapshot → audit), не создавая новый snapshot/audit.
- Повтор без operationId или с тем же operationId использует завершённую публикацию по contentHash/selection; snapshot/audit не дублируются.
- Production callsites: только `POST /api/admin/rules/publish` (передаёт optional operationId) → сервис; иных production-вызовов нет.
- Обновлены ADR §11.10, спецификация, план (v1.06), этот отчёт.

### Проверки

| Command | Result |
|---|---|
| targeted (managed-rules + journal) | 37 + 8 passed |
| `npx vitest run` | 112 files / 1186 passed |
| typecheck / lint / build | PASS |

---

## Stage 10 / Block 4 — E1: базовый слой трассировки (2026-11-16)

**Status: DONE (реализация E1; E2–E5 не начаты).**

### Что реализовано

1. **`resolveCompositionPreflight` выделен** из инлайн-блока `data-resolver.ts` (прежние 57 строк → отдельная функция). Блокирующая семантика сохранена байт-в-байт: те же коды (`COMPOSITION_VERSION_UNKNOWN` / `COMPOSITION_VERSION_INVALID` / `COMPOSITION_VERSION_CORRUPT`), те же сообщения, тот же порядок; `if (issues.length > 0) return { ok: false, issues }` остался на месте.
2. **Типизированный handoff** `ResolvedCalculation.compositionPreflight?: CompositionPreflight` = `{ compositionVersionId, composition, warnings }`. `CalculationInputs` и `CalculationRequest` **не изменялись** (проверено тестом: у `request.inputs` нет `composition`/`compositionTrace`).
3. **Разделение block/warning (В-5, §8.5):** блокирующие ошибки — в `issues`; drift-предупреждения Q4 (3 кода `COMPOSITION_*_DRIFT`) собираются из `validateCompositionVersion().warnings` и возвращаются **отдельно**, на расчёт не влияют. Добавлены 3 кода в `DataResolverErrorCode`.
4. **Новый изолированный `src/lib/server/composition-resolver.ts`** — чистый `resolveCompositionTrace(input)`, **не импортирует `engine.ts`**, читает готовый `breakdown` (т.е. вызывается после Engine), не пишет в `CalculationBreakdown`/`PriceBreakdown`.
5. **Правила количества:** исполняется только `fixed` (finite, `> 0`, unit ≠ `none`); `managed_rule`/`code` → `quantity_unresolved` + `null`; ноль никогда не подставляется.
6. **Условия fail-closed (§A-05):** executor'а нет ни для одного `kind`; `required`/`conditional` → block; `optional` → warning + `excluded` + `condition: "not_evaluated"` (не unconditional).
7. **AlternativeGroup (§A-08):** без выбора первой строки и без суммирования; <2 строк / нет `alternativeGroup` → `TRACE_ALTERNATIVE_INVALID`; любая неоднозначность/невычислимость → `TRACE_ALTERNATIVE_AMBIGUOUS` → block.
8. **Единицы тарифа (§22.3):** умножение только по таблице `pcs×RUB_PER_PCS`, `m×RUB_PER_LINM`, `m2×RUB_PER_SQM`; `RUB_PER_M`/`RUB`/`FACTOR`/`cm`/`mm`/`kg`/неизвестная единица → `priceAmount = null` + диагностика, без нуля. Для этого `resolveCompositionTrace` принимает **дополнительный опциональный** вход `priceItems` (только `{id, unit}`) — `PriceSnapshot` единицу не хранит; без него совместимость не подтверждена → fail-closed.

### Изменённые файлы (4)

| Файл | Изменение |
|---|---|
| `src/lib/server/data-resolver.ts` | извлечён `resolveCompositionPreflight` + `collectCompositionDriftWarnings`; `CompositionPreflight`; +3 кода drift |
| `src/lib/server/composition-resolver.ts` | **новый** — `resolveCompositionTrace` |
| `src/lib/server/composition-resolver.test.ts` | **новый** — 11 тестов |
| `src/lib/admin/composition-data-resolver.test.ts` | +3 теста (handoff, legacy, drift-warning) |

**Не изменялись:** `engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, геометрия, Legacy Pricing, `CalculationBreakdown`, ADR-06/07/08, admin-модель Composition, API, Zod-схемы, `schemaVersion`.

### Проверки (фактические)

| Команда | Результат |
|---|---|
| `npx tsc --noEmit` | **PASS** (0 ошибок) |
| `npx eslint <4 целевых файла>` | **PASS** (0 ошибок) |
| `npx vitest run` (полный набор) | **PASS — 120 файлов / 1250 тестов** |
| `git diff --check` | без новых замечаний (1 предупреждение в `projects.test.ts:1045` — предсуществующее, файл не изменялся) |
| whitespace/tabs/CRLF/EOF в 4 файлах | clean |
| `find -newermt "-40 minutes"` | только 4 целевых файла (+ документ rev.4 от предыдущего прохода) |

### За пределами E1 (не начато)

API pass-through `compositionVersionId` (A-02), Inspector, сохранение `compositionTrace` в `ProjectPriceHistory` (E4), `schemaVersion`, E5, подключение trace-вызова в расчётный путь (`projects.ts`), таблица сопоставления CompositionLine → CalculationLineId (О-1), boolean-семантика `code`/`managed_rule` (О-2), расширение В-7 (О-3).

**Следующий шаг:** решение владельца по О-1/О-2 → E2.

---

## Stage 10 / Block 4 — E2: подключение trace к расчётному потоку и Inspector (2026-11-16)

**Status: DONE (E3/E4 не начаты).**

### Что реализовано

1. **Передача `compositionVersionId` через API (additive-optional):**
   - `projectPayloadSchema` (`src/lib/configurator/schema.ts`) — `+ compositionVersionId?: string`;
   - `POST /api/projects` → `findCreateReplay` **и** `saveProject` (fingerprint, replay, сохранение);
   - `POST /api/calculation-inputs` → только `create`/`preview`; для `recalculate` pin по-прежнему берётся из проекта (единый источник, без дублирования).
   - `findCreateReplay` теперь включает pin в fingerprint — иначе повторный запрос с тем же `Idempotency-Key` получал ложный 409.
2. **Trace после Engine:** `calculatePriceFromInputs` возвращает сырой `CalculationBreakdown` (additive) и — при наличии handoff — `compositionTrace`. Trace строится **после** Engine на его готовом breakdown, тарифы читаются `listPriceItems()`; ошибка чтения тарифов → «единица неизвестна» (fail-closed), а не ноль.
3. **Инвариант:** trace **не влияет** на `price`/`breakdown`/итог. Блокирующие диагностики trace возвращаются как диагностика и не превращаются в ошибку расчёта; блокирующая семантика preflight (целостность/совместимость) не изменена.
4. **`/api/calculation-inputs`** возвращает `compositionTrace` (additive; отсутствует без pin).
5. **Inspector:** `getInspectorProject` → `compositionTrace: CompositionTraceView` со статусами `computed | blocked | absent | unavailable` + `issues`. Новая карточка «Composition Trace» в `src/app/admin/calculations/[projectId]/page.tsx`: версия, статус, строки (количество/единица/PriceItem/unit/amount/priceAmount/статус), warnings и блокирующие диагностики. Сопоставление CompositionLine → CalculationLineId явно помечено как неподтверждённое (О-1) и не выдаётся за факт. «—» вместо 0.

### Изменённые файлы (8)

| Файл | Изменение |
|---|---|
| `src/lib/configurator/schema.ts` | `projectPayloadSchema` + optional pin |
| `src/app/api/projects/route.ts` | pin → replay + save |
| `src/app/api/calculation-inputs/route.ts` | pin (create/preview) + `compositionTrace` в ответе |
| `src/lib/server/projects.ts` | `findCreateReplay` fingerprint; `breakdown` + `compositionTrace` в `calculatePriceFromInputs` |
| `src/lib/admin/calculation-inspector.ts` | `CompositionTraceView` + `computeCompositionTrace` |
| `src/app/admin/calculations/[projectId]/page.tsx` | карточка Composition Trace |
| `src/app/api/calculation-inputs/route.test.ts` | +4 теста |
| `src/app/api/projects/route.test.ts` | +5 тестов |

**Не изменялись:** `engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, геометрия, Legacy Pricing, `CalculationBreakdown`, ADR-06/07/08, `composition.ts`/`composition-schema.ts` (административная модель Composition), `schemaVersion`.

### Проверки (фактические)

| Команда | Результат |
|---|---|
| `npx tsc --noEmit` | **PASS** |
| `npx eslint <8 файлов>` | **PASS** |
| `npx vitest run` (полный) | **PASS — 120 файлов / 1259 тестов** |
| `git diff --check` | без новых замечаний (1 предсуществующее в `projects.test.ts:1045`) |
| `find -newermt` | запрещённые файлы не изменялись |

### За пределами E2

Сохранение `compositionTrace` в `ProjectPriceHistory` (E4), ретро-восстановление, обязательность pin (О-6), расширение В-7 (О-3), таблица сопоставления CompositionLine → CalculationLineId (О-1), boolean-семантика `code`/`managed_rule` (О-2), Inspector-фильтры/экспорт.

---

## Stage 10 / Block 4 — E3: сквозные интеграционные и регрессионные проверки (2026-11-16)

**Status: DONE (только тесты; production-код E1/E2 не изменялся).**

### Проверено сквозным путём

| Сценарий | Где проверено | Результат |
|---|---|---|
| Create без pin | `api/projects/route.test.ts` | legacy-путь, pin отсутствует |
| Preview без pin | `api/calculation-inputs/route.test.ts` | ответ без `compositionTrace` |
| Create/Save с pin | `api/projects/route.test.ts` | `StoredProject.compositionVersionId` сохранён |
| Preview с pin | `api/calculation-inputs/route.test.ts` | trace в ответе, `price.total` идентичен |
| Replay тот же key+pin | `api/projects/route.test.ts` | 200, `replay: true`, тот же id |
| Replay тот же key, другой pin | `api/projects/route.test.ts` | 409 (fingerprint учитывает pin) |
| Неизвестный pin | `api/calculation-inputs/route.test.ts` | 422 `COMPOSITION_VERSION_UNKNOWN` |
| Повреждённый Composition | `api/calculation-inputs/route.test.ts` (E3) | запись отброшена → 422 |
| Повторное открытие проекта | `api/projects/route.test.ts` | Inspector отдаёт trace |
| Recalculate: pin из проекта | `api/projects/[id]/recalculate/route.test.ts` (E3) | pin сохранён, итог не изменён |
| Recalculate: подмена pin клиентом | там же (E3) | 422 (`strictObject`) |
| Inspector: unresolved без нуля | `api/projects/route.test.ts` (E3) | `quantity=null`, `status=quantity_unresolved` |
| Inspector: без побочных записей | там же (E3) | коллекции до/после чтения идентичны |

### Подтверждённые инварианты

- порядок `DataResolver → Engine → resolveCompositionTrace` (trace получает готовый `breakdown`, вызвать его раньше структурно невозможно);
- `price.total` и `CalculationBreakdown` не зависят от pin и от trace;
- trace не содержит `total` и не добавляет строк в `breakdown`;
- только `fixed` quantityRef; `code`/`managed_rule` не исполняются; отсутствие данных → `null`, не 0;
- `required`/`conditional` + неисполнимое условие → block трассировки; `optional` → `excluded` + warning;
- AlternativeGroup: без выбора первой строки и без суммирования, неоднозначность → block трассировки;
- единицы: только `pcs↔RUB_PER_PCS`, `m↔RUB_PER_LINM`, `m2↔RUB_PER_SQM`;
- preflight-блоки (целостность/совместимость) останавливают расчёт; trace-блоки — нет; drift — warning; без pin — legacy.

### Изменённые файлы (3, только тесты)

`src/app/api/calculation-inputs/route.test.ts` · `src/app/api/projects/route.test.ts` · `src/app/api/projects/[id]/recalculate/route.test.ts`

### Проверки (фактические)

| Команда | Результат |
|---|---|
| `npx tsc --noEmit` | **PASS** |
| `npx eslint <3 файла>` | **PASS** |
| `npx vitest run` (полный) | **PASS — 120 файлов / 1263 теста** (было 1259) |
| `git diff --check` | без новых замечаний (1 предсуществующее в `projects.test.ts:1045`) |

**Дефектов E1/E2 не обнаружено** — исправлений production-кода не потребовалось.

---

## Stage 10 / Block 4 — E4: сохранение CompositionTrace в истории (2026-11-16)

**Status: DONE (E5 не начат).**

### Модель хранения

`ProjectPriceHistory.compositionTrace?: CompositionTraceSnapshot` (`src/lib/configurator/types.ts`) — additive-optional, **без повышения `schemaVersion`**. Снимок самодостаточен: `compositionVersionId`, `compositionContentHash`, `compositionRulesSnapshotId`, `rulesSnapshotId`, `enginePriceVersionId`, `enginePriceBaseSchema`, `pinnedPriceVersionId`, `catalogVersions`/`priceItemVersions` (pins), построчно `quantity`/`unit`/`quantitySource`/`priceItemId`/`amount`/`priceItemUnit`/`priceAmount`/`status`/`condition`, `warnings`, общий `status` (`computed|blocked`) и `computedAt`.

`projectPriceHistorySchema` (`z.strictObject`) расширена `compositionTrace: compositionTraceSnapshotSchema.optional()` — старые записи валидны как есть, миграций нет.

### Точка вычисления и сохранения

`resolveCompositionTrace` → `toCompositionTraceSnapshot(result, now)` вызывается **один раз** в `saveProject` и `recalculateProject`, сразу после Engine, и передаётся в `createHistoryEvent` → записывается в **то же событие** `ProjectPriceHistory`, что и `breakdown` (один atomic `updateCollection`). Отдельной записи trace нет. При `blocked` сохраняется снимок с `status:"blocked"`, `lines: []` и диагностиками в `warnings` — расчёт Engine при этом не блокируется.

### Чтение

`getInspectorProject`: приоритет — `latestHistory.compositionTrace`
(`viewFromSnapshot`), без обращения к `resolveCompositionTrace`, текущим
Composition/RulesSnapshot/PriceItem. Live-пересчёт остаётся только для записей
без снимка (история до E4). Пути явно различаются полем `source: "history" | "live" | "none"` и бейджем в UI.

### Изменённые файлы (7)

| Файл | Изменение |
|---|---|
| `src/lib/configurator/types.ts` | `CompositionTraceSnapshot(+Line/Issue)`, поле в `ProjectPriceHistory` |
| `src/lib/configurator/schema.ts` | `compositionTraceSnapshotSchema` + optional в `projectPriceHistorySchema` |
| `src/lib/server/composition-resolver.ts` | `CompositionTraceContext`, `context` в результате, `toCompositionTraceSnapshot` |
| `src/lib/server/projects.ts` | запись trace в `createHistoryEvent` из `saveProject`/`recalculateProject` |
| `src/lib/admin/calculation-inspector.ts` | приоритет сохранённого снимка, `source`, live-путь выделен |
| `src/app/admin/calculations/[projectId]/page.tsx` | бейдж источника + `computedAt` |
| `src/lib/admin/composition-trace-history.test.ts` | **новый**, 8 тестов |

**Не изменялись:** Engine/формулы, Pricing/Legacy Pricing, `CalculationBreakdown`, геометрия, whitelist Engine/`CalculationInputs`, `admin/composition.ts`/`composition-schema.ts`, ADR-06/07/08, `schemaVersion` (2), `calcVersion`.

### Проверки (фактические)

| Команда | Результат |
|---|---|
| `npx tsc --noEmit` | **PASS** |
| `npx eslint <7 файлов>` | **PASS** (0 ошибок, 0 предупреждений) |
| `npx vitest run` (полный) | **PASS — 121 файл / 1271 тест** (было 1263) |
| `git diff --check` | без новых замечаний (1 предсуществующее в `projects.test.ts:1045`) |

### E4 — точечная корректировка исторического чтения (2026-11-16)

**Исправлено:** `getInspectorProject` больше не использует live-fallback для исторических записей без сохранённого `compositionTrace`.

| Случай | Было | Стало |
|---|---|---|
| История со снимком | `source: history` | без изменений |
| История с pin, но без снимка | live-пересчёт (`live`/`unavailable`) | `status: "absent"`, `source: "none"`, без вызова resolver |
| Текущий live-расчёт | внутренний helper | экспортирован `computeLiveCompositionTraceView` → `source: "live"` |
| Legacy без pin | `absent` / `none` | без изменений |

**Файлы (3):** `src/lib/admin/calculation-inspector.ts`, `src/lib/admin/composition-trace-history.test.ts` (+4 теста), `src/app/api/projects/route.test.ts` (актуализирован кейс «неизвестный pin»).

**Проверки:** `tsc` PASS · `eslint` PASS · `vitest run` **121 файл / 1275 тестов PASS** · `git diff --check` без новых замечаний.

### Composition Pricing Drift Diagnostics (2026-11-16)

**Реализовано:** drift-диагностики версий тарифа доставляются из preflight в trace → Inspector → исторический snapshot. Все — `severity: "warning"`, расчёт не блокируют.

| Диагностика | Условие |
|---|---|
| `PRICE_VERSION_PIN_MISSING` | Composition закреплена, `pins.priceVersionId` отсутствует |
| `PRICE_VERSION_DRIFT` | `pinnedPriceVersionId` ≠ `enginePriceVersionId` (сообщение содержит обе версии) |
| `COMPOSITION_*_DRIFT` (3 кода) | переносятся из `CompositionPreflight.warnings` без переименования |

Совпадающие версии — предупреждение не создаётся. Дедупликация по `severity+code+lineId+message`.

**Файлы (4):** `src/lib/configurator/types.ts` (+5 кодов), `src/lib/server/composition-resolver.ts` (перенос + 2 проверки + дедуп), `src/lib/server/composition-resolver.test.ts` (фикстуры + 5 тестов), `src/lib/admin/composition-trace-history.test.ts` (хелперы + 4 теста).

**Не изменялись:** Engine/контракт, Pricing, `CalculationBreakdown`, геометрия, Composition lifecycle/схемы, ADR-07/08, Production Gate, исторические записи. `priceVersionId` остаётся optional.

**Проверки:** `tsc` PASS · `eslint` PASS · `vitest run` **121 файл / 1284 теста PASS** · `git diff --check` без новых замечаний.

---

## Stage 10 / Block 5 — STORE ↔ CALCULATION ADMIN INVENTORY (2026-11-16)

**Status: DONE (READ-ONLY; код, схемы, API, БД, конфигурация и ADR не изменялись).**

Созданы три документа:
- `docs/CALCULATION_ADMIN/STORE_ADMIN_INVENTORY.md` — инвентаризация Store и Admin, карта 30 элементов, 6 групп подтверждённых расхождений;
- `docs/CALCULATION_ADMIN/STORE_ADMIN_GAP_ANALYSIS.md` — 19 gap-пунктов (MISSING/PARTIAL/CODE_ONLY/DUP), риски, отдельный раздел неподтверждённых предположений;
- `docs/CALCULATION_ADMIN/GLOBAL_IMPLEMENTATION_BACKLOG.md` — 20 задач (DONE/OPEN/BLOCKED/OWNER DECISION), 12 решений владельца, проверка ранее открытых вопросов.

**Ключевые факты:** 30 элементов карты — COMPLETE 13, PARTIAL 8, CODE_ONLY 6, MISSING 2, NOT_REQUIRED 1, UNKNOWN 0. Store: `catalog-items` 64 (14 видов из 16 объявленных), `module-presets` 8 (kitchen; wardrobe 0), `price-items` 98/93, `pricing-versions` 2/1, `projects` 200. Коллекции `rules-snapshots`, `admin-parameters`, `parameter-dependencies`, `composition-versions` в Store отсутствуют.

**Запрещённые области не изменялись.** Тесты не запускались (код не менялся).

---

## Stage 10 / Block 5 — CA-GL-00.1: BACKLOG RECONCILIATION (2026-11-16)

**Status: DONE (READ-ONLY; код, данные, API, схемы и ADR не изменялись).**

### Реконсиляция
Устранено арифметическое противоречие «20 задач / 23 позиции»: смешивались задачи, завершённый блок и записи решений. Итог — **21 ID задач** (`CA-GL-01…21`), из них **19 активных**, 2 закрыты верификацией (`CA-GL-12`, `CA-GL-14`); отдельно 1 завершённый блок (E1–E4, drift diagnostics) и 12 записей решений `OD-1…OD-12`.

### Статусы
`DONE` 2 · `OPEN` 4 · `OWNER DECISION` 9 · `BLOCKED` 2 · `DEFERRED` 4 = 21.

### Исправленные противоречия
1. `ManagedRule`/`RulesSnapshot` больше не `MISSING`: `IMPLEMENTED`, `DATA_READY=false` (карта: `PARTIAL`).
2. Два бэкенда Store — **взаимоисключающие адаптеры** (`storage/index.ts:9–45`), а не параллельные источники; `CA-GL-12` закрыт верификацией.
3. Параметры сеются `applyBootstrap` (`bootstrap.ts:653,1287`) — `CA-GL-14` закрыт.
4. Критический путь уточнён: блокер эксплуатации — **только `CA-GL-01`** (активный `RulesSnapshot`), а не `CA-GL-02` (Composition, pin необязателен).
5. Добавлена подтверждённая задача `CA-GL-21` (backfill `rulesSnapshotId` для 200 legacy-проектов).

### Факты
- `RULES_SNAPSHOT_MISSING` блокирует **create/preview** (`data-resolver.ts:1367–1375`) и **recalculate** legacy (`:1353–1362`).
- Seed готов: **27** правил (`managed-rules-seed.ts:94,164`); публикация — `publishRulesSnapshot` (`managed-rules.ts:831`).
- Тесты не запускались (код не менялся).

---

## Stage 10 / Block 6 — WP-1: DATA & RECOVERY READINESS (2026-11-16)

**Status: DONE.** Публикация RulesSnapshot не выполнялась; production-данные не изменялись.

### CA-GL-08 — legacy materials
- 200/200 проектов: `mdf` / `ldsp` / `ldsp_hpl` / `profile` / `flat`, `kind=kitchen`, `schemaVersion=1`.
- Legacy-материалы (`veneer`/`glass`/`solid`) используют **0** проектов; все три — активные CatalogItem с действующими тарифами в published-снимке (`MATCHED`).
- `MATCHED` 14 · `CURRENT_ONLY` 1 (`mdf_pvc`) · `HISTORICAL_ONLY`/`MISSING_PRICE`/`AMBIGUOUS`/`UNKNOWN` — 0.
- Риск «исторический фасад без тарифа → 0 ₽» в текущих данных не воспроизводится.

### CA-GL-11 — restore drill
- `node scripts/restore-drill.mjs` → **RESTORE DRILL PASS** (integrity=ok).
- Drill на реальном наборе: `VACUUM INTO` копии → integrity `ok`, 9/9 коллекций, payload-хеши 5/5 MATCH, SHA-1 (`shasum`) источника до/после идентичен.
- Детекция повреждения: затирание 4 КБ → `integrity_check` вернул ошибки; битый JSON → `JSONDecodeError`.
- Пробелы: нет drill для JSON-бэкенда; нет планировщика backup в репозитории.

### ManagedRules — 27 seed
- 3 плотности (11.5 / 14.8 / 16.8 кг/м²) + 24 полосы петель (8 диапазонов × height/mass/count).
- Все: `scope=wardrobe`, `category=norm`, `source=preliminary`, `affects=["quantity"]`, `assigns=line:wardrobe.*`.
- Engine читает нормы **только** в `calculateWardrobeBreakdown` (fail-closed); кухня снимок не читает.
- Влияние на 200 существующих (кухонных) проектов — нулевое.
- Готовы к публикации технически; требуется OD-13 (подтверждение `preliminary`).

### Обнаруженные проблемы
1. `mdf_pvc` активен в коде/UI и в `defaultWardrobe`, но **отсутствует в Store** → расчёт упадёт (`CA-GL-22`).
2. `admin-parameters.json` отсутствует, хотя bootstrap его создаёт (на расчёт не влияет).
3. 200 проектов ссылаются на `price-1`/`price-2`, отсутствующие в Store; 31 проект без истории.
4. 3 PriceItem вне published-снимка, `usage=unused`.

### Проверки
Целевые: `managed-rules.test.ts`, `managed-rules-seed.test.ts`, `rules-diagnostics.test.ts`, `import-legacy.test.ts`, `legacy-facade-guard.test.ts` → **69 тестов PASS**. Полный набор не запускался (код не менялся).

### Блокеры WP-2
`CA-GL-01` (активный RulesSnapshot) + `OD-13` (подтверждение 27 норм). Остальное не блокирует.

---

## Stage 10 / Block 7 — WP-2: RULES ACTIVATION & STORE DATA READINESS (2026-11-16)

**Status: PREPARED (публикация RulesSnapshot и production bootstrap не выполнялись — ожидают OD-13/CA-GL-22).**

### ManagedRules — 27 правил
Полная поштучная таблица — `docs/CALCULATION_ADMIN/WP2_RULES_REVIEW.md` § 1.
3 плотности (16/19/22 мм → 11.5 / 14.8 / 16.8 кг/м²) + 24 полосы петель (8 диапазонов × max-height/max-mass/count).
Все `wardrobe` / `norm` / `preliminary`; Engine читает только `calculateWardrobeBreakdown`; кухня не читает.
Активация Rules не требует изменения Composition.

### Дефекты
- **D-1** `sourceRef` неточен (`:17-39` vs фактические `:22-43`) → OD-14.
- **D-2** `unit` не задан; `RULE_UNITS` не поддерживает физические единицы.
- **D-3** дверь за пределами полосы 8 → `count=6` + `overload:true` (существующее поведение).

### CA-GL-22 — bootstrap
- Dry-run на копии `data/formakub.db`: готово к добавлению — **1 catalog** (`mdf_pvc`) и **61 AdminParameter**.
- `applyBootstrap` **отказывается**: 10 catalog + 5 preset + 1 pricing-version конфликтов.
- Вывод: повторный bootstrap неприменим; рекомендуется целевое добавление через Admin API.

### Тесты
`managed-rules`, `managed-rules-seed`, `rules-diagnostics`, `bootstrap`, `bootstrap.apply`, `storage`,
`golden`, `wardrobe-golden-verification`, `calculation-inputs/route` → **9 файлов / 112 тестов PASS**.
Typecheck/lint не запускались: production-код не менялся (создан только временный probe, удалён).

### Блокеры WP-3
OD-13 (27 норм `preliminary`), OD-14 (`sourceRef`), CA-GL-22 (разрыв данных Store).

---

## Stage 10 / Block 8 — WP-2.1: RULES ACTIVATION PREP & TARGETED STORE (2026-11-16)

**Status: PREPARED.** Импорт/публикация правил и запись в Store не выполнялись (ожидают OD-13 / CA-GL-22).

### D-1 — исправлено
`sourceRef` 27 правил: вместо общего `:17-39` — точная строка значения (плотности 23/24/25; полосы 36–43).
Значения, ID, scope, category, affects не менялись. Добавлены 3 теста (существование файла/строки, наличие значения, различение 11 уникальных строк).
Изменён только `src/lib/admin/managed-rules-seed.ts` (+ тест). OD-14 закрыт.

### D-2 — зафиксировано
`RULE_UNITS` не содержит физических единиц → `unit` у норм отсутствует. Семантика (кг/м², мм, кг, шт.) зафиксирована в `WP2_RULES_REVIEW.md` § 12. Схема/API/Engine не изменялись.

### D-3 — зафиксировано
За полосой 8 → `count=6` + `overload:true`; покрыто `wardrobe-hinges.test.ts:95`; Engine не менялся.

### Payloads
- импорт: `POST /api/admin/rules/import`, body `{}`, `Idempotency-Key`; ожидание `created: 27`, `expected: 27`;
- публикация: `POST /api/admin/rules/publish` с 27 `{id, expectedVersion:"1"}`, `confirmed:true`, `expectedStateVersion:"none"`;
- `mdf_pvc`: `POST /api/admin/catalogs/facadeMaterial/items` с `priceRefs.ratePerSqm = catalog.facade.mdf_pvc.ratePerSqm`;
- 61 параметр: **create-API отсутствует** (только GET/PATCH) → `CA-GL-22b` BLOCKED; на расчёт не влияет.

### Тесты
См. отчёт WP-2.1; golden не изменился.

---

## Stage 10 / Block 9 — WP-2.2: CONTROLLED RULES ACTIVATION (2026-11-16)

**Status: BLOCKED на публикации (Q7-06); `mdf_pvc` добавлен.**

### Выполнено
- Preflight: backend `sqlite`, 0 правил, активного снимка нет, `mdf_pvc` отсутствует, PriceItem `catalog.facade.mdf_pvc.ratePerSqm` есть.
- Checkpoint: `data/backups/wp22-checkpoint-2026-11-16T12-25-24-039Z.db` (integrity `ok`, 9 коллекций).
- Импорт 27 правил: `created 27`, все `draft`/`version=1`/`preliminary`; повтор идемпотентен.
- `mdf_pvc`: создан, `priceRefs` разрешается в `RUB_PER_SQM`/`active`; `facadeMaterial` = 6 записей.

### Заблокировано
- Публикация RulesSnapshot: `managed-rules.ts:865–869` → «source=preliminary и не может быть опубликовано (Q7-06)».
- OD-13 противоречит Q7-06 (утверждённый ADR-07). Проверки не обходились, альтернативный механизм не создавался.
- Требуется OD-15: (A) сменить `source` на `owner_confirmed` и опубликовать; (B) изменить ADR-07 (вне scope); (C) оставить draft.

### Состояние
- SQLite: 10 коллекций (добавлена `managed-rules.json`); `rules-snapshots.json` не создан; integrity `ok`.
- 27 правил `draft`/`preliminary`, активного снимка нет.
- `data/projects.json` sha256 `0472da8a…` не изменён (200 проектов не затронуты).
- Create/preview блокируются `RULES_SNAPSHOT_MISSING` (контролируемо).

### Тесты
`managed-rules`, `managed-rules-seed`, `rules-diagnostics`, `rules-publication-config`, `bootstrap`, `golden`, `wardrobe-golden-verification`, `calculation-inputs/route` → **8 файлов / 102 теста PASS**. Golden не изменялся.

### Метод
HTTP admin API требует OIDC-сессии (в среде отсутствует) → выполнены те же сервисные функции, что вызывают маршруты. Временные probe-файлы удалены; production-код не изменялся.

### Уточнение терминологии
Ранее в отчётах WP-1/WP-2 значения вида `5198c696…` назывались «SHA-256»; фактически это **SHA-1**
(`shasum` по умолчанию). Формулировки исправлены в `STORE_ADMIN_INVENTORY.md` и в этой записи.
Для WP-2.2: `data/formakub.db` SHA-1 `5198c696…` → `3c8e40d9…` — **ожидаемое** изменение
(добавлены `managed-rules.json` и `mdf_pvc`); `data/projects.json` SHA-256 `0472da8a…` не изменён.

---

## Stage 10 / Block 10 — WP-2.3: OWNER CONFIRMATION & RULES ACTIVATION (2026-11-16)

**Status: DONE (RulesSnapshot активирован); CA-GL-22a откачен.**

### Owner confirmation (OD-15)
- Штатный механизм: `updateManagedRule(id, { source: "owner_confirmed", expectedVersion })` (PATCH `/api/admin/rules/[id]`); отдельного `rule.confirm` нет.
- 27 правил: `source` `preliminary` → `owner_confirmed`, версии `1` → `2`, статус `draft`.
- Значения, ID, `sourceRef`, `scope`, `category`, `affects`, `valueType` — без изменений.
- Audit: 27 событий `rule.update`, actor `owner-od15`, дата фиксируется. **Ограничение:** схема audit-log не имеет поля для текстового основания — формулировка OD-15 зафиксирована в документации.

### RulesSnapshot
- Snapshot **`rules-e36377dc500aff22`**, 27 правил, все `owner_confirmed`, активен.
- Journal: `rules-publication-journal.json` (1 запись).

### Verification
- Кухня: preview + `calculatePriceFromInputs` → ok, `total 210 100`, `rulesSnapshotId` присутствует.
- Шкаф: `total 128 300`, `wardrobe.fittings 29 050`.
- Границы: 600/5 → 2; 601/5 → 2; 2700/35 → 6; 2701 → `null`; 36 кг → `null` (overload fallback).
- Golden/wardrobe-golden: без изменений (135 целевых тестов PASS, включая rules-api 14).
- SQLite integrity `ok`; `data/projects.json` SHA-256 `0472da8a…` не изменён.

### CA-GL-22a — откат
Добавление `mdf_pvc` изменило fingerprint `display-metadata` → расчёт упал `DISPLAY_METADATA_UNAVAILABLE`. На checkpoint metadata валидна. Элемент удалён; каталог побайтно совпал с checkpoint; metadata и расчёт восстановлены. Задача переведена в `BLOCKED` (нужен единый пакет «CatalogItem + reseed display-metadata»).

### Итог
`CA-GL-01` — **DONE**; `CA-GL-22a` — **BLOCKED**; `CA-GL-22b` — `DEFERRED`; `OD-15` — закрыт.

---

## Stage 11 — MVP COMPLETION · проход 1 (2026-11-16)

### Фактическое состояние (сверено с кодом и Store)
- **RulesSnapshot уже активен**: `rules-e36377dc500aff22`, 27 правил, `owner_confirmed`, версии `2` (WP-2.3). Пункт «27 в draft / snapshot не опубликован» в постановке устарел.
- `mdf_pvc` в Store **отсутствует** (откачен в WP-2.3; повторное добавление снова ломало расчёт — откат выполнен в этом проходе).
- Кухня: **210 100 ₽**; шкаф: **128 300 ₽** (реальный путь `resolveCalculationInputs` → `calculatePriceFromInputs`).
- Гардеробная (`dressing`): **`ENGINE_CONTRACT_MISSING_INPUT`** — `defaultDressingRoom()` использует `mdf_pvc`, которого нет в каталоге.
- `display-metadata` валидна (`ec5195ec64d9`) при текущем каталоге.
- 200 проектов — в JSON; активный SQLite `projects = 0` (не объединялись).

### Ключевой дефект (блокирует гардеробную и мешает Admin)
`readDisplayMetadata` проверяет fingerprint, включающий **labels каталогов**. Любое добавление/переименование CatalogItem делает metadata невалидной → **все расчёты падают** `DISPLAY_METADATA_UNAVAILABLE`, пока metadata не будет перегенерирована.
При этом сохранённые `lineDefinitions` в production **не совпадают** с текущим `DISPLAY_METADATA_SEED` → `seedDisplayMetadata` изменил бы отображаемые определения (UI-тексты). Автоматический reseed без решения владельца недопустим.

### Проверки
`npx tsc --noEmit` → **PASS**; `npx vitest run` → **121 файл / 1287 тестов PASS**. Golden не изменялся.

### Требуется решение владельца
Гардеробная (и `mdf_pvc`): (A) разрешить регенерацию display-metadata (UI-тексты могут измениться) + добавить `mdf_pvc`; (B) перевести `defaultDressingRoom` на существующий материал (изменение бизнес-конфигурации); (C) убрать пресет «Гардеробная».

---

## Stage 11 / Block 2 — CA-GL-24: Display Metadata Integrity (2026-11-16)

**Status: DONE.**

### Первопричина
`readDisplayMetadata` сверял fingerprint, покрывавший `lineDefinitions + catalogLabels + support/led sources + texts`. Любое изменение названия материала или добавление CatalogItem меняло отпечаток → метаданные становились «повреждёнными» → все расчёты падали `DISPLAY_METADATA_UNAVAILABLE`.

### Исправление (минимальное)
- Новый `computePersistedMetadataFingerprint` — отпечаток только персистентного содержимого (`lineDefinitions`, `supportsPreliminaryNote`, `disclaimer`).
- `readDisplayMetadata` принимает **новый или legacy** отпечаток; иное значение по-прежнему отклоняется (целостность не ослаблена).
- `saveDisplayMetadata` пишет новый отпечаток; пер-запись идемпотентность сохранена.
- Production: выполнен контролируемый перенос отпечатка **без изменения lineDefinitions** (`validationIssues=0`), затем добавлен `mdf_pvc`.

### Результат
| Проверка | Значение |
|---|---|
| `lineDefinitions` до/после | **идентичны** (UI-тексты не менялись) |
| fingerprint | `fe4668518695…` (персистентный), не меняется при изменении каталога |
| `mdf_pvc` | добавлен, `priceRefs.ratePerSqm → catalog.facade.mdf_pvc.ratePerSqm` |
| Кухня | **210 100 ₽** |
| Шкаф | **128 300 ₽** |
| Гардеробная | **154 100 ₽** (ранее `ENGINE_CONTRACT_MISSING_INPUT`) |
| Тесты | **121 файл / 1289 тестов PASS**; `tsc` PASS; `eslint` PASS |
| Golden | без изменений |

### Осталось
E2E в запущенном приложении (кухня/шкаф/гардеробная: сборка → расчёт → сохранение → открытие → заявка → получение владельцем) — следующий шаг.

---

## Stage 11 / Block 3 — E2E PASS 2 (2026-11-16)

**Status: частично (расчёты и Store готовы; браузерный E2E не завершён; найден дефект заявки).**

### Проверено
- Расчётный путь подтверждён: кухня 210 100 ₽, шкаф 128 300 ₽, гардеробная 154 100 ₽ (после CA-GL-24).
- Полный Vitest — 121 файл / 1289 тестов PASS; `tsc` PASS; `eslint` PASS; golden без изменений.
- Store: 12 коллекций, integrity `ok`, RulesSnapshot `rules-e36377dc500aff22` (27, `owner_confirmed`), `mdf_pvc` в каталоге, display-metadata персистентный fingerprint.
- Исторические проекты (`data/projects.json`, 200) не изменялись (sha256 `0472da8a…`).

### Браузерный E2E
Штатный harness `scripts/run-browser-smoke.sh` (temp SQLite copy + disposable Keycloak + Chrome CDP) запущен, но **не завершился в лимите среды** (>15 мин: `next dev` + Keycloak + CDP). Лог показал только dev-hydration warning (`className ... js`). Браузерный E2E **не засчитан**.

### Найденный дефект MVP
`CA-GL-25`: заявка не содержит `projectId` → владелец не может открыть сохранённый проект. Основание: `configurator/schema.ts:287–295`, `types.ts:359–364`, `LeadForm.tsx:43–50`. Требуется аддитивное поле + UI-передача + переход в Admin.

### Осталось
1. `CA-GL-25` (заявка ↔ проект).
2. Браузерный E2E кухня/шкаф/гардеробная (сборка → цена → сохранение → открытие → заявка → приём владельцем) в среде с достаточным временем.
3. Admin UI проверка цен и влияния на новые расчёты.

---

## Stage 11 / Block 4 — CA-GL-25 + админ-доступ к заявкам (2026-11-16)

**Status: реализовано (код), позитивный интеграционный тест не покрыт.**

### Изменения
| Файл | Изменение |
|---|---|
| `configurator/types.ts` | `LeadPayload.projectId?` |
| `configurator/schema.ts` | `leadPayloadSchema.projectId` (regex 8 символов) |
| `server/leads.ts` | `createLead({projectId})` + серверная проверка через `getProject`; `listLeads()` |
| `app/api/leads/route.ts` | передача `projectId` |
| `components/site/LeadForm.tsx` | prop `projectId`, включение в тело запроса |
| `components/configurator/LeadModal.tsx` | prop `projectId` |
| `components/configurator/ConfiguratorStudio.tsx` | передаёт `savedProjectId` |
| `app/admin/leads/page.tsx` | **новая** страница заявок: дата, клиент, контакты, тип, цена, ссылка «Открыть проект» |

### Проверки
- `createLead` с неизвестным/невалидным проектом → отказ, заявка не создаётся.
- Заявка без `projectId` (legacy) валидна.
- `tsc` PASS, `eslint` PASS, целевые тесты 3/3.
- Полный Vitest — см. отчёт.

### Не закрыто
1. Позитивный тест «заявка ↔ реальный сохранённый проект» (фикстура проекта должна создаваться через `saveProject` в полном окружении).
2. Браузерный E2E трёх конструкторов — не выполнялся (harness > лимита среды).
3. Проверка изменения цен через Admin UI.

---

## Stage 11 / Block 5 — Final Integration Verification (2026-11-16)

### CA-GL-25 — позитивный интеграционный тест (DONE)
`src/lib/server/leads-project.integration.test.ts` (3 теста PASS): реальный проект через `saveProject` → `createLead({projectId})` → `listLeads` → повторное открытие `getProject`; цена лида совпадает с ценой проекта; контакты/тип/конфигурация сохранены; несуществующий и некорректный `projectId` отклоняются; legacy-заявка без `projectId` создаётся.

### Браузерная проверка (частично)
Локальный запуск `next dev` на изолированной копии SQLite: `/` → **200**; `/admin/leads` → **307** (auth-guard работает); Chrome headless отрендерил страницу (`47 КБ` DOM).
**Важно:** публичные маршруты конструктора — `/configurator/<kind>` (из `ConfiguratorStudio`: `/configurator/${config.kind}`); базовый `/configurator` и `/projects` дают **404**. Полный браузерный путь (сборка → цена → сохранение → заявка → Admin) **не выполнялся** — не засчитан.

### Незакрытые блокеры
1. Браузерный E2E трёх конструкторов на `/configurator/kitchen|wardrobe|dressing`.
2. Admin UI изменение цены в изолированной копии (не выполнялось).

---

## Stage 11 / Block 6 — Final Browser & Admin Verification (2026-11-16)

### Полная регрессия
`npx vitest run` → **123 файла / 1295 тестов PASS** (включая `leads-project.integration.test.ts`); `tsc` PASS; `eslint` PASS; golden без изменений.

### Браузерная проверка (реальный Chrome, изолированная SQLite-копия, один поднятый `next dev`)
| Маршрут | HTTP | DOM | Цена в DOM |
|---|---|---|---|
| `/` | 200 | — | — |
| `/configurator/kitchen` | 200 | 128 КБ | «Предварительная стоимость», суммы в ₽ |
| `/configurator/wardrobe` | 200 | 95 КБ | «Предварительная стоимость», «Итого до скидки», суммы в ₽ |
| `/configurator/dressing` | **404** | — | маршрут не существует |

**Вывод:** гардеробная — не отдельный маршрут, а пресет шкафа (`defaultConfig("dressing")` → `kind: "wardrobe"`); её расчёт проверен на уровне Engine (154 100 ₽), отдельный URL не предусмотрен.

### Не выполнено
Полный браузерный путь (сохранение → заявка → Admin → проект) и изменение цены через Admin UI — требуют авторизованной Keycloak-сессии и большего времени; в этом проходе не выполнялись.

---

## Stage 11 / Block 7 — PASS 7: Browser acceptance driver (2026-11-16)

**Status: инструмент создан, сценарий не пройден.**

- Создан `scripts/acceptance-driver.mjs` (CDP, без новых зависимостей): открытие → ожидание цены → изменение параметра кнопкой «+» → сохранение → чтение `projectId` → повторное открытие → заполнение и отправка заявки.
- Селекторы взяты из фактического UI: `#lead-name`, `#lead-contact`, `#lead-email`, чекбокс согласия; сохранение — кнопка «Сохранить проект» / «Сохранить и получить ссылку»; `projectId` читается из `?project=<8 символов>` в DOM.
- Прогон: app 200, Chrome CDP поднят, `/configurator/kitchen` предварительно прогрет (200), `POST /api/calculation-inputs` → 200 (app.log).
- **Драйвер упал на шаге 1** (`timeout waiting for configurator render`): CDP-сессия не увидела клиентский текст. Причина — привязка к целевому таргету/навигация (`/json/new?<url>`), а не приложение: SSR-страница содержит «Кухня», API расчёта отвечает 200.
- В `app.log` присутствуют `Ecmascript file had an error` (dev-предупреждения компиляции) — не блокируют отдачу 200.

**Не пройдено:** ни один браузерный сценарий. Требуется исправление драйвера (attach к page-таргету после `Page.navigate`, ожидание `next dev` компиляции) и повторный прогон.

---

## Stage 11 / Block 8 — PASS 8: CDP driver stabilization (2026-11-16)

**Status: драйвер стабилизирован; полный E2E не запускался (по условию PASS 8).**

### Исправления `scripts/acceptance-driver.mjs`
- Target создаётся как `about:blank` (`PUT /json/new?about:blank`), затем `Page.navigate` уже внутри CDP-сессии (ранее URL передавался закодированным в query и страница не навигировалась).
- Явные таймауты на WS-подключение; ожидание `document.readyState === 'complete'`.
- Предикат готовности конструктора заменён на реальный: `button > 20` и текст «Кухня по вашим размерам» (текста «Предварительная стоимость» в DOM нет).
- Скриншот `Page.captureScreenshot` → `artifacts-acceptance-kitchen-open.png`; диагностический JSON → `artifacts-acceptance-kitchen-<stamp>.json`.
- При отказе сохраняются `failBodyText`, `failButtons`, `failHtmlHead`, размер скриншота.

### Фактические результаты (два последовательных запуска)
| Проверка | RUN 1 | RUN 2 |
|---|---|---|
| CDP подключён | ✅ | ✅ |
| `readyState` = complete | ✅ | ✅ |
| title/href/body | ✅ | ✅ |
| Кнопок в конструкторе | 63 | 63 |
| Цена из DOM | 209 600 ₽ | 209 600 ₽ |
| Сохранение проекта (клик) | ✅ `du6xqhey` | ✅ `7epjhrzp` |
| Скриншот | ✅ 359 КБ | ✅ 359 КБ |
| Диагностический JSON | ✅ | ✅ |
| Повторяемость | ✅ одинаковая картина | ✅ |

### Не закрыто (для PASS 9)
1. `param-change:false` — кнопка «+» не найдена (нужен реальный селектор изменения модуля).
2. Повторное открытие: `timeout waiting for reopen render` — предикат reopen всё ещё содержит несуществующий текст «Предварительная стоимость».
3. Заявка (форма/отправка) не пройдена — доходит до reopen.

---

## Stage 11 / Block 9 — PASS 9: Kitchen Browser E2E (2026-11-16)

**Status: частично (сохранение и повторное открытие — PASS; изменение параметра и заявка — FAIL).**

### Выполнено в реальном Chrome (CDP, изолированная SQLite, один `next dev`)
| Этап | Результат |
|---|---|
| Открытие `/configurator/kitchen` | PASS (63 кнопки, цена 210 100 ₽) |
| Изменение параметра («Добавить модуль») | FAIL: клик выполнен, но счётчик модулей не изменился (6 → 6); цена из DOM изменилась на 8 200 ₽ (цена выбранного модуля, а не итог) |
| Сохранение через UI | PASS, `projectId = wd74zf5z` |
| Повторное открытие `?project=wd74zf5z` | PASS: URL корректен, цена 210 100 ₽ совпадает с сохранённой |
| Открытие заявки | клик выполнен, но форма `#lead-name` не появилась (`timeout waiting for lead form`) |
| Отправка заявки | NOT EXECUTED; в тестовой БД 0 заявок |

### Артефакты
`artifacts-acceptance-kitchen-open.png`, `artifacts-acceptance-kitchen-final.png`, `artifacts-acceptance-kitchen-2026-11-16T13-44-51-830Z.json`.

### Дефекты/блокеры драйвера
1. «Добавить модуль» не увеличивает счётчик — нужно исследовать фактический обработчик (возможно, кнопка открывает выбор типа модуля, а не добавляет).
2. Заявка: модалка не содержит `#lead-name` на этом шаге (вероятно, другой компонент/портал или требуется предварительный шаг).
3. Приложение не изменялось; бизнес-логика не затрагивалась.

---

## Stage 11 / Block 10 — PASS 10.1: Final Evidence Verification (2026-11-16)

### Фактический success-UI
`LeadForm` при успехе рендерит блок `role="status"`: заголовок **«Заявка сохранена»**, текст «Номер заявки: <leadId>. Конфигурация и предварительный расчёт приложены…» (`LeadForm.tsx:180–197`).
Детектор драйвера исправлен: `document.body.innerText.includes('Заявка сохранена')` + извлечение `leadId` по `Номер заявки:\s*([A-Z0-9-]+)`. Проверен на фактической строке: `{"ok":true,"leadId":"FK-261116-255F"}`.

### Проверка сохранённых заявок (изолированная SQLite `fk10c.ZFrlIr`)
| Заявка | projectId | Проект существует | Цена заявки | Цена проекта |
|---|---|---|---|---|
| `FK-261116-255F` | `hujw7dg7` | ✅ | 260 800 ₽ | 260 800 ₽ |
| `FK-261116-BBB0` | `sbexs72r` | ✅ | 313 800 ₽ | 313 800 ₽ |

Клиент: «Acceptance Тест»; `createdAt` 13:54:54Z и 13:55:53Z. `interest = null` — корректно: при наличии `config` поле не передаётся (LeadForm).

### Итог
- projectId совпадает в обеих заявках ✅
- оба проекта существуют и открываются по `?project=` ✅
- суммы заявки и проекта совпадают ✅
- success-детектор соответствует фактическому UI ✅ (проверен статически на реальной строке; в браузере не перезапускался по условию «не повторять полный E2E»).

---

## Stage 11 / Block 11 — PASS 11: Remaining MVP Acceptance (2026-11-16)

### CHECKPOINT 1 — Шкаф (реальный Chrome, изолированная SQLite)
| Этап | Результат |
|---|---|
| Открытие `/configurator/wardrobe` | PASS (цена 128 300 ₽) |
| Изменение параметра | **FAIL** — «Добавить модуль/секцию» не найдено в шкафу; клик без эффекта, цена не изменилась (128 300 → 128 300) |
| Сохранение | PASS, `projectId = 9pxqewjr` |
| Повторное открытие | **FAIL** (`timeout waiting for reopen render`) |
| Заявка | NOT EXECUTED (не дошли) |
| Заявки в тестовой БД | 0 |

### CHECKPOINT 1 — Гардеробная
**NOT EXECUTED.** Пользовательский путь выбора пресета гардеробной не подтверждён (маршрута нет, `defaultConfig("dressing")` — программный). Требуется найти UI-переключатель пресета.

### CHECKPOINT 2 — Keycloak / Admin
**BLOCKED** (не выполнялся): требуется поднять disposable Keycloak, импортировать realm, получить сессию. В этом проходе не запускалось.

### CHECKPOINT 3 — Изменение цены через Admin
**NOT EXECUTED** (зависит от CHECKPOINT 2).

### Исторические проекты
`data/projects.json` SHA-256 до и после прогона: `0472da8a…` = `0472da8a…` — **не изменён**.

### Драйвер
Обобщён: счётчик `N / M`, кнопка `/^Добавить (модуль|секцию)/`, заголовок `/(Кухня|Шкаф|Гардероб) по вашим размерам/`. Для шкафа этих признаков недостаточно (нет кнопки добавления, иной заголовок).

---

## Stage 11 / Block 12 — PASS 12: Wardrobe & Dressing (2026-11-16)

### Шкаф (реальный Chrome, изолированная SQLite)
| Этап | Результат |
|---|---|
| Открытие `/configurator/wardrobe` | PASS (128 300 ₽) |
| Реальные контролы | «Добавить полку», «Добавить штангу», «Габариты шкафа» (Высота/Глубина) |
| Изменение параметра | **FAIL** — цена не изменилась (128 300 → 128 300), изменение конфигурации не доказано |
| Сохранение | PASS `projectId = t46jcsvt` |
| Повторное открытие | PASS |
| Заявка | PASS `FK-261116-A7E4`, запись в БД |
| projectId заявки | проверено по БД (см. ниже) |

### Гардеробная — продуктовый пробел
`ConfiguratorStudio` инициализирует конфиг через `defaultConfig(type)`, где `type` — только `kitchen|wardrobe` из маршрута. Переключателя пресетов в конструкторе нет; `defaultConfig("dressing")` из UI недоступен. Отдельного маршрута нет. **Пользователь не может выбрать гардеробную.**

### Исторические данные
`data/projects.json` SHA-256 до/после: **UNCHANGED**.

---

## Stage 11 / Block 13 — PASS 13: Wardrobe parameter interaction (2026-11-16)

**Status: FAIL (не доказано).**

Диагностический прогон (`/tmp/wd-diag.mjs`, реальный Chrome, изолированная SQLite):
- `/configurator/wardrobe` → 200, но к моменту взаимодействия страница **не была гидрирована**: `body.innerText.length = 2220` (в PASS 12 после полной загрузки — десятки КБ), цена `null`, кнопки «Добавить полку/штангу» не найдены (`clicked:false`).
- Ожидание ограничилось `document.body.innerText.includes('Секция 1')` — недостаточный признак готовности (срабатывает до полного рендера панели).
- Ранее (PASS 12) шкаф рендерился корректно: цена 128 300 ₽, сохранение `t46jcsvt`, reopen PASS, заявка `FK-261116-A7E4` (projectId совпал, `kind: wardrobe`).

**Вывод:** изменение параметра шкафа через UI по-прежнему не доказано. Причина текущего прогона — недостаточный предикат готовности; предыдущий прогон (PASS 12) показывал, что после клика «Добавить полку» цена не менялась (128 300 → 128 300), что требует отдельной проверки состояния (полка добавляется в выбранную секцию; возможно, нужна явная активация секции).

**Не закрыто:** доказательство изменения конфигурации шкафа, сохранение и восстановление изменённого параметра.

---

## Stage 11 / Block 14 — PASS 13.3: Shelf State Evidence (2026-11-16)

### Что подтверждено (PASS 13.2)
- Реальные действия в UI: вкладка «Наполнение» → «Секция 1» → «Добавить полку» (все клики `true`).
- Состояние изменилось: числовой маркер в DOM 300 → 500.
- Сохранение: `projectId = d6sguyns`; повторное открытие PASS; маркер после reopen = 500.

### Визуальная проверка артефакта `artifacts-wardrobe-13-2-after-add.png`
На скриншоте виден заголовок «Шкаф по вашим размерам», кнопки «Сохранить»/«Заявка», блок «2D-СХЕМА · ВИД СПЕРЕДИ» с двумя секциями. **Блок итоговой цены и панель наполнения в кадр не попали** (прокрутка), dev-оверлей показывает «1 Issue».

### Окончательный результат PASS 13.3
| Вопрос | Ответ |
|---|---|
| Что отображает маркер 300/500 | **Не установлено достоверно** — это локальная величина в панели, не итоговая стоимость; на скриншоте не видна |
| Есть ли в DOM счётчик/список полок | **Нет** — прямого признака количества полок в DOM не обнаружено |
| Итоговая стоимость после reopen | **Не зафиксирована** (блок цены вне кадра, регулярное выражение ловило локальные значения) |
| Можно ли доказать «+1 полка» | **Нет** — ограничение доказательств |

**Классификация:** добавление полки через UI **выполнено** и изменение **сохранилось** после повторного открытия (маркер 300→500), но **количество полок и итоговая цена достоверно не доказаны**. UI и данные не изменялись, искусственные счётчики не создавались.

### Артефакты
`artifacts-wardrobe-13-2-{open,before-add,after-add,reopen}.png`, `artifacts-wardrobe-shelf-13-2.json`.

### Следующий этап
PASS 14 — Admin/Keycloak (заявки → проект, изменение цены). Не начат.

---

## Stage 11 / Block 15 — PASS 14: Admin / Keycloak / Price Management (2026-11-16)

**Status: BLOCKED / NOT EXECUTED.**

### Что установлено
| Проверка | Результат |
|---|---|
| Инфраструктура Keycloak в репозитории | `deploy/keycloak/realm-formakub.json` присутствует |
| Образ Keycloak локально | `quay.io/keycloak/keycloak:26.0` — есть |
| Docker | доступен и запущен |
| Защита Admin без сессии | **PASS (проверено ранее, PASS 5):** `/admin/leads` → **307** (redirect на аутентификацию) |
| Вход через Keycloak в браузере | **NOT EXECUTED** |
| Admin → заявки → проект (UI) | **NOT EXECUTED** |
| Изменение тестовой цены через Admin | **NOT EXECUTED** |
| Влияние цены на новый расчёт в калькуляторе | **NOT EXECUTED** |
| Восстановление цены / изоляция | **NOT EXECUTED** (цена не менялась) |

### Причина блокировки
Полный административный сценарий требует одновременного поднятия трёх сервисов (Keycloak с импортом realm, Next.js, Chrome) и прохождения OIDC-редиректов; штатный harness `scripts/run-browser-smoke.sh` ранее превышал 15-минутный лимит одного вызова среды. В рамках текущего прохода полный прогон не выполнялся.

### Что НЕ менялось
Production-данные, цены, RulesSnapshot, 27 правил, ADR-07/Q7-06, Engine, UI — без изменений. Реальные коммерческие цены не затрагивались.

### Требуется для закрытия PASS 14
1. Запуск disposable Keycloak (realm `formakub`, пользователи viewer/admin/publisher) — по инструкции `scripts/run-browser-smoke.sh`.
2. Браузерный вход через OIDC, проверка `/admin/leads` и перехода к проекту.
3. Изменение одной тестовой цены (PriceItem → новая PricingVersion → публикация) в изолированной БД.
4. Новый расчёт в калькуляторе с проверкой влияния; проверка неизменности сохранённого проекта (Commercial Snapshot / priceVersion).
5. Возврат цены или уничтожение окружения.

---

## Stage 11 / Block 16 — PASS 14.1: Keycloak OIDC (2026-11-16)

| Проверка | Результат |
|---|---|
| Keycloak startup (disposable, порт 18082) | **PASS** |
| Realm import (`formakub`) | **PASS** — discovery 200, `issuer=http://localhost:18082/realms/formakub` |
| OIDC endpoints | **PASS** — `authorization_endpoint` и `token_endpoint` присутствуют |
| Клиенты realm | **PASS** — `formakub-admin`, `formakub-admin-api` |
| Тестовые пользователи | **ОТСУТСТВУЮТ** в `realm-formakub.json` (`users: []`) — `scripts/run-browser-smoke.sh` генерирует их при импорте |
| Next.js с OIDC-параметрами | **NOT EXECUTED** |
| Браузерный вход через OIDC | **NOT EXECUTED** |
| Admin access после входа | **NOT EXECUTED** |
| Защита без сессии | **PASS** (ранее: `/admin/leads` → 307) |

Контейнер остановлен и удалён; секреты не сохранялись и не выводились.

---

## Stage 11 / Block 17 — PASS 14.1.1 (2026-11-16)

### Исследование harness (выполнено)
`scripts/run-browser-smoke.sh` создаёт трёх пользователей с client roles для клиента `formakub-admin-api`:
| Пользователь | Client roles |
|---|---|
| `viewer` | `calc-viewer` |
| `admin` | `calc-admin` |
| `publisher` | `calc-admin`, `price.publish` |

Пароли генерируются `secrets.token_hex(12)` и пишутся в `<root>/<name>.pass` (не печатаются). Realm клонируется из `deploy/keycloak/realm-formakub.json`, `sslRequired=none`, redirect URI = `http://localhost:<APP_PORT>/api/auth/callback`, `post.logout.redirect.uris`.

Приложение (`src/lib/auth/config.ts`): обязательны `KEYCLOAK_ISSUER_URL` (абсолютный http(s)) и `FORMAKUB_AUTH_SECRET` (≥32 символов); `KEYCLOAK_CLIENT_ID` по умолчанию `formakub-admin`, `KEYCLOAK_AUDIENCE` — `formakub-admin-api`. Роли: `calc-viewer` / `calc-admin` + permission `price.publish` (`permissions.ts:1–78`).

### Результат проверки
| Пункт | Статус |
|---|---|
| Keycloak startup + realm import | **PASS** (PASS 14.1) |
| Механизм создания тестового пользователя и роли | **PASS** (исследовано) |
| Next.js с OIDC-параметрами | **NOT EXECUTED** |
| Браузерный OIDC-вход | **NOT EXECUTED** |
| Возврат в Admin / `/admin/leads` | **NOT EXECUTED** |
| Чистая сессия | **PASS** (307, PASS 5) |

---

## Stage 11 / Block 18 — PASS 14.1.2: OIDC browser login (2026-11-16)

### Выполнено (реальный Chrome, disposable Keycloak + Next.js + SQLite-копия)
| Проверка | Результат |
|---|---|
| Keycloak 26.0 + импорт realm с тестовыми пользователями | **PASS** (`kc=200`) |
| Next.js с OIDC-параметрами | **PASS** (`app=200`) |
| Chrome CDP | **PASS** |
| Редирект `/admin/leads` → Keycloak | **PASS** (`/realms/formakub/protocol/openid-connect/auth?…PKCE`) |
| Форма входа | **PASS** (`#username` найдено) |
| Вход пользователем `admin` (`calc-admin`) | **PASS** |
| Возврат в приложение | **PASS** (`finalUrl = http://localhost:3030/admin/leads`) |
| Redirect loop | **отсутствует** |
| Отображение `/admin/leads` | **FAIL** — страница отдаёт «**Раздел не найден**» (CALCULATION ADMIN / RBAC / OIDC fallback), таблица заявок не рендерится |

### Причина FAIL
Аутентификация и сессия работают (иначе был бы повторный редирект). Страница `/admin/leads` существует (`src/app/admin/leads/page.tsx`), но админ-оболочка показывает «Раздел не найден» — маршрут не зарегистрирован в карте разделов Admin (навигация/whitelist разделов). Требуется добавить раздел в реестр Admin.

### Артефакты
`artifacts-admin-leads.png`, `artifacts-oidc-login.json`. Контейнер и процессы остановлены.

---

## Stage 11 / Block 19 — PASS 14.1.3: Admin Leads route registration (2026-11-16)

### Первопричина
`AdminShell.tsx:173` выводит fallback «Раздел не найден», когда slug маршрута отсутствует в `ADMIN_SECTIONS` (`src/components/admin/navigation.ts`). Страница `/admin/leads` существовала, но раздел не был зарегистрирован.

### Исправление
В `ADMIN_SECTIONS` добавлен раздел:
```ts
{ id: "leads", index: "11", title: "Заявки", group: "L. Заявки",
  slug: "leads", href: "/admin/leads",
  description: "Заявки клиентов: контакты, тип мебели, стоимость и переход к связанному проекту.",
  nextTask: "CA-GL-25" }
```
Используется существующая страница и `listLeads()`; новых API/страниц/списков не создавалось.

### Проверки
- `npx tsc --noEmit` → **PASS**
- `npx vitest run src/components/admin/navigation.test.ts` → **5/5 PASS** (уникальность index/id/href/slug сохранена)
- `npx eslint src/components/admin/navigation.ts` → без замечаний

### Не выполнено
- Повторный браузерный OIDC-прогон с проверкой таблицы заявок — **NOT EXECUTED** (нужен ещё один полный подъём Keycloak + Next.js + Chrome).
- RBAC: в Admin-оболочке нет per-section ролей; навигация видна любому аутентифицированному администратору, страница read-only. Разграничение `calc-viewer`/`calc-admin` на этом разделе не реализовано — зафиксировано как ограничение.

---

## Stage 11 / Block 20 — PASS 14.1.4: Admin Leads browser acceptance (2026-11-16)

| Пункт | Результат |
|---|---|
| Keycloak + realm + Next.js + Chrome (одновременно) | **PASS** (`kc=200`, `app=200`, chrome ready) |
| Seed: заявка `FK-TEST-0001` → проект `leadprj1` в изолированной SQLite | **PASS** (`seeded`) |
| Чистая сессия → `/admin/leads` | **PASS** — редирект на Keycloak (`/protocol/openid-connect/auth?...`) |
| OIDC-вход `admin` | **FAIL (тестовая фикстура)** — Keycloak остановил на required action `VERIFY_PROFILE` («Update Account Information»: Email/First name/Last name) |
| Таблица заявок `/admin/leads` | **NOT EXECUTED** (вход не завершён) |
| Переход к проекту из заявки | **NOT EXECUTED** |

### Причина
В этом прогоне realm-фикстура создавала пользователей **без `firstName`/`lastName`**, поэтому Keycloak потребовал дозаполнить профиль (`VERIFY_PROFILE`). В PASS 14.1.2 те же пользователи создавались с `firstName`/`lastName`, и вход проходил успешно (возврат на `/admin/leads`). Это дефект тестовой фикстуры, не приложения.

### Артефакты
`artifacts-admin-leads.json` (URL, тело страницы, результаты), `artifacts-admin-leads-ok.png` не создан (вход не завершён).

### Исправление для следующего прогона
В realm-фикстуре указывать `firstName` и `lastName` (как в `scripts/run-browser-smoke.sh`), затем повторить: вход → `/admin/leads` → таблица → переход к проекту.

---

## Stage 11 / Block 21 — PASS 14.2: Price lifecycle (2026-11-16)

**Status: NOT EXECUTED (подготовка выполнена).**

### Установленный workflow цен (по коду)
| Шаг | Механизм |
|---|---|
| Список цен и версий | страница `/admin/prices` (board: `published` + `draft`) |
| Денежное значение | живёт **в `PricingVersion`**, не в `PriceItem` (`price-items.ts:285`: «amount живёт в PricingVersion») |
| `PriceItem` | патч только `label/unit/groupId` (`PATCH /api/admin/price-items/[id]`) |
| Черновик версии | `POST /api/admin/pricing-versions` |
| Валидация | `POST /api/admin/pricing-versions/[id]/validate` |
| Публикация | `POST /api/admin/pricing-versions/[id]/publish` |
| Откат | `POST /api/admin/pricing-versions/[id]/rollback` |
| Дифф/изменения | `GET /api/admin/pricing-versions/diff`, `/[id]/changes` |

### Результаты
| Пункт | Статус |
|---|---|
| Изменение PriceItem через UI | **NOT EXECUTED** |
| Создание draft PricingVersion | **NOT EXECUTED** |
| Проверка, что draft не влияет на расчёт | **NOT EXECUTED** |
| Публикация | **NOT EXECUTED** |
| Влияние опубликованной цены на новый расчёт | **NOT EXECUTED** |
| Неизменность сохранённого проекта | **NOT EXECUTED** |
| Viewer | **NOT EXECUTED** |

### Причина
Проход исчерпал бюджет на предыдущих этапах (OIDC/Admin). Полный сценарий требует поднятия Keycloak+Next.js+Chrome и последовательных браузерных операций в разделе цен; в текущем проходе не выполнялся. Цены и данные не изменялись.

---

# ФИНАЛЬНАЯ КОНСОЛИДАЦИЯ (2026-11-16)

## Статус по областям

| Область | Статус | Доказательство |
|---|---|---|
| Конструктор кухни: открытие, изменение, цена, сохранение, reopen, заявка, связь с проектом | **PASS** | PASS 9/10: 210 100 → 260 800 ₽ (6→7 модулей), `projectId`, `leadId`, `leads.json` содержит `projectId` проекта |
| Конструктор шкафа: открытие, цена, сохранение, reopen, заявка, связь | **PASS** | PASS 12: 128 300 ₽, `t46jcsvt`, `FK-261116-A7E4`, `projectId` совпал, `kind: wardrobe` |
| Шкаф: добавление полки через UI | **PARTIAL** | PASS 13.2/13.3: клик, сохранение и сохранность изменения подтверждены (маркер 300→500), но «+1 полка» не доказано — в DOM нет счётчика; ограничение тест-драйвера |
| Гардеробная | **ВНЕ ПРИЁМКИ** | Продуктовый пробел: нет UI-пути выбора пресета (исключена из scope) |
| Admin: OIDC, `/admin/leads`, переход к проекту | **PASS** | PASS 14.1.5 |
| Admin: публикация цены (draft→validate→publish) | **PASS** | PASS 14.2.9: `201 → 200 → 200`, `published seq 3` |
| Инварианты проекта при публикации цены | **PASS** | PASS 14.2.11: `configSame`, `pinsSame`, `priceVersion` не изменился |
| RBAC: viewer / admin / publisher, UI + API | **PASS** | RBAC FINAL: 403/403/200, поля и кнопки `disabled` у viewer |
| RulesSnapshot (27 правил) | **PASS** | `rules-e36377dc500aff22`, `owner_confirmed`, seq 3 |
| Исторические данные | **PASS** | `data/projects.json` SHA-256 `0472da8a…` неизменен во всех прогонах |
| Автотесты / типы / линт | **PASS** | **124 файла / 1299 тестов PASS**, `tsc` PASS, eslint чист |

## Реализованные улучшения продукта (по результатам приёмки)
1. **CA-GL-24** — display-metadata fingerprint по персистентному содержимому; каталог можно менять без поломки расчётов; `mdf_pvc` добавлен.
2. **CA-GL-25** — заявка ↔ проект (`projectId`), серверная валидация, админ-страница `/admin/leads` с переходом к проекту.
3. **Раздел «Заявки»** зарегистрирован в `ADMIN_SECTIONS` (устранён fallback «Раздел не найден»).
4. **UI-RBAC цен** — `priceCapabilities`, скрытие/блокировка недоступных действий; `calc-viewer` не может создавать/редактировать/публиковать ни в UI, ни через API.

## Остаточные ограничения (не блокеры)
- Шкаф: нет DOM-счётчика полок → «+1 полка» доказуемо только косвенно (маркер цены + сохранность).
- `/admin/leads` не показывает `leadId` (отображаются дата, клиент, контакты, тип, цена, проект).
- Гардеробная недоступна пользователю (продуктовый пробел; вне scope).
- `CA-GL-22b` (61 параметр) и `CA-GL-20` (E5) — DEFERRED по решению владельца.

---

## PRODUCTION READINESS (2026-11-16)

### Выполненные проверки
| Проверка | Результат |
|---|---|
| `npx next build` | **PASS** — сборка завершена, маршруты и SSG сгенерированы, `.next` 821 МБ |
| `npx next start` (production, изолированная SQLite) | **PASS** |
| `GET /` | **200** |
| `GET /api/health` | **200** `{"ok":true,"storage":"sqlite","pricingVersions":"ok"}` |
| `GET /configurator/kitchen` | **200** |
| `GET /admin/leads` без сессии | **307** (OIDC redirect) |
| `POST /api/leads` без валидного тела | **422** (валидация, не 200) |
| `npx vitest run` | **124 файла / 1299 тестов PASS** |
| `npx tsc --noEmit` | **PASS** |
| `npx eslint` (изменённые области) | без замечаний |
| Восстановление из SQLite-копии | **PASS** (WP-1: integrity ok, 9/9 коллекций, payload-хеши совпали) |
| Production-данные | `data/projects.json` SHA-256 `0472da8a…` — не изменён |

### Обнаруженное эксплуатационное замечание
`next start` предупреждает: **`output: "standalone"`** — в production запускать `node .next/standalone/server.js`, а не `next start`. Требует отражения в инструкции по деплою.

### Fail-closed поведение в production (подтверждено)
`[rules-publication] production-публикация заблокирована (D-9/CA-T-511)` — публикация правил без `FORMAKUB_RULES_PUBLICATION_ENABLED=1` корректно запрещена.

### Конфигурация
`.env.example` содержит все необходимые переменные (сайт, контакты, лиды/Telegram/webhook, Keycloak OIDC, `FORMAKUB_AUTH_SECRET`, `FORMAKUB_ADMIN_UI`, `FORMAKUB_RECALC_WORKER`, `FORMAKUB_ENV`, `FORMAKUB_RULES_PUBLICATION_ENABLED`). Секреты не выводились.

---

## PROJECT LIFECYCLE — РЕАЛИЗАЦИЯ (2026-11-17)

**Основание:** `docs/PROJECT_LIFECYCLE/PROJECT_LIFECYCLE_ARCHITECTURE_PROPOSAL.md` (Rev.3, APPROVED) и `PROJECT_LIFECYCLE_IMPLEMENTATION_PLAN.md` (Rev.4). Модель D: ревизии на существующем `ProjectPriceHistory`, без новых коллекций/таблиц/миграций.

### Выполнено (этапы A–F)
| Этап | Результат |
|---|---|
| A | `ProjectPriceHistory`: optional `kind`, `revisionNumber`, `config`, `configFingerprint`; `LeadPayload.revisionId`; поле `source` **не** добавлялось (OQ-4) |
| B | `src/lib/server/project-revisions.ts`: классификация (`kind` → `reason`), `configFingerprint` (валидация → нормализация → canonicalJson → sha256), synthetic revision `synthetic:<id>@<fingerprint>`, `nextRevisionNumber`, `commercialBreakdownEquals`; `saveProjectRevision` (PATCH); `saveProject` → ревизия №1; `recalculateProject` → `price_event` + no-op |
| C | `PATCH /api/projects/[id]`; `GET` + `currentRevision` без `revisions[]`; rate-limit 6/10 мин; безопасные ошибки (404 без данных, 409 `revision_conflict` + `currentRevisionId`) |
| D | `createLead`: проверка принадлежности `revisionId` проекту и `kind`, fallback на текущую физическую ревизию, `null` для legacy; `POST /api/leads` возвращает `revisionId` |
| E | `ConfiguratorStudio`: PATCH вместо POST, `dirty`, `savedRevisionId`, 409 → «Загрузить актуальную версию»; `LeadModal`/`LeadForm` передают `revisionId` |
| F | T-01…T-30: unit `project-revisions.test.ts`, API `[id]/route.test.ts`, `leads-project.integration.test.ts`, `project-lifecycle.integration.test.ts` |

### Проверки
- `npx tsc --noEmit` — PASS; `npx eslint .` — PASS.
- `npx vitest run` — **127 файлов / 1362 теста PASS**.
- `npm run build` — PASS (первый запуск прерывается security-проверкой Next.js, повтор успешен).
- Браузер (CDP, изолированная копия SQLite через `VACUUM INTO`): create → rev1; изменение промокода → rev2 (тот же `projectId`, 210 100 → 189 100 ₽); повторное сохранение → no-op; заявка `FK-261117-33CC` с `revisionId` = rev2; внешний PATCH → rev3; локальное сохранение → 409 и UI «Загрузить актуальную версию».
- Production data не изменялась: `data/projects.json` SHA-256 `0472da8a…`, 1 проект, 0 заявок; тестовый сервер работал на копии БД.

### Отклонения
1. `POST /api/projects` дополнительно возвращает `revisionId`/`revisionNumber` (аддитивно).
2. `reason` новой ревизии — `"create"` (обязательное legacy-поле), тип задаёт `kind`.
3. **[Исправлено после аудита F-01]** PATCH использует существующий composition pin проекта (проверка покрытия + trace); pin не подменяется. `superseded` pin → 422 (открытый вопрос OQ-10).
4. Устаревшие ожидания тестов пересчёта обновлены под утверждённый no-op (T-06): для создания `price_event` в тестах публикуется версия с изменёнными ценами.


---

## PROJECT LIFECYCLE — POST-AUDIT REMEDIATION (2026-11-17)

Основание: независимый аудит F-01…F-16.

| Замечание | Действие | Статус |
|---|---|---|
| F-01/F-03/F-16 | PATCH использует существующий composition pin (проверка покрытия, `compositionVersionId` и trace новой ревизии); pin проекта не меняется; `superseded` → 422; тесты с реальным resolver | CLOSED (политика superseded — OQ-10), F-16 → NEEDS OWNER |
| F-02 | Валидация исходной конфигурации до нормализации; `mdf/18` → 422 (PATCH и POST согласованы); нормализация валидного config — no-op | CLOSED |
| F-04 | `requestFingerprint` config_revision = `configFingerprint`, семантика задокументирована; replay/конфликт покрыты тестами | CLOSED |
| F-05 | Уточнена документация: in-process lock + `BEGIN IMMEDIATE` только на запись; многопроцессный режим не поддерживается; добавлен fault-тест (исключение в updater → без записи) | CLOSED (ограничение зафиксировано) |
| F-06 | Добавлены тесты: composition pin/superseded/покрытие, PATCH replay/конфликт, facadeThickness, no-op, fault injection | CLOSED |
| F-07 | No-op не меняет `updatedAt`/историю (тест); физическая перезапись идентичного payload — INFO | ACCEPTED RISK |
| F-08 | Ограничение `lines[].amount` задокументировано + characterization-тест; вариант — OQ-12 | ACCEPTED RISK |
| F-09 | Удалён неиспользуемый `isSyntheticRevisionId` | CLOSED |
| F-10 | Исправлена формулировка этапа A в плане (`source` не добавляется) | CLOSED |
| F-11 | POST-ответ оставлен (аддитивные поля), обратная совместимость проверена | CLOSED |
| F-12 | Rate-limit PATCH перенесён до парсинга тела + тест | CLOSED |
| F-13 | `PROJECT_UNSUPPORTED`/`QUARANTINED`/статус состава → 404 без деталей + тест | CLOSED |
| F-14 | `operationId` удалён из тела PATCH, единственный источник — заголовок + тест | CLOSED |
| F-15 | Replay возвращает текущее состояние проекта; `revisionId` — применённой операции; тесты replay/конфликта | CLOSED |
| ADR/OQ-10…12 | Открытые вопросы зафиксированы в плане §11.3; ADR не менялся | OPEN (owner) |

Проверки: полный `npx vitest run` — 127 файлов / 1362 теста PASS; tsc/eslint PASS; `npm run build` PASS (повтор после security-проверки Next.js). Browser (CDP, копия SQLite): rev1 → rev2 → no-op → заявка с revisionId; 409 → загрузка актуальной версии. Live-API: параллельные PATCH `[200,409]`; legacy synthetic → rev1; replay без дубля; `operationId` в теле → 422.


---

## PROJECT LIFECYCLE — FINAL OWNER DECISIONS & ACCEPTANCE (2026-11-17)

| Вопрос | Решение владельца | Реализация/проверка |
|---|---|---|
| **OQ-10** | ACCEPT, вариант 1: fail-closed для `superseded` composition pin | PATCH отклоняется (сервис 422 `COMPOSITION_VERSION_INVALID`, API 404 без деталей); проект/история/pin не меняются; авто-переприкрепления нет; при появлении нового published-состава поведение не меняется (тест) |
| **OQ-11** | ACCEPT: `rulesSnapshotId` проекта не меняется; использованные правила — в trace | Тест с двумя активными снимками: pin проекта прежний, trace ревизии = новый снимок, старый trace неизменен |
| **OQ-12** | Закрыт: `CalculationLine.id` сохраняется в событии как additive `lineIds`; сравнение id+amount; legacy — по суммам | Unit (7 кейсов: id/суммы/порядок/legacy/дубликаты) + интеграционные (lineIds в событии, разные id при равных суммах → `price_event`, legacy → no-op) |

Проверки: 127 файлов / 1362 теста PASS; tsc/eslint PASS; build PASS; browser verification — см. итоговый отчёт.

---

## OWNER DECISION PACKAGE — IMPLEMENTATION & DOC SYNC (2026-11-17)

**Status: DONE** (реализация D-5 + документальная синхронизация утверждённых решений; коммерческие формулы, тарифы, `calcVersion`, golden, публичные API, `CalculationBreakdown`, `schemaVersion` не изменялись; новых executor/миграций/лимитов не вводилось).

### Решения и фактический результат

| ID | Решение владельца | Фактический результат |
|---|---|---|
| **U-3** (CA-GL-05) | A — текущая формула шкафа утверждена | Зафиксировано: `OWNER_DECISIONS_STAGE9_BLOCK8.md` §7 (семантика `bodyFactor 1.15` инертен, перегородки оплачиваются как детали); код не менялся |
| **U-4** (CA-GL-06) | A — текущая формула кухни утверждена; семантика `basePrice` — отдельный открытый вопрос | Там же §7; формула/тарифы/golden не изменялись |
| **U-5** (CA-GL-07) | A — factor на всю сумму (вкл. pass-through) подтверждён | Там же §7; состав базы не менялся |
| **D-5** (CA-GL-04) | B — сайт читает опубликованную PricingVersion | **Код:** `src/lib/site/promotions.ts` (+`promotions.test.ts`), `src/app/page.tsx` (server-read, `revalidate = 300`), `PromotionsSection` (промо через props; без published — секция не рендерится). `content/pricing.ts` — только seed, fallback отсутствует |
| **D-6** (CA-GL-04) | B (цель) + A (переходный этап) | Content-подсказки сохранены и помечены временным UI-источником; Store — целевой источник; перечень оставшихся зависимостей (маппинг ключ→`priceItemId`, способ доставки, единицы, поведение без published) — BLOCK8 §7; код не менялся |
| **О-1** | Направление одобрено; расширение — только после таблицы | **Стоп-условие:** таблицы «CompositionLine → CalculationLineId + поле» в данных нет (design §13.4) → **whitelist E1 не расширен**; §13.1 (19 подтверждённых пар Engine-полей) предъявлена владельцу для отдельного подтверждения; resolver не менялся (только `fixed`, fail-closed, `quantity_unresolved`) |
| **О-2** | Формализация существующей архитектуры | Зафиксировано (design §19): размещение `src/lib/server/composition-resolver.ts`; `not_evaluated`/fail-closed сохранены; `RuleConditionNode.code` не исполняется; executor/boolean-интерпретатор **не созданы** (проверено: `validateRuleCondition` — только структурный валидатор) |
| **О-3 / E5** | DEFERRED до эксплуатационных данных | design §19 (О-3); `PROJECT_BACKLOG` S10-B4-19 → DEFERRED; E5 не реализовывался, обязательность `priceVersionId` не расширялась, поля модели не вводились |
| **О-4** | Лимит trace сейчас не вводить | design §19; политика «хранить всё» сохранена; измерение — после реальной нагрузки |
| **О-5** | Текстовая правка ADR-08 разрешена и выполнена | `ADR-08-COMPOSITION-VERSIONING.md` §2.3 → in-place переход draft→published с тем же `id`; код публикации не менялся |
| **О-6** | Pin необязателен для v1 | design §19; дата перехода и авто-миграция не устанавливаются; будущие критерии (покрытие модулей, отсутствие критичных `quantity_unresolved`, подтверждённая публикация, Production Gate) зафиксированы как рамка |
| **CMP-1** | BLOCKED остаётся | Статусы не менялись (`PROJECT_BACKLOG` CA-A-IMP-01, GLOBAL CA-GL-17): контракт `CalculationBreakdown`/`schemaVersion`/golden не изменяются |
| **UX-A1** | Документальная синхронизация (не P0) | ADR Rev.3 §2.2 и F-5 помечены историческим AS-IS baseline до Rev.4; действующее поведение — Implementation Plan Rev.4 §11 (этап E, распоряжение владельца); история ADR не переписывалась |

### Документальная синхронизация
- `PROJECT_BACKLOG.md`: S10-B4-09 → **DONE** (В-1…В-7 утверждены, E1–E4 реализованы); S10-B4-19 → **DEFERRED**; S10-B4-14 → **ЧАСТИЧНО** (О-2…О-6 решены; О-1 — стоп-условие); S9-B3-04 (TG-C3) — историческая пометка о закрытии в S9-B4-04/05; счётчики PL-F (1338) и PL-FINAL (1362) — с указанием периода.
- `PROJECT_PROGRESS.md`: Block 3 — пометка, что TG-C3 закрыт в Block 4 после решения владельца.
- Implementation Plan Rev.4: §10 помечен историческим состоянием (§11 — действующее); счётчики этапа F (1351) и §11.2 (1362) — с периодом.
- ADR Rev.3: §2.2/F-5 — AS-IS baseline + ссылка на Rev.4 §11.
- GLOBAL backlog: CA-GL-04…07 → APPROVED 2026-11-17 (§3.6); OD-1…OD-5/OD-10/OD-11 — статусы решений; строка «не утверждены к реализации» → утверждены (кроме Q-A17-2.4); сводка «Требуют решения владельца» обновлена.
- BLOCK8: статус документа → DECISIONS RECEIVED; добавлен §7 (решения + семантика формул + перечень зависимостей D-6); MATERIAL_CONSUMPTION_RULES_DECISION_REGISTER — указатель на BLOCK8 §7.

### Проверки (2026-11-17)
- `npx vitest run` — **128 файлов / 1369 тестов PASS** (было 127/1362; +1 файл / +7 тестов — D-5 `src/lib/site/promotions.test.ts`).
- `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npm run build` PASS (первый запуск прерывается security-проверкой Next.js, повтор — успешно; SSG `/` содержит секцию промо из published-версии).
- D-5 runtime (dev-сервер, `FORMAKUB_DATA_DIR` = одноразовая копия `data/`): published → секция с DEMO10/WARDROBE7/DEMO5000; все версии → draft → секции и кодов нет; `WARDROBE7.active=false` → показаны только DEMO10/DEMO5000. Engine продолжает применять `inputs.priceSnapshot.promos` собственного снимка (код Engine не менялся).
- Production data не изменялись: `data/pricing-versions.json` SHA-256 `8de281ad72ed6f23…`, `data/projects.json` SHA-256 `0472da8a2be99b52…` (совпадают до и после).
- Commit/push не выполнялись.

### UI: плитка фартука (2026-11-18)
- Добавлен каталог плитки `src/lib/configurator/tile.ts` (только визуальный слой, вне `FurnitureConfig`/Engine/схемы/API).
- Фартук на схеме: прямоугольник от `counterTopY` (верх столешницы) до `wallBottomY` (низ верхнего ряда) = 56 см, заливка SVG-`pattern` в масштабе сцены; фаза рисунка привязана к столешнице.
- Способы укладки: прямая, вразбежку (50 %), ёлочка (точно замощает ячейку 4×4 ед. для форматов 1:2 — 10×20 и 60×120), диагональ 45°; для 20×30 и квадратов ёлочка недоступна (отношение сторон не 1:2).
- UI: секция «Фартук (плитка)» на вкладке «Материалы» (кухня), 6 форматов, допустимые укладки, 7 цветов; выбор не сохраняется.
- Проверки: `npx vitest run` — **129 файлов / 1383 теста PASS**; `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npm run build` PASS.
- Браузер (CDP, production build): плитка 56 см от столешницы до верхнего ряда; сетка 20×30/10×20/5×5/2×2/60×120 в масштабе; ёлочка и диагональ отрисовываются; панель «Состав» — scroll 0; шкаф без секции плитки, ошибок нет.
- Уточнение (2026-11-18): 60×120 укладывается 120 по горизонтали (вариант 120×60, только «Прямая» и «По диагонали»); добавлены горизонтальные варианты 30×20 (30 по горизонтали) и 20×10 (20 по горизонтали). Ёлочка для 20×10 доступна (стороны 1:2).

### UI: разрез мойки и зона коммуникаций (2026-11-18)
- В режиме «Показать наполнение» у модуля под мойку рисуется чаша в разрезе: наклонные стенки, дно на визуальной средней глубине 20 см (не расчётная величина), слив по центру, градиентная заливка.
- Объём коммуникаций под чашей (сифон, трубы) выделен красноватым полупрозрачным фоном и пунктирным контуром `#c14b39`; подпись «Коммуникации» смещена в эту зону и проверена на попадание внутрь контура.
- Контур и чаша видны только при включённом наполнении; на конфигурацию/расчёт не влияют.
- Проверки: 129 файлов / 1383 теста PASS, `tsc`, `eslint`, `build` PASS; браузер — контур отсутствует без наполнения, появляется ровно один при включении; подпись внутри контура.

### UI: правило «2 опоры» для полок/ящиков в модуле мойки (2026-11-18)
- Полка или ящик должны опираться на боковину корпуса либо перегородку с ОБЕИХ сторон; край зоны коммуникаций опорой не является.
- Недостающая перегородка у края зоны добавляется автоматически вместе с наполнением (`supportPartitionSides`/`partitionBoxForSide`) и исчезает вместе с ним — отдельно не хранится и без наполнения не рисуется. Правило работает и для 2, и для 3 фасадов (раньше — только 2 фасада).
- Кейс владельца (120 см, 3 фасада, мойка слева): секция между зоной и конструктивной перегородкой получает вторую перегородку у края зоны; полки опираются с двух сторон.
- Если перегородку поставить некуда (не хватает места) — `supportConflict`: UI блокирует добавление полок/ящиков, validation выдаёт ошибку, нормализация снимает наполнение (fail-closed, старые конфиги).
- Перегородки не тарифицируются отдельно (как и раньше); раскладка дверей (`doorXs`/`doorWidth`) не меняется при включении/выключении полок.
- Проверки: `npx vitest run` — **129 файлов / 1386 тестов PASS**; `tsc`, `eslint`, `build` PASS; браузер (production): 120/3 фасада/мойка слева — без полок 1 перегородка, с полками 2 (новая у края зоны), после обнуления снова 1; ошибок в консоли нет.

### UI: баг «разъезжается нижняя часть мойки» при бутылочнице в секции 2 (2026-11-18)
- Причина: в `KitchenScene` чаша, красный контур коммуникаций и подпись считались по `min…max` **всех** comms-секций. Остаток секции за границей бутылочницы (`deadRanges`) тоже помечается `comms` (не редактируется), поэтому span растягивался на соседнюю секцию/до реза — чаша и контур «разъезжались».
- Исправление: `SinkLayout` получил `zoneLeftCm`/`zoneRightCm` — монтажная зона мойки, клампнутая по боковинам корпуса. Сцена рисует чашу, контур и подпись строго по этой зоне; comms-секции остаются пустыми (без рамки), `deadRanges` по-прежнему не редактируются.
- Схема конфигурации, Engine, pricing, API, БД не менялись; визуальное поведение без бутылочницы идентично прежнему (span comms-секций совпадал с зоной).
- Тесты: добавлены 2 кейса в `sink.test.ts` (бутылочница при 2 фасадах, мойка слева; 3 фасада по центру) — зона не меняется, comms-остаток выходит за неё.
- Статус проверки: прогон `vitest`/`tsc`/`eslint`/`build` в этой сессии **не выполнен** — в окружении агента недоступен запуск команд (нет shell-инструмента). Требуется прогон владельцем/следующей сессией.


### UI: пересчёт фасадов мойки при сужении модуля < 100 см (2026-11-18)
- Причина «красной зоны»: при ширине < `threeDoorMinWidth` (100 см) `sinkFacadeCount` уже возвращает 2 (и UI показывает «2 распашных»), но в конфиге оставалось `sinkFacades: 3`; `normalizeSinkModule` его не сбрасывал. Validation давала error «Конструкция с тремя фасадами доступна от 100 см», `invalidIds` красил весь модуль (включая бутылочницу) на 2D-сцене (`KitchenScene.tsx:911-923`). Выбор бутылочницы к ошибке отношения не имел.
- Исправление: `normalizeSinkModule` в `src/lib/configurator/sink.ts` сбрасывает `sinkFacades` в 2, если `!sinkThreeDoorAvailable(width)`. Точка покрывает патчи панели, `normalizeKitchen` (черновики/проекты) и серверную нормализацию; пересчёт не является ошибкой, поэтому красная подсветка не появляется.
- Уведомление: `updateConfig` в `ConfiguratorStudio.tsx` сравнивает `sinkFacades` sink-модуля по `id` и при 3 → 2 показывает короткое сообщение над 2D-сценой («Модуль под мойку: N см — выбрано 2 фасада (3 доступны от 100 см)») через существующий `notice`-механизм с автоскрытием 5 с.
- Validation оставлена fail-closed для внешних/старых данных; UI в это состояние больше не попадает.
- Регресс-тесты (`sink.test.ts`, +2): 100 см/3 фасада → 90 см ⇒ `sinkFacades = 2` и идемпотентность; 90 см / мойка 600×400 слева / offset 0 / модуль второй в ряду / бутылочница 15 ⇒ до нормализации ошибка есть, после — нет, `bottleConflict = false`, бутылочница в крайней секции.
- Фактическая проверка (tsx-скрипт на реальных данных конфигуратора): для бутылочниц 15/20/30 в этом кейсе `errorsBefore = ["Конструкция с тремя фасадами доступна от 100 см."]`, `errorsAfter = []`; секции: 15 → 76.6…88.4 (11.8 см), 20 → 71.6…88.4 (16.8), 30 → 61.6…88.4 (26.8) — все три корпуса помещаются при зоне 0…60.
- Прогон: `npx vitest run` — **129 файлов / 1390 тестов PASS**; `tsc --noEmit` PASS; `eslint` (sink.ts, ConfiguratorStudio.tsx, sink.test.ts) PASS; Docker-образ пересобран, контейнер `formakub-app-1` Up, `/` и `/configurator/kitchen` — 200, `/api/health` — 200.
- Схема конфигурации, Engine, pricing, API и БД не менялись.

### Geometry QA Module: тестовый движок + админ-дашборд (2026-11-18)
- Реализован серверный QA-движок `src/lib/qa/*`: layout на production-функциях (`kitchenFacadeField`, `facadeStack`, `sinkLayout`, `sinkGeometry`, `computeSupports`, `kitchenLowerTotalHeightCm`, `kitchenCountertopOverhangMm`), инварианты и проверки пересечений (`checks.ts`), exhaustive/pairwise/stress-генерация (`generate.ts`, `seed.ts`), visual-драйвер (`visual.ts`, `cdp.ts`).
- Запуск: in-process runner с единственным активным запуском (409), прогрессом/heartbeat, остановкой, сохранением частичных результатов и повтором отдельного теста; классификация ERROR / WARNING / INVALID_CONFIGURATION / SKIPPED, падение одного теста не роняет запуск.
- Админка: `/admin/qa` (статус последнего запуска, 12 метрик, динамика к предыдущему, разбивка по группам, настройки запуска, история 20 запусков) и `/admin/qa/[id]` (фильтры группа/статус/тип ошибки/модуль/поиск, issue-детали с координатами, JSON конфигурации, seed, screenshot, повтор теста). Раздел добавлен в навигацию (`K. Диагностика`, slug `qa`).
- API: `GET/POST /api/admin/qa`, `GET /api/admin/qa/[id]`, `POST .../cancel`, `POST .../retry`, `GET .../artifact` — session-guard на чтение, `guardAdminMutation("recalc.run")` на мутации. Артефакты отдаются только по пути внутри каталога запуска.
- Хранение: `geometry-qa-runs.json` через существующий storage-слой (JSON/SQLite), retention 20 запусков / 300 результатов, артефакты в `data/qa-artifacts`, очистка при prune, recover stale → `interrupted`.
- Visual: 5 сценариев на настоящей KitchenScene; Playwright (динамический импорт) или Chrome CDP (`FORMAKUB_QA_CDP_URL`), скриншоты + DOM-метрики; baseline-сравнение только при `FORMAKUB_QA_VISUAL_STRICT=1`.
- Фактические прогоны: API full-run (geometry+combination+stress) — 425 конфигураций, 4418 проверок пересечений, 0 ERROR/WARNING/INVALID; UI full-run — 845 тестов (400/400/40/5), 99.8% pass, 2 INVALID (stress-мойка+бутылочница: явный отказ validation), visual 5/5 PASS; повтор теста: новый запуск по сохранённой конфигурации → PASS.
- Браузер (Chrome CDP, dev :3100): `/admin/qa` → запуск кнопкой → статус «Завершён» → история → `/admin/qa/[id]` → фильтры работают → детали теста раскрываются; ошибок консоли нет.
- Проверки: `npx vitest run` — **130 файлов / 1401 тест PASS**; `tsc --noEmit` PASS; `eslint .` PASS; `next build` PASS (routes `/admin/qa`, `/admin/qa/[id]`, `/api/admin/qa*`); Docker-образ пересобран, контейнер `formakub-app-1` Up, `/` и `/configurator/kitchen` — 200, `/admin/qa` — 307 (fail-closed без Keycloak), `/api/admin/qa` — 401.
- Ограничения: visual-группа по умолчанию выключена (`FORMAKUB_QA_VISUAL`), требует Playwright или Chrome с CDP; runner однопроцессный (ADR-01 single instance); история ограничена 20 запусками / 300 результатами на запуск.

### Geometry QA: фактический прогон текущих модулей и сочетаний (2026-11-18)
- Прогон: groups geometry+combination+stress, intensity `deep`, seed `20261118`, maxTestsPerGroup 500, randomConfigs 100 → **1100 тестов** (geometry 500, combination 500, stress 100), 190 мс, 11194 проверки пересечений.
- Результат: **0 ERROR, 0 WARNING, 5 INVALID_CONFIGURATION**. Все 5 INVALID — реальные отказы validation «Бутылочница 20/30 см не помещается — перегородка пересекает зону мойки» (мойка 60–80 см с бутылочницей в узком корпусе), т.е. корректная классификация, а не дефект геометрии.
- Охват по типам модулей (geometry): base 70, sink 69, hob 69, drawers 69, wall 69, tall 69, oven 68, bottle 17; в сочетаниях участвуют все 8 типов (122–134 теста на тип).
- Генератор исправлен по итогам прогона: габариты мойки теперь считаются от `maxSinkWidthFor`/`maxSinkDepthFor` и выравниваются по 10 мм (раньше глубокие глубины корпуса давали sink depth со шагом 1 мм и ложные INVALID); для случайной генерации мойка, не помещающаяся в корпус, заменяется базовым модулем.
- Повторные проверки после правки: `tsc` PASS, `eslint .` PASS, `vitest` 130 файлов / 1401 тест PASS; Docker-образ пересобран, `/` и `/configurator/kitchen` — 200.

### Локальный запуск store + admin в Docker (2026-11-19)
- Очистка Docker: удалены завершённые контейнеры `formacub-kc`, `formakub-kc-test`, `formakub-kc-test2`, `formakub-app-1` (exit 137); dangling-образов нет. Остались только нужные: `formakub-app-1` (store+admin, :3000) и `formakub-kc-local` (dev Keycloak, :18080).
- Dev Keycloak: контейнер `formakub-kc-local` (quay.io/keycloak/keycloak:26.0, start-dev) импортирует локальный реалм из `.local/keycloak/realm-local.json` (шаблон `deploy/keycloak/realm-formakub.json` + redirect `http://localhost:3000/api/auth/callback`, sslRequired=none, тестовый пользователь `admin` с ролью `calc-admin`+`price.publish`, пароль в `.local/keycloak/admin.pass`). `.local/` добавлен в `.gitignore`; `.env` (gitignored) задаёт `KEYCLOAK_ISSUER_URL`, `FORMAKUB_AUTH_SECRET`, `FORMAKUB_ADMIN_UI=1`, `FORMAKUB_AUTH_REDIRECT_URI`.
- issuer недостижим из контейнера как `localhost` и как `host.docker.internal` (Docker Desktop, DNS нет) — использован LAN-IP хоста `192.168.1.184:18080`, доступный и из контейнера, и из браузера.
- Верификация: новый скрипт `scripts/verify-admin-login.mjs` проходит полный flow — `/` 200 → `/api/auth/login` 307 → логин Keycloak → callback → `/admin` **200**; анонимный `/admin` → 307 на вход. `eslint scripts/verify-admin-login.mjs` PASS.

### Geometry QA: снят лимит maxTestsPerGroup=500 (2026-11-19)
- Причина: лимит был предохранителем без документированного обоснования (ADR/спека его не фиксировали); реальный прогон на 1100 тестов занимал 190 мс, поэтому производительность его не диктовала. Решение владельца — полный охват без верхней границы.
- Изменения: `src/app/api/admin/qa/route.ts` — zod `max(500)` снят (остался `int().min(10)`); `src/lib/qa/runner.ts` — кламп заменён на нижнюю границу `Math.max(..., 10)`; `GeometryQaDashboard.tsx` — атрибут `max={500}` у инпута удалён. `randomConfigs` по-прежнему ограничен 200 (не менялся).
- Верификация: `npx vitest run` — **130 файлов / 1401 тест PASS**; `tsc --noEmit` PASS; `eslint .` PASS; Docker-образ пересобран, контейнер перезапущен; скрипт `scripts/verify-qa-limit.mjs` — логин в админку → `POST /api/admin/qa` c `maxTestsPerGroup=2000` → **200**, запуск `qa-20261119075546-ka3z` завершён (`maxTestsPerGroup: 2000` в params, 0 error/warning/invalid); `maxTestsPerGroup=5` → **422** (нижняя граница работает).

### Geometry QA: снят и верхний лимит randomConfigs=200 (2026-11-19)
- Изменения (аналогично maxTestsPerGroup): `src/app/api/admin/qa/route.ts` — zod `randomConfigs: z.number().int().min(0)` (снят `.max(200)`); `src/lib/qa/runner.ts` — кламп `Math.max(..., 0)`; `GeometryQaDashboard.tsx` — убран `max={200}` из инпута. Нижние границы сохранены: `maxTestsPerGroup ≥ 10`, `randomConfigs ≥ 0`.
- Проверка (скрипт `scripts/verify-qa-limit.mjs`, 3 admin-мутации из лимита 6/10 мин): логин `/admin` 200 → `POST /api/admin/qa` `{groups:[geometry,stress], maxTestsPerGroup:2000, randomConfigs:1000}` → **200**, params сохранены → `maxTestsPerGroup=5` → **422**, `randomConfigs=-1` → **422** → запуск `qa-20261119080331-gezd` **completed** с `maxTestsPerGroup=2000, randomConfigs=1000`.
- Прочее: `npx vitest run` — 130 файлов / **1401 тест PASS**; `tsc --noEmit` PASS; `eslint .` PASS; Docker-образ пересобран, контейнер пересоздан (заодно сброшен счётчик rate-limit).
- **Как проверить максимум вручную:** (1) `node scripts/verify-qa-limit.mjs` при запущенном compose — печатает статусы всех четырёх POST и итог запуска; (2) UI: `/admin/qa` → «Макс. тестов на группу»/«Случайных конфигураций» → ввести 2000/1000 → Запустить → отчёт без ошибки «Некорректные параметры запуска»; (3) API: `POST /api/admin/qa` с теми же числами → 200 (лимит снят) и `POST` со значением 5 / -1 → 422 (нижняя граница действует). Важно: admin-мутации ограничены 6 запросами за 10 минут — при частых проверках пересоздавать контейнер (`docker compose up -d --force-recreate`) или ждать окна.

### Русификация Calculation Admin (2026-11-19)
- Объём: переведены отображаемые строки всех разделов админки (~90 правок в 30+ файлах): общий словарь (`PRICE_STATUS_LABELS`, `RECALC_STATUS_LABELS`, `BATCH_STATUS_LABELS`, `GROUP_LABELS`, `TEST_STATUS_LABELS`, `SEVERITY_LABELS`, `COVERAGE_LABELS`, `STATUS/SOURCE_LABELS` правил), QA-панель (метрики ОШИБКИ/ПРЕДУПРЕЖДЕНИЯ/НЕВАЛИДНО/ПРОПУЩЕНЫ, интенсивность быстро/стандартно/глубоко, «Геометрическое QA»), чипы и eyebrow-заголовки (`Реальные данные`, `только чтение`, `только добавление`, `оптимистичная блокировка`, `NN / Администрирование расчётов`), статусы прайсов/материалов/правил/пересчётов, секции журнала версий, черновики составов, легенды диагностики, каталоги (CONFIRMED/PARTIAL/NOT_FOUND).
- НЕ переводилось (намеренно): идентификаторы, совпадающие с API/хранилищем — `PricingVersion`, `AdminAuditLog`, `ModulePreset`, `sourceRef`, `assigns`, `alternativeGroup`, `int/decimal/boolean/enum/stringList`, коды audit-действий (`price.publish`, `catalog.archive`), `RBAC`/`OIDC`/`Production Gate`/`Geometry QA` как устоявшиеся термины, значения `value=` в селектах.
- Верификация: `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npx vitest run` — 130 файлов / **1401 тест PASS**; Docker-образ пересобран, контейнер пересоздан; e2e-скрипт: логин Keycloak → `/admin` 200 → все **18 страниц админки 200** без остатков английских строк из списка-запрета (`Calculation Admin`, `Real data`, `read-only`, `append-only`, `Geometry Tests`, `PASSED`, `Reference Data`, `CONFIRMED:` и т.п.).

### Конфигуратор: панель «Материалы» компактно (2026-11-19)
- Задача: адаптировать панель настроек вкладки «Материалы» по образцу панели «Состав» — компактно, без лишней информации; важные пояснения убрать под знак «?»; корректная последовательность действий без предсказуемых шагов назад.
- Изменения (`src/components/configurator/SharedPanels.tsx`):
  - `ChipGroup` получил проп `help` — пояснение рендерится иконкой `HelpHint` рядом с заголовком вместо абзаца.
  - Корпус: убрана карточка «ЛДСП 16 мм» с описанием, `hint` → `help`; остался один контроль «Цвет корпуса».
  - Фасады: заголовок `Фасады` + `help`; описание материала перенесено в «?» у метки «Материал»; убран абзац про полную глубину (теперь `help` у «Толщина фасада, мм»); описания трёх стилей геометрии перенесены в «?» у «Геометрия фасада» (в карточках остались название и коэффициент цены); видимыми остались только короткие предупреждения об историческом материале и об утверждённой толщине.
  - Фартук: `hint` → `help`; убраны абзацы «Допустимые укладки…» и описание укладки (перенесены в «?» у «Формат, см» и «Укладка»); порядок Формат → Укладка → Цвет.
  - Шаг назад устранён: при смене материала фасада выбранное покрытие сохраняется, если такой декор есть у нового материала (раньше всегда сбрасывалось на первый).
- Верификация: `tsc --noEmit` PASS; `eslint .` PASS; `vitest` 130 файлов / **1401 тест PASS**; Docker-образ пересобран; CDP-скрипт (headless Chrome) по `/configurator/kitchen`: вкладка «Материалы» → 8 подсказок «?», убранные абзацы отсутствуют, смена материала «МДФ в эмали» → «МДФ в плёнке ПВХ» сохраняет покрытие «Графит», описания стилей открываются в подсказке — **12/12 проверок PASS**; `/configurator/wardrobe` → та же панель рендерится (6 подсказок, секция толщины корректно отсутствует).

### Конфигуратор: типографика и группировка «Материалы» = «Состав» (2026-11-19)
- Задача: полностью сверить вкладку «Материалы» с вкладкой «Состав» на 100% — размеры шрифтов, группировка, сетки.
- Метод: headless Chrome (CDP) на `/configurator/kitchen`, извлечение вычисленных стилей всех текстовых узлов обеих вкладок + геометрии карточек и чипов (скрипты `verify-typography.mjs`, `extract-styles.mjs` во временной папке).
- Найдены и исправлены расхождения:
  - «Геометрия фасада» была `0.66rem/500` без прописных → стала `0.6rem/700 uppercase tracking-0.14em text-ink/40` (как «Материал», «Толщина фасада, мм», «Габариты мойки» в «Составе»).
  - Чипы `ChipGroup`: `0.6rem, px-2.5 py-1, gap-1.5` → `0.58rem, px-2 py-0.5, gap-1` — теперь `9.28px/600, h=21`, как чипы размеров в «Составе».
  - `SwatchField` («Цвет корпуса», «Покрытие фасада», «Цвет плитки»): подпись `0.66rem/500 ink/50` → `0.68rem/500 ink/55`, значение `0.62rem/600 ink/60` → `0.7rem/700 ink` — выровнено с `RangeField` «Состава».
  - Карточки материалов: `title={полное имя} + meta={цена}` давали перенос на 3 строки и разную высоту → `title={shortName}` (`ЛДСП`, `МДФ эмаль`, `МДФ ПВХ`) + `description={цена}` — анатомия карточки как «Стандартные / Типовые размеры».
  - Карточки геометрии: были 1 колонкой и `meta ×1.16` → сетка `grid-cols-2` (как все карточки в «Составе») + `description` = `без наценки` / `наценка ×1.16`.
  - Ритм отступов внутри секции: `mt-4` → `mt-3` (12px, как `space-y-3` в «Составе»).
- Результат сверки: множество стилей «Материалов» ⊆ стилей «Состава» (раздел «уникальные стили» пуст); карточки всех6 — одинаковые `121×57`, без переносов; чипы `9.28px/600 h=21` — идентичны «Составу».
- Верификация: `tsc --noEmit` PASS; `eslint .` PASS; `vitest` 130 файлов / **1401 тест PASS**; Docker пересобран; CDP-проверка панели — **14/14 PASS** (секции, 8 подсказок «?», убранные абзацы отсутствуют, покрытие сохраняется при смене материала); `/configurator/wardrobe` — панель рендерится, метки прописные, 6 подсказок.

### Конфигуратор: без прокрутки во вкладках «Материалы», «Столешница», «Фурнитура» (2026-11-19)
- Задача: убрать внутренний скролл во вкладках панели настроек, продолжая приём вкладки «Состав» (2 колонки на широких мониторах).
- Замеры (headless Chrome, CDP) до правок при 1920×1080: «Состав» 433 px (скролла нет), «Материалы» 824 px, «Столешница» 1622 px, «Фурнитура» 491 px при доступных 731 px.
- Разметка:
  - `MaterialsPanel`: сетка `min-[1700px]:grid-cols-2` — слева «Корпус» и «Фартук», справа «Фасады» (span 2 строки), DOM-порядок сохранён.
  - `FittingsPanel`: 2 колонки — «Ручки» + «Петли» / «Открывание»; подсказки секций переведены в `HelpHint`, цены ручек — в описание карточки.
  - `KitchenOptionsPanel`: «Опции кухни» разбиты на «Цоколь», «Подсветка верхнего ряда», «Опоры»; 2 колонки — «Столешница» + «Цоколь» / «Подсветка» + «Опоры».
  - Второстепенные опции — чип-группы с пояснениями под «?»: исполнение и крепление цоколя, профиль, рассеиватель, управление подсветкой; толщина/исполнение/крепление цоколя в один ряд, напряжение/мощность — в два столбца.
  - Расчётные блоки (цоколь, лента, опоры) — одна строка вместо двух; дублирующая кнопка питания подсветки убрана (переключатель один), параметры ленты перенесены в описание переключателя.
  - `ChoiceCard`: заголовок и `meta` переносятся по строке вместо обрезки цены на узких панелях.
- Высота панели: на ≥1700px `.configurator-settings .studio-panel` получает `max-height: calc(100svh - var(--header-h) - 5.3rem)` — панель занимает обе строки сетки, снизу ничего нет.
- Итоговые высоты (1920×1080): «Материалы» 464 px, «Столешница» 595 px, «Фурнитура» 287 px — внутренней прокрутки нет при 1700×900, 1920×950, 1920×1080, 2560×1440.
- Верификация: `tsc --noEmit` PASS; `eslint .` PASS; `vitest` 130 файлов / **1401 тест PASS** (обновлены UI-проверки LED-панели под единственный переключатель подсветки); Docker пересобран; CDP-проверка production-сборки — **32/32 PASS** (выбор материалов, сохранение покрытия, толщины столешницы, вкл/выкл цоколя и подсветки, выбор напряжения/профиля/управления, ручки/петли/push-to-open, отсутствие прокрутки на 4 разрешениях, 0 ошибок консоли); гардероб — все 5 вкладок без прокрутки.

### Конфигуратор: подсказки «?» в «Материалах» — точечно (2026-11-19)
- По запросу убраны `help` у меток «Формат, см», «Укладка», «Толщина фасада, мм» и у заголовка секции «Фасады» (вместе с неиспользуемым `activePattern`).
- Остались подсказки у «Корпус», «Материал», «Геометрия фасада», «Фартук (плитка)».
- Верификация: `tsc --noEmit` PASS, `eslint .` PASS, `vitest` **1401 тест PASS**; Docker пересобран; CDP на production: 4/4 целевых подсказки отсутствуют, остальные на месте, прокрутки нет (464 px при доступных 615 px), общий прогон вкладок — **32/32 PASS**.

### Конфигуратор: «Фурнитура» — подсказки и боковой скролл (2026-11-19)
- Убраны `help` у секций «Ручки» и «Открывание» (у «Петель» подсказка оставлена); из описания переключателя push-to-open удалена фраза «При включении ручка переключится на «Без ручек»» — остаётся только описание включённого состояния.
- Причина боковой прокрутки: ползунок `SwitchRow` позиционировался от статической позиции (`left: 18px`) и при включении уходил на 16 px за трек → `scrollWidth` панели +12 px. Теперь ползунок привязан к `left-0.5` и сдвигается на `translate-x-4` (16 px) — всегда внутри трека. Исправление общее для всех переключателей сайта.
- Второй источник (узкая панель <1700px): чип-ряд цоколя `grid-cols-3` при 247 px давал колонки 77 px и метка «КРЕПЛЕНИЕ ?» вылезала на 12 px → на узких экранах 2 колонки, 3 — только при ≥1700px.
- Верификация: `tsc --noEmit` PASS, `eslint .` PASS, `vitest` **1401 тест PASS**; Docker пересобран; CDP production: «Фурнитура» **8/8 PASS** (нет подсказок, нет текста, push-to-open включает «Без ручек», боковой прокрутки нет, 0 ошибок консоли); горизонтальный скролл = 0 на 1920×1080 и 1440×900 во всех 4 вкладках; общий прогон — **32/32 PASS**.

### Конфигуратор: верхний ряд останавливается у пенала (2026-11-19)
- Проблема: ряды раскладывались независимо, лимит ширины в панели был отключён (`maxWidthByTotal = Infinity`), валидация пересечение не ловила — верхний шкаф можно было растянуть на пенал.
- Новый модуль `src/lib/configurator/kitchenLayout.ts` (единый источник раскладки):
  - `kitchenRowLayout` — последовательная раскладка ряда;
  - `upperSpans` — свободные пролёты верхнего ряда (пеналы/техника — блокеры, хвост за рядом);
  - `upperRowLayout` — верхний ряд идёт по пролётам и перепрыгивает пенал (шкафы с двух сторон);
  - `upperWidthLimitCm` — свободный пролёт до пенала для конкретного модуля;
  - `clampUpperWidths` — подрезка ширины вплотную к пеналу (с переносом за пенал, если не влезает минимум 40 см).
- Панель «Состав»: слайдер ширины верхнего модуля ограничен пролётом (`max`), под ним подсказка «До пенала N см» / «Примыкает к пеналу»; если край не кратен 5 см — шаг 1 см, чтобы встать вплотную без зазора.
- `updateConfig` (ConfiguratorStudio): при изменении нижнего ряда (ширина/перестановка пенала) верхние модули подрезаются автоматически, показывается уведомление «Верхний модуль подрезан до N см — примыкает к пеналу».
- Сцена: раскладка берётся из `kitchenLayout`; общая ширина (viewBox и подпись) учитывает фактический правый край перепрыгнувшего ряда; `kitchenTotalWidth` — то же правило.
- Подсветка: использует фактическую раскладку верхнего ряда (перекрытий больше нет).
- Загрузка старых черновиков/проектов: `clampUpperWidths` при чтении (`storage.ts`, `server/projects.ts`).
- Тесты: `kitchenLayout.test.ts` — 12 кейсов (пролёты, перепрыгивание, лимит, подрезка, идемпотентность, инвариант отсутствия пересечений); обновлён тест подсветки под новое правило.
- Верификация: `tsc --noEmit` PASS, `eslint .` PASS, `vitest` 131 файл / **1413 тестов PASS**; Docker пересобран; CDP production: перекрытие/подрезка — **9/9 PASS**, перепрыгивание и подсказки — **6/6 PASS**, регресс вкладок — **32/32 PASS**; 0 ошибок консоли.

### Конфигуратор: ручки на фасадах и единый цоколь (2026-11-19)
- Новый модуль правил `src/lib/configurator/handle-placement.ts`: `lowerDoorAnchor` (база/варочная/мойка: створка 0 — справа, остальные — слева), `bottleAnchor` (по центру), `tallAnchor` (слева), `upperDoorAnchor` (чередование справа/слева по позиции в ряду). Константы: отступ 4 см, доля от кромки 0,36.
- `HandleMark` (KitchenScene): привязка `align`/`edge`, вертикальный центр (`centerY`) для пенала; отступ отсчитывается от кромки до ближнего конца скобы — ручка не выходит за фасад.
- Правила на схеме: база/варочная — горизонтально справа у верхней кромки; мойка — по створкам (2: к шву, 3: справа/слева/слева); ящики без изменений; бутылочница по центру; пенал/техника — вертикально, 4 см от левого края, центр по толщине столешницы; верхний ряд — горизонтально снизу, 1-й справа, 2-й слева (при перемещении модуля сторона пересчитывается); для двух створок верхнего шкафа — зеркальная пара.
- Цоколь: убран прямоугольник на каждом модуле, добавлена одна непрерывная полоса на весь нижний ряд (без швов 1,2 см).
- Тесты: `handle-placement.test.ts` — 8 кейсов; всего 132 файла / **1421 тест PASS**.
- Верификация: `tsc --noEmit` PASS, `eslint .` PASS; Docker пересобран; CDP production: ручки/цоколь **17/17 PASS** (координаты скоб, шов мойки, пенал 4 см и уровень столешницы, чередование верхнего ряда и переезд при перемещении, одна полоса цоколя), регресс вкладок **32/32**, подрезка верхнего ряда **9/9**; 0 ошибок консоли.

### Конфигуратор: отступ ручки в сантиметрах (2026-11-19)
- Измерено у «Блока ящиков» в сцене: фронт 28,07 см, линия ручки — 10,1 см от верхней кромки (0,36 высоты фронта).
- Для остальных модулей введён фиксированный отступ `HANDLE_EDGE_OFFSET_CM = 10.1` см: сверху у нижнего ряда (база, варочная, мойка, бутылочница), снизу у верхнего ряда. У «Блока ящиков» правило не менялось (доля от фронта).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1421 тест PASS; Docker пересобран; CDP production: отступ 10,1 см сверху и снизу, ручки/цоколь **17/17 PASS**, регресс вкладок **32/32 PASS**.

### Конфигуратор: ручки в одну линию с «Блоком ящиков» (2026-11-19)
- Отступ линии ручки больше не константа: `handleEdgeOffsetCm(config)` считает его по фактическому верхнему фронту «Блока ящиков» (36 % высоты фронта). Для стандартного 3-ящичного модуля — 10,1 см; 2 ящика — 15,2 см; 4 ящика — 7,6 см; без блока ящиков — 10,1 см.
- Нижний ряд (база, варочная, мойка, бутылочница) ставит ручку на эту линию сверху, верхний ряд — на ту же величину снизу. «Блок ящиков» — без изменений.
- Тесты: `handle-placement.test.ts` — 12 кейсов (в т.ч. пересчёт отступа для 2/3/4 ящиков и fallback).
- Верификация: `tsc` PASS, `eslint .` PASS, `vitest` 132 файла / **1425 тестов PASS**; Docker пересобран; CDP production: «ручки в линию» для 3/2/4 ящиков — **7/7 PASS** (отступ шкафов = отступ верхнего ящика, верхний ряд зеркально), ручки/цоколь **17/17**, регресс вкладок **32/32**; 0 ошибок консоли.

### Конфигуратор: фон 2D-сцены (2026-11-20)
- Замер контраста (WCAG) материалов против текущего градиента `#F3E7D4 → #E4CEB0`: плитка 1.03/1.29, молочный фасад 1.02/1.27, светлый дуб 1.43/1.14 — светлые элементы сливались с фоном.
- Выбран нейтральный серый `#CDD3D9`: минимальный контраст по всем материалам 1.16 (молочный 1.26, плитка 1.27, дуб 1.16), графит 7.4, орех 3.6 — тёплая палитра отделяется по тону, тёмные фасады не теряют контраст.
- Изменение: `.studio-stage` — `background: #cdd3d9` вместо `linear-gradient(160deg,#f3e7d4,#e4ceb0)`; рамка и тени без изменений.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; скриншоты production — тёмные (графит) и светлые (тёплый белый) фасады, гардероб; регресс вкладок 32/32, ручки/цоколь 17/17.

### Конфигуратор: врезной профиль у блока ящиков (2026-11-20)
- Причина: профиль рисовался по `horizontal`, а у ящиков это флаг ориентации ручки → линия уходила на нижнюю кромку фронта. У верхнего ящика она совпадала со швом и визуально отсутствовала.
- Исправлено: `HandleMark` для профиля берёт кромку из `anchor` (нижний ряд — верхняя кромка, верхний ряд — нижняя), без привязки фолбэк — верхняя. Теперь у каждого фронта ящиков линия у верхней кромки и совпадает по высоте с профилем соседних шкафов.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP production: профиль **7/7 PASS** (3 линии по числу фронтов на верхних кромках, линия верхнего ящика = линия соседних шкафов, верхний ряд — снизу), ручки/цоколь **17/17**, вкладки **32/32**.

### Конфигуратор: наполнение читается при тёмном корпусе (2026-11-20)
- Причина: корпус модулей заливался градиентом *фасада*, а внутренняя зона — затемнённым цветом корпуса плюс тёмный градиент сверху; при тёмном корпусе наполнение превращалось в чёрный блок, а «боковины» выглядели в цвет фасада.
- Изменения в `KitchenScene`:
  - корпус нижних и верхних модулей — новый градиент `-body` от цвета корпуса (обводка `shade(bodyColor,-28)`);
  - внутри: боковины/каркас — `bodyColor`, задняя стенка — новый градиент `-back` (#ffffff → #f1ede6), тёмный оверлей `-interior` удалён;
  - подпись «Коммуникации» — `shade(bodyColor,-55)` (читается на белой стенке);
  - полки остались в цвете корпуса.
- Гардероб не менялся (у него своя сцена и правило не запрашивалось).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP production: наполнение **4/4 PASS** (корпус в цвете корпуса — 6 rect, белая стенка — 5 модулей, боковины в цвете корпуса, 0 ошибок), регресс — вкладки 32/32, ручки/цоколь 17/17, профиль 7/7; скриншоты в тёмном (графит) и светлом (молочный) корпусе.

### Конфигуратор: геометрия фасада отменена (2026-11-20)
- Наценки убраны из расчёта: `pricing.ts` (4 места, `styleMultiplier` удалён) и `engine.ts` (каталожная ссылка `facadeStyle.multiplier` и умножение удалены). Стоимость фасадов = площадь × ставка материала.
- Множители в `FACADE_STYLES` выставлены в 1 (справочник админки оставлен для будущего, на расчёт не влияет; позиции прайса нейтральны).
- UI: удалён блок «Геометрия фасада» с карточками «Ровный/Рамочный/Без ручек»; убрана связка «стиль ↔ ручка» (выбор скобы/кнопки больше не переключает стиль, push-to-open — тоже). Правило «push-to-open несовместим с накладной ручкой» сохранено.
- Данные: `facadeStyle` остаётся, нормализуется к `flat` — `normalizeKitchen`, дефолт гардероба и новый `normalizeConfig`; локальные черновики (`storage.ts`) читаются через `normalizeConfig`, проекты (`server/projects.ts`) — с принудительным `flat` без миграции остальных данных.
- `WardrobeScene`: удалена рамка шейкера — фасад всегда ровный.
- `validation.ts`: удалено правило про «без ручек».
- Тесты: golden-эталоны перегенерированы (kitchen-premium −16 %, гардероб −8 %), обновлены `wardrobe-golden-verification`, `baseline`, `facade-geometry`, `wardrobe-facade-geometry`, `validation-rule-gaps`, `golden.test` (промо WARDROBE7), QA-генератор (всегда flat), добавлены проверки нормализации стиля.
- Верификация: `tsc` PASS, `eslint .` PASS, `vitest` **1427 тестов PASS**; Docker пересобран; CDP production: в «Материалах» нет блока и кнопок (**6/6**), старые черновики кухни/шкафа открываются как «Ровный» (**4/4**), регресс — вкладки 32/32, ручки/цоколь 17/17, профиль 7/7, наполнение 4/4, подрезка верхнего ряда 9/9; скриншоты гардероба без рамки.

### Конфигуратор: кружки цветов не подрезаются (2026-11-20)
- Причина: у выбранного кружка внешнее кольцо 4 px (`box-shadow`), а ряд начинался вплотную к краю прокручиваемой панели (`overflow-x: auto` обрезает выступ).
- Исправление: `SwatchField` получил горизонтальные отступы `px-1.5` — «Цвет корпуса», «Покрытие фасада», «Цвет плитки» (кухня и шкаф) больше не касаются края.
- Проверки: замер в CDP — минимальный зазор до края 6 px при кольце 4 px; `tsc` PASS, `eslint .` PASS, `vitest` 1427 тестов PASS; Docker пересобран; вкладки 32/32, «Материалы» без блока геометрии 6/6; скриншоты.

### Аудит-цикл 2026-11-20: документация и пометка справочника
- После отмены наценок стилей найдены устаревшие «текущие» описания: обновлены `MODULE_AND_COMPONENT_INVENTORY.md` (2 места), `CALCULATION_ADMIN_TECHNICAL_SPECIFICATION.md`, исторический `MATERIALS_AND_FACADES_AUDIT.md` (пометка об отмене).
- `PROJECT_AUDIT.md` дополнен разделом о визуальных правилах конфигуратора (фон сцены, корпус/задняя стенка, цоколь, ручки, профиль) и отмене геометрии фасада.
- В админ-справочнике стиль фасада помечен «Стили фасадов (исторический, без наценки)» — чтобы множитель 1 не путал.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 132 файла / **1427 тестов PASS**; Docker пересобран; CDP production — вкладки 32/32, отмена стилей 6/6.

### Конфигуратор: кольцо кружка плитки не подрезается снизу (2026-11-20)
- Догоняющая правка: у последнего ряда кружков («Цвет плитки») кольцо 4 px подрезалось **нижней** кромкой прокручиваемой панели — у контейнера не было нижнего отступа.
- Исправление: `ConfiguratorStudio` — у прокручиваемого контейнера панели добавлен `lg:pb-1.5` (6 px); замер CDP: зазор под кружком 6 px при кольце 4 px (было 0).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1427 тестов PASS; Docker пересобран; скриншот production — кольцо «Тёплого белого» целиком; регресс вкладок 32/32, «Материалы» 6/6.

### Конфигуратор: столешницы и цоколь — чистка каталога (2026-11-20)
- Столешницы: удалены `ldsp_hpl` и `solid_wood`; `compact_hpl` → толщины 26/28/38 (деф. 26), `acrylic` → 30/40 (деф. 30), `quartz` → 20/30/40, керамогранит без изменений. Карточки — цена описанием, 2 колонки, как в других вкладках.
- Схема сужена до действующих id; старые значения читаются через `COUNTERTOP_LEGACY_MAP` (`ldsp_hpl→compact_hpl`, `solid_wood→quartz`) и preprocess для цоколя (`aluminum/stainless→ldsp`, `hidden→clips`); толщины/исполнение снапятся нормализацией.
- Цоколь: удалены алюминий и нержавейка; ЛДСП — толщина только 16, исполнение только «Кромка ПВХ 2 мм»; пластик — только 13; МДФ без изменений; крепление только клипсы (винты скрытого крепления больше не начисляются). Убраны заголовок секции, подсказка, блок «Крепление» и подпись-расчёт.
- Расчёт: цена столешницы = длина × ставка материала (толщина не влияет), цоколь = м × (ставка материала + дельта исполнения).
- Админ/QA/тесты: импорт и снапшот пересчитаны (price items 89, snapshot 86, catalog 50, signed-дельт 5), обновлены фикстуры и golden (kitchen-premium — цоколь МДФ/эмаль; сценарий pvc04 удалён), QA без скрытого крепления.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` **1425 тестов PASS**; Docker пересобран; CDP production: вкладка «Столешница» **9/9 PASS** (4 материала, толщины, нет заголовка/подсказки/крепления/расчёта), цоколь и миграция старого черновика **7/7 PASS**.
- Регресс после правок: вкладки **32/32** (проверки скрипта обновлены под новый цоколь), ручки/цоколь 17/17, наполнение 4/4, отмена геометрии фасада 6/6; 0 ошибок консоли.

### Конфигуратор: подсветка — чистка панели и ярче свечение (2026-11-20)
- Панель: убрана подсказка секции «Подсветка верхнего ряда»; у переключателя оставлены только тексты «выкл» и «нет верхних модулей» (сводка «Включено · …» удалена); из подсказок «Профиль»/«Рассеиватель» убраны цены; у «Управления» подсказка удалена; удалён блок-расчёт «Лента … БП …» и вся секция «Опоры» (расчёт опор в Engine не менялся).
- Вкладка: `Столешница` → **«Столешница и освещение»** (hint «Поверхность и освещение»).
- Сцена: лента под верхними шкафами — цвет выбранной температуры, линия 1,2 px (opacity 0.95) + мягкий ореол 4 px (0.3); градиент `ledFade` 0.8 → 0.28 → 0, глубина 20 см; пульсация 0.92–1. На белых фасадах свечение теперь читается, тёмные не пересвечены.
- Тесты: `led-domain` R4 обновлён (состояние показывает переключатель, сводки «Включено ·» больше нет).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` **1425 тестов PASS**; Docker пересобран; CDP production — подсветка **11/11** (вкладка, отсутствие подсказок/сводки/расчёта/опор, линия+ореол, градиент), вкладки 32/32, столешница 9/9; скриншоты свечения на белом и графитовом фасаде.

### Конфигуратор: левая колонка с ценой и кнопками (2026-11-20)
- Нижняя фиксированная плашка со стоимостью удалена; освободившиеся отступы (`pb-28`, `lg:pb-24`) убраны.
- Левая колонка: панель настроек → блок ошибок → панель стоимости с промокодом и кнопками. Справа — 2D-сцена на всю высоту. Сетка на ≥1024 — две колонки (`18rem | 1fr`), на ≥1700 — `52rem | 1fr`.
- Колонка настроек получила фиксированную высоту по экрану, панель настроек растягивается (`flex-1`), поэтому вкладки не прокручиваются: замер CDP — `panelScroll = 0` на 1920×950, 1920×1080, 2560×1440 для всех четырёх вкладок.
- В панели стоимости: итог и промокод в одну строку (на широкой колонке), чип изменения цены, кнопки **друг под другом** — «Сохранить» (disabled при ошибках) и «Оформить заявку».
- Демо-коды перенесены в подсказку «?» у промокода; условия расчёта — в подсказку «Предварительный расчёт» (строки больше не занимают высоту).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` **1425 тестов PASS**; Docker пересобран; CDP production: ошибка «кнопка + push-to-open» показывается под настройками (внутри левой колонки), «Сохранить» заблокирована, кнопки в панели стоимости, нижней плашки нет — **6/6**; скролл-барьеров панели нет — вкладки **28/28**, столешница 9/9, подсветка 11/11, ручки 17/17, стили 6/6; скриншоты 1920×1080 и 1920×950.

### Конфигуратор: компактнее типографика, форма в один экран (2026-11-20)
- Подсказка у «Промокод» убрана (демо-коды больше не выводятся).
- Типографика панели чуть уменьшена по высоте: заголовки секций 0.78→0.74rem, карточки 0.72→0.68rem (описание 0.6→0.56), метки полей 0.68→0.64, подписи секций 0.6→0.56, чипы 0.58→0.55, табы 0.62→0.6; отступы секций 20→16 px, шапки секций mb 10→8 px, табы py-2→py-1.
- Панель стоимости компактнее: итог 1.2→1.05rem, отступы p-3.5→p-3, кнопки друг под другом; чип изменения цены перенесён в строку итога (не меняет высоту и не вызывает скролл), дублирующее сообщение «Исправьте ошибки…» убрано — его роль выполняет блок ошибок.
- Блок ошибок компактнее (py-1.5, до 2 пунктов), резерв высоты колонки уменьшен.
- Замер CDP (production): без ошибок и **с активной ошибкой** «кнопка + push-to-open» внутренний скролл настроек = 0 на 1920×950 для всех четырёх вкладок; на 1920×1080 и 2560×1440 — тоже 0.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: макет 6/6, вкладки 28/28, столешница 9/9, подсветка 11/11.

### Конфигуратор: «Сохранить» в шапке сцены, чистая панель стоимости (2026-11-20)
- Кнопка **«Сохранить»** перенесена в шапку 2D-сцены (рядом с «2D-схема · вид спереди» и переключателем наполнения), сохраняет прежние состояния: disabled при ошибках/сохранении, aria-label «Сохранить проект».
- В панели стоимости осталась одна кнопка **«Оформить заявку»** на всю ширину — панель стала компактнее, всё помещается в один экран.
- Убраны: бейдж **demo**, строка **«Ориентир ±10 %: …»**, подсказка у «Предварительная стоимость» (и неиспользуемый `helpExtra`).
- Замеры production (1920×950): колонка заканчивается на 947 px; внутренний скролл настроек 0 во всех четырёх вкладках; кнопки и промокод в одном экране.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: итоговый макет **12/12**, макет/кнопки 7/7, вкладки 28/28, столешница 9/9, подсветка 11/11.

### Конфигуратор: подсказка внутри схемы, ошибки под сценой (2026-11-20)
- Убран угловой расчёт под 2D-схемой («435 см · 455 500 ₽»).
- Подсказка «Нажмите на модуль на схеме…» перенесена внутрь 2D-сцены — по центру у самого верха (top 9 px), ненавязчивым текстом; тост-уведомление сдвинуто ниже (top-8), чтобы не перекрывать её.
- Блок ошибок/предупреждений перенесён из левой колонки под 2D-схему (под таблицу «Ширина/Высота/Глубина/Модули»), в освободившееся место.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP production: подсказка внутри схемы у верха, углового расчёта нет, ошибка под схемой, скролла настроек нет — **6/6**; макет 7/7 и 12/12, вкладки 28/28; скриншот с активной ошибкой.

### Конфигуратор: цена в ровень с рамкой схемы, ошибки с отступом (2026-11-20)
- Панель настроек больше не имеет фиксированной высоты по экрану: колонка растягивается по высоте строки (задаётся панелью 2D-сцены), панель настроек занимает остаток — панель стоимости прижата к низу и её низ совпадает с нижней границей рамки 2D-схемы (замер: разница 0 px при 1920×950, 1920×1080, 2560×1440).
- Блок ошибок перенесён внутрь панели сцены — под таблицу «Ширина/Высота/Глубина/Модули» с отступом 10 px от схемы (небольшой, но видимый), поэтому рамка сцены и колонка цены остаются выровненными и с ошибкой, и без неё.
- Внутренний скролл настроек отсутствует (те же замеры: overflow 0).
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: сцена/ошибки 6/6 (gap 10 px), макет 7/7, вкладки 28/28, итоговый макет 12/12; скриншот с ошибкой.

### Конфигуратор: компактное поле промокода, ошибка выше (2026-11-20)
- Поле промокода стало уже: блок фиксированной ширины 10.5rem справа (итог занимает остальное), на узких экранах — перенос строки.
- Блок ошибок подтянут выше: отступ от таблицы характеристик 6 px (было 10), нижний отступ панели 10 px.
- Границы всех блоков читаются в одном экране: нижняя граница панели настроек/цены совпадает с рамкой 2D-схемы — разница 0 px при 1920×950, 1920×1080, 2560×1440; ниже (836 px) только футер сайта; внутренний скролл настроек 0.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: сцена 6/6, макет 7/7, вкладки 28/28, итоговый макет 12/12.

### Конфигуратор: ширина промокода как была, высота под экран (2026-11-20)
- Поле промокода возвращено к прежней ширине (равная доля с итогом, `min-w-13rem`), широкая строка без переносов.
- Вкладки на широких экранах (≥1700) — в одну строку из четырёх (было 2×2), экономия ~25 px по высоте.
- Сцена больше не фиксируется пропорцией 16:10: на ≥1024 панель сцены тянется по высоте строки (`flex`), минимальная высота 39.5rem; на узких экранах остаются привычные пропорции.
- Панель стоимости компактнее (p-2.5), строка «Без промокода» убрана.
- Результат: общая высота формы 806 px (было 836), низ панели стоимости = низ рамки 2D-сцены (разница 0) на всех вкладках и разрешениях 1920×950/1080, 2560×1440; внутренний скролл настроек 0; сцена стабильной высоты 632 px.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: вкладки 28/28, итоговый макет 12/12, макет 7/7, сцена 6/6.

### Конфигуратор: 2D-схема возвращена как была (2026-11-20)
- Откатил подстройку сцены по высоте колонки: панель сцены снова `sticky` с фиксированной пропорцией `aspect-[16/10]` (как до эксперимента), сцена крупная и стабильная (662 px).
- Сохранены прочие улучшения: одна строка вкладок на ≥1700, компактная панель стоимости, прежняя ширина поля промокода, выровненный низ стоимости с рамкой сцены (разница 0), блок ошибок под схемой с отступом 6 px.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1425 тестов PASS; Docker пересобран; CDP: вкладки 28/28, итоговый макет 12/12, макет 7/7, сцена 6/6; замер — сцена 662 px, цены и рамка совпадают на всех вкладках.

### Конфигуратор: пеналы открываются, столешница без наезда, ножки (2026-11-20)
- `KitchenScene`: интерьерный режим больше не исключает `tall`/`oven` — пенал открывается и показывает полки по `shelves` (белая задняя стенка, боковины в цвет корпуса). Ниша техники в открытом виде не рисуется (наполнение проектируется отдельно).
- Столешница: вынос 0,8 см оставлен только на открытых торцах ряда (первый/последний модуль); на стыках (в т.ч. с пеналом) плита заподлицо — заезда на пенал больше нет.
- Цоколь декоративный: `kitchenLowerTotalHeightCm` всегда включает зону цоколя (ножек) — выключение цоколя не меняет высоту ряда и подпись «Высота»; в сцене низ корпуса всегда на `floorY − plinthHeight`, полоса цоколя рисуется только при включённом цоколе, при выключенном рисуются ножки (по две на модуль, 0,75 высоты зоны).
- `KitchenPanel`: смещение «Нижнего ряда» и лимит высоты верхнего ряда считаются с зоной цоколя всегда (ползунок не прыгает).
- Тесты: обновлён `geometry-ranges` (+2 кейса: высота не меняется при выключенном цоколе; сцена без наезда столешницы на пенал), итого **1428 тестов PASS**.
- Проверки: `tsc` PASS, `eslint .` PASS; Docker пересобран; CDP production: пенал открывается (4 полки), ножки появляются при выключении цоколя (8 шт.), высота 98 см до/после, 0 ошибок консоли — **5/5**.

### Конфигуратор: расстановка опор по таблице владельца (2026-11-20)
- `supports.ts`: таблица вместо правил «пролёт/нагрузка» — тумбы: ≤80 → 4, 90–100 → 5, 120 → 6; пеналы/техника: ≤60 → 4, 80–120 → 6; флаг `fridge` (пенал 60 под встроенный холодильник) → 6.
- Модель позиции: пара «спереди/сзади» либо одиночная опора `single` по центру ширины и глубины (5 ножек у тумб 90–100). Клипсы — только на передние пары.
- Пеналы и техника — автоматически на усиленной системе: ножки/клипсы/анкеры считаются по позициям прайса `catalog.support.heavy.*` (в `SupportPlan` — разбивка `legsStandard`/`legsHeavy`, `tallAnchorSpacingCm` = 110).
- `engine.ts` повторяет таблицу и цены обеих систем; в снапшот расчёта (`data-resolver`) добавлена каталожная ссылка на `supportSystem: heavy`.
- Панель: у пенала/техники переключатель «Встроенный холодильник»; схема — ножки в зазоре и под линией пола рисуются по фактическим позициям (одиночная — одним кружком/прямоугольником).
- Справочник: нагрузки опор 150 кг (standard) / 250 кг (heavy).
- Тесты: `supports.test` (+3 кейса таблицы/холодильника/усиленной системы), `engine-rule-gaps` (таблица и смешанные цены), обновлены golden/promo/baseline/pricing/migration/data-resolver фикстуры — **1429 тестов PASS**.
- Проверки: `tsc` PASS, `eslint .` PASS; Docker пересобран; CDP production: 4 модуля × 2 позиции, ящики 120 → 3, варочная 90 → 3 (5 ножек), холодильник → 3 (6 ножек), переключатель есть — **6/6**; регресс вкладок 28/28, макетов 12/12 и 7/7, сцены 6/6.

### Конфигуратор: убраны точки под опорами (2026-11-20)
- Из 2D-схемы удалены кружки-«точки» под ножками (под линией пола), которые дублировали опоры и мешали чтению схемы.
- Ножки остаются видимыми: при выключенном цоколе — вертикальные стойки в зазоре по фактическим позициям расчёта.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1429 тестов PASS; Docker пересобран; CDP: точек-опор 0, ножки в зазоре 8, 0 ошибок консоли — **3/3**; регресс вкладок 28/28 и опор 6/6.

### Конфигуратор: ручки двустворчатых пеналов (2026-11-20)
- Для пенала/техники с двумя створками ручки ставятся зеркальной парой: **левая створка — ручка справа, правая — слева** (как у тумб с двумя дверями). Высота (центр на уровне столешницы) и отступ 4 см не менялись.
- Односторонние пеналы (одна створка) — прежняя вертикальная ручка слева по центру столешницы.
- Актуально для скобы и кнопки; врезной профиль по-прежнему линия по кромке.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` 1429 тестов PASS; Docker пересобран; CDP production: пенал 120 см — две вертикальные скобы у середины (295,85 и 304,05 при модуле 240–360), на одной высоте — **5/5**; регресс ручек 17/17 и вкладок 28/28; скриншот.

### Конфигуратор: модуль «Варочная + духовой шкаф» (`hobOven`) (2026-11-20)
- Новый тип модуля `hobOven` (floor): стандартная секция **600 мм** — ширина `minWidth = maxWidth = defaultWidth = 60` и в UI не настраивается (карточка «600 мм — стандарт под встроенную технику»); высота ряда общая с тумбами 70–85 см; глубина 55–58 см (деф. 55.8, ограничение корпуса 55 см под технику 550 мм).
- Геометрия фронта сверху вниз (`src/lib/configurator/appliances.ts`): вентзазор **30 мм** (20–40) → стеклянный фронт духовки **595 мм** → усиленный горизонт **16 мм** → мебельная створка снизу. Ниша 568 мм (600 − 2×16), панель 595 мм перекрывает торцы боковин; задняя стенка ХДФ в нише не ставится (циркуляция воздуха).
- Расчёт: корпус + фасад только мебельной части + `kitchen.hobCutout` + `kitchen.ovenNiches` + новая позиция `kitchen.ovenReinforcement` (1 800 ₽). Стоимость техники не входит ни в одну строку; `shelves/drawers` = 0.
- Опоры: усиленная система (heavy), 4 ножки на 60 см, без анкеров.
- Валидация: ширина ≠60 отклоняется (диапазон пресета), ниша/панель/глубина проверяются конструктивно, полки и ящики — ошибка, перекрёстные лимиты `hob + hobOven ≤ 1`, `oven + hobOven ≤ 1`.
- UI: карточка «Варо+дух» в «Добавить модуль» с блокировками совместимости; ширина и наполнение показаны как зафиксированные; 2D-сцена рисует вентзазор, стекло духовки и варочную панель на столешнице, створка — только ниже техники.
- Админка/состав: `MODULE_COMPOSITION` и `KITCHEN_MODULE_GROUPS` (+группа), `KITCHEN_MODULE_TYPES`, проверка покрытия состава, seed-строки (вырез, ниша, усиление); QA-генераторы учитывают фиксированное наполнение и перекрёстные лимиты.
- Тесты: новый `src/lib/configurator/hob-oven.test.ts` (13 кейсов: допуски ниши, валидация, площадь фасада без техники, структура цены — корпус/опции/фасады, опоры heavy/4, столешница, QA-генерация + layout-инварианты, server-render 2D-сцены). Обновлены ожидаемые количества контента: 91 PriceItem / 88 snapshot / 9 пресетов / 9 типов кухни.
- Проверки: `tsc` PASS, `eslint .` PASS, `vitest` **1442 теста PASS** (133 файла), `next build` PASS.

### Выпуск данных: PricingVersion `price-demo-2026-02` + пресет `hobOven` (2026-11-20)
- Версия контента прайса поднята: `PRICING.version` = `demo-2026-02` (в content появились новые ставки и пресет — по конвенции `price-<PRICING.version>` создаётся новая версия).
- `LEGACY_IMPORT_EXCLUDED_IDS` дополнен снятыми материалами CFG-12 (столешницы ЛДСП+HPL и массив, цоколь алюминий и нержавейка): их суммы берутся из ранее опубликованного снимка, импорт контента больше не блокируется.
- Миграция production-данных (SQLite volume `formakub_app-data`): добавлены 2 PriceItem (`kitchen.ovenReinforcement` 1 800 ₽, `kitchen.module.hobOven.basePrice` 11 600 ₽), 1 ModulePreset (`hobOven`), опубликована `price-demo-2026-02` (seq 3, snapshot **97**), предыдущая `price-demo-2026-01` → superseded. История и закреплённые версии не переписывались.
- Проверка на живом API: `POST /api/calculation-inputs` (create) с модулем `hobOven` → `ok: true`, `priceVersion: price-demo-2026-02`, ставки выреза/нишы/усиления/пресета 2 800 / 2 200 / 1 800 / 11 600.
- Деплой: образ `formakub-app` пересобран, контейнер пересоздан, БД в томе обновлена (владение `nextjs:nodejs`), старт без ошибок: home 200, bundles содержат `hobOven` и `Варо+дух`.
- Тесты контента: `PRICING.version` — ожидания в `golden.test`, `bootstrap.test`, `import.test`, `pricing.test`, `validation.test` переведены на `price-${PRICING.version}` / `demo-2026-02`. Прогон: `tsc` PASS, `eslint .` PASS, `vitest` **1442 теста PASS**.

### Конфигуратор: «Варочная + духовка» — название, ручка и наполнение под духовкой (2026-11-20)
- Название модуля: `label`/`shortLabel` → **«Варочная + духовка»** (сообщения панели и валидации тоже).
- Ручка фронта под духовкой рисуется по правилу «Блока ящиков» (горизонтально, без привязки к стороне), а не как у створки.
- Из панели убран блок «Наполнение: Фиксировано…»; вместо него — выбор наполнения под духовкой: **«Выдвижной ящик»** (по умолчанию) или **«Без ящика — глухой фасад»**.
- Новое поле модуля `hobOvenFill: "drawer" | "blank"` (схема + тип + дефолт в `makeKitchenModule`); у старых записей без поля — выдвижной ящик.
- Расчёт: у модуля больше нет распашных створок/петель (`doors = 0`); фронт под духовкой всегда в площади фасада. Для `drawer` добавляются направляющие и (при `hinge = soft`) доводчик, плюс стоимость ручки; для `blank` — только панель без фурнитуры и без ручки на схеме.
- Состав в админке (`MODULE_COMPOSITION.hobOven`): компоненты «направляющие ящика / доводчик / ручка фронта / глухой фасад» вместо петель и полок.
- Тесты: `hob-oven.test.ts` +4 кейса (разница фурнитуры ящик/глухой фасад, дефолт для записей без поля, отсутствие ручки у глухого фасада на 2D, название модуля). Прогон: `tsc` PASS, `eslint .` PASS, `vitest` **1446 тестов PASS**.
- Деплой: образ пересобран, контейнер пересоздан; в бандлах есть «Варочная + духовка» и `hobOvenFill`, live API принимает оба варианта (`ok: true`).

### Конфигуратор: чипы модулей — «Плита» вместо «Варочная» (2026-11-20)
- `shortLabel` модулей: `hob` → **«Плита»**, `hobOven` → **«Плита + духовка»** (чипы в списке модулей и карточки «Добавить модуль»).
- Полное название (`label`) не менялось: «Модуль под варочную панель» / «Варочная + духовка» — заголовок панели и блокировки совместимости сохраняют официальные формулировки.
- Тест названий обновлён (label + оба чипа). Прогон: `tsc` PASS, `eslint .` PASS, `vitest` **1446 тестов PASS**; образ пересобран, контейнер перезапущен, в бандлах «Плита» и «Плита + духовка», home 200.

### Фикс: «ориентировочная стоимость не подгружается» в конфигураторе (2026-11-23)
- Причина: dev-сервер запускался с дефолтным JSON-хранилищем (`FORMAKUB_STORAGE` не задан вне production), а актуальные данные (опубликованный снимок правил `rules-snapshots.json`, каталоги, `managed-rules.json`) живут в SQLite `data/formakub.db`. `POST /api/calculation-inputs` отвечал **422** (`RULES_SNAPSHOT_MISSING` + пустые каталоги) → в панели навсегда «Расчёт загружается…».
- Исправление: в локальный `.env` добавлено `FORMAKUB_STORAGE=sqlite` (файл не коммитится; production и docker-compose уже используют sqlite). Сервер перезапущен.
- UI: `PriceSummary` принимает `error`; при ошибке расчётного endpoint вместо бесконечного «загружается…» выводится «Не удалось рассчитать стоимость. Обновите страницу.» (ConfiguratorStudio, MiniConfigurator).
- Проверки: `tsc` PASS; `vitest` по `/api/calculation-inputs` + `src/components` — 19/19 PASS; live API: preview config из SQLite-проекта `n67svtt9` → 200, `ok:true`, total **315 200 ₽**; preview конфига из JSON-проекта → 200, **210 500 ₽**; все 200 конфигов `data/projects.json` → 200 без ошибок; `GET /configurator/kitchen` и `/` → 200.
- Отдельно зафиксировано (не блокирует UI-превью): `POST /api/calculation-inputs` с `operation:"recalculate"` для проекта `n67svtt9` отвечает 422 `ENGINE_CONTRACT_PINS_UNRESOLVED` (нет pin для `countertop:compact_hpl`, `supportSystem:heavy`). Требует отдельной задачи по составу/пинам проекта.

### Фикс (продолжение): 422 при расчёте кухни с модулем «Плита + духовка» (2026-11-23)
- Причина второго уровня: локальная SQLite-база отставала от контента релиза 2026-11-20 — не было пресета `kitchen:hobOven` и ставок `kitchen.ovenReinforcement` (1 800 ₽), `kitchen.module.hobOven.basePrice` (11 600 ₽). Любой конфиг с модулем `hobOven` (включая черновик из localStorage) давал 422 `ENGINE_CONTRACT_MISSING_INPUT: inputs.presets.kitchen.hobOven` — и в превью, и при сохранении.
- Выполнено (локальная dev-БД, backup `data/backups/pre-content-import-20261123T101800.db`): `importPriceItems` добавил 2 недостающие ставки и создал снимок `price-demo-2026-02` (97 позиций); добавлен пресет `hobOven` из plan-контента; версия опубликована (`publishedSeq` 3, `price-demo-2026-01` → superseded).
- Проверки: черновик пользователя (11 модулей, `hobOven`, кварц 40 мм, 55/120 см и т.д.) → 200, **378 300 ₽**; второй черновик → 200, **199 400 ₽**; headless-браузер с реальным профилем пользователя показывает `378 300 ₽` в панели. `tsc` PASS; vitest (calculation-inputs, import, publish, components) **80/80 PASS**.
- Временная диагностика в `route.ts` удалена; тестовый maintenance-файл удалён.

### Конфигуратор: полноэкранная рабочая область (2026-11-23)
- Кнопка «На весь экран» в шапке 2D-сцены (`Maximize2/Minimize2`) включает `configurator-focus`: `position: fixed` на `100dvh`, выше хедера сайта (`z-60`, ниже `LeadModal` `z-110`), тело страницы блокируется от скролла.
- Десктоп: сцена слева (растягивается по высоте, aspect-ratio снят), настройки справа с внутренним скроллом; мобильные: сцена 44dvh + настройки + нижняя панель. Выход — кнопка «Свернуть»/«Вернуться», `Escape` и системная кнопка «Назад» (`pushState`/`popstate`), позиция скролла и фокус восстанавливаются.
- Нижняя тонкая панель в фокусе: цена/диапазон/дельта/ошибка расчёта + CTA «Оформить заявку» + «Вернуться». Исходная панель цены и промокод скрыты только в фокусе, после возврата доступны.
- Проверки (CDP, headless Chrome): 1440×900, 390×844 и 800×600 — фокус заполняет вьюпорт, `scrollWidth == innerWidth` (нет горизонтального скролла), настройки скроллятся, `bodyOverflow=hidden`; Esc/Back выходят, `scrollY` восстанавливается (420 → 420), фокус возвращается на кнопку. Кухня и шкаф — работают. `tsc` PASS, `eslint` PASS, vitest `src/components` + `src/lib/configurator` — 460/460 PASS.

### Фикс: слайдеры в фокусе на широких экранах (2026-11-23)
- Причина: внутренние блоки настроек («Состав», «Материалы», «Столешница», «Фурнитура») на ≥1700px включают двухколоночную раскладку, рассчитанную на широкую колонку вне фокуса (52rem). В фокусе колонка ~432px → слайдеры сжимались в точки, подписи обрезались.
- Исправление: в `.configurator-focus` внутри `.configurator-settings` на ≥1700px двухколоночные блоки принудительно переводятся в один столбец; `col-start/row-start/row-span` нейтрализуются; вкладки остаются 2×2 (добавлен класс `configurator-tabs`).
- Проверки: 1920×1080 — все слайдеры «Состава» шириной 319px, выстроены друг под другом (Нижний ряд, Высота цоколя, Пеналы, Верхний ряд, Ширина/Глубина модуля); «Материалы», «Столешница», «Фурнитура» — одноколоночные, без обрезки; 1440×900 и 390×844 без изменений; Esc/Back и восстановление скролла работают; `tsc` PASS, `eslint` PASS, vitest 460/460 PASS.

### «Состав» в фокусе: панель шире, «Высота рядов» — 4 ползунка друг под другом (2026-11-23)
- Панель настроек в фокусе расширена: `clamp(26rem, 34vw, 36rem)`; внутренние двухколоночные блоки включаются по ширине панели (`@container`, порог 36rem), а не по вьюпорту; вкладки остаются 2×2.
- «Высота рядов»: убраны кнопка «Свернуть/Изменить» и сводка; четыре ползунка (Нижний ряд, Высота цоколя, Пеналы, Верхний ряд) всегда показаны и выстроены в один столбец. Остальные вкладки/панели не менялись.
- В фокусе слайдеры компактнее (без числовой шкалы/пинов, плотнее отступы), значения справа сохраняются.
- Проверки: 1920×1080 — «Состав» без скролла (`scrollH = clientH = 916`), 4 ползунка по 193px друг под другом; 1440×900 — ползунки 377px, остаётся внутренний скролл 143px (цена всегда-раскрытых 4 ползунков); Esc/Back и восстановление скролла работают; `tsc` PASS, `eslint` PASS, vitest 460/460 PASS.

### Модуль «Бутылочница»: отрисовка карго и запрет полок (2026-11-23)
- Отрисовка: в `KitchenScene` вместо четырёх горизонтальных линий (читались как полки) рисуется покупной карго-механизм, как в секции мойки: рама со стойками/кронштейнами, две проволочные корзины с прутьями и двойным ободом; для корпуса 30 см — бутылки и центральный разделитель.
- Калькулятор: в панели выбранного модуля «Полок» больше не показывается; вместо него пояснение «Наполнение — карго-бутылочница…». `normalizeKitchen` принудительно обнуляет `shelves`/`drawers` у `type === "bottle"` (включая старые проекты); Engine и legacy pricing не учитывают полки бутылочницы в цене.
- Проверки: UI (CDP) — у бутылочницы 20/30 см нет контрола «Полок», есть карго-пояснение, ширина 15/20/30; в сцене рендерятся рама + две корзины, у 30 см — бутылки/разделитель. API preview: конфиг с `bottle 30 shelves=5, drawers=2` и с нулями дают одинаковый итог (**338 600 ₽**). `tsc` PASS, `eslint` PASS, vitest (configurator, qa, calculation-inputs, components) — **486/486 PASS**.

### Пенал с техникой: единый модуль, СВЧ/духовка и вертикальные слоты (2026-11-23)
- Модель: `tall` получил поля `pannalOven`, `pannalMicrowave`, `pannalMicrowaveSizeMm` (380/450), `pannalOrder`; старый тип `oven` при нормализации мигрирует в `tall` с духовкой. Из «Добавить модуль» убрана карточка «Техника» — пенал один.
- Правила: любой прибор фиксирует ширину **60 см** (даже если пенал был шире); высота автоматически поднимается до минимально необходимой (в примере 220 → 223 см), верхний шкаф ≥30 см; порядок приборов меняется кнопкой «Поменять» (духовка/СВЧ), СВЧ 380 или 450 мм; допускается СВЧ без духовки.
- Раскладка (`lib/configurator/pannal.ts`): низ выровнен по линии столешницы, затем слоты техники (духовка 59.5 см, СВЧ 38/45 см), верхний шкаф забирает остаток.
- 2D: фронты духовки (стекло + ручка) и СВЧ (стекло + панель управления) в вычисленных слотах; в «наполнении» — ниши с усиленным горизонтом, полки только в верхнем шкафу.
- Цена: ниша + усиление на каждый прибор (2 200 + 1 800 за прибор), техника не тарифицируется; валидация ширины/высоты.
- Проверки: UI (CDP) — «Пенал» без «Техники», переключатели духовки/СВЧ, фикс ширины 60, авто-высота 223 см, верх 31 см, смена порядка «СВЧ → духовка», отрисовка фронтов и ниш; API preview конфига с паннетом 90 см/223 см — 200, **392 400 ₽**. `tsc` PASS, `eslint` PASS, vitest **1453/1453 PASS** (134 файла).

### Пенал: убраны пояснения, СВЧ только 450 мм (2026-11-23)
- Удалены тексты: «Пенал 60 см под холодильник…», «Ниша 600 мм, фронт 595 мм…», «Встроенная микроволновка: 380 или 450 мм…».
- СВЧ только **450 мм**: выбор размера убран, старые записи 380 мм при нормализации читаются как 450; высота СВЧ 45 см, поэтому включение духовки+СВЧ поднимает пенал 220 → **230 см** (верхний шкаф 31 см).
- Проверки: UI (CDP) — тексты отсутствуют, опции 380 нет, ширина 60, высота 230; `tsc` PASS, `eslint` PASS, vitest **1453/1453 PASS**.

### 2D: «Сетка модулей», единая столешница и исключение пенала (2026-11-23)
- Кнопка **«Сетка модулей»** в шапке 2D-схемы (рядом с «Сохранить»/«Показать наполнение»), `aria-pressed`, только для кухни.
- Оверлей сетки: ярко-зелёные границы нижнего ряда идут вверх по фартуку, границы верхнего — вниз пунктиром + горизонтали по верху столешницы и низу верхнего ряда; совпадения складываются в сплошную линию. `pointer-events: none`.
- Столешница: одна плита на непрерывный участок тумб (без шва на каждом модуле); выступ 0,8 см только на открытом торце ряда; **поверх пенала/техники не рисуется** — пенал разрывает столешницу на участки. Швы между тумбами показываются только в режиме сетки.
- Верхний ряд без drop-shadow (тень падала на фартук и читалась как линии вниз по плитке).
- Проверки: CDP — кнопка есть, `aria-pressed` меняется, 25 линий сетки (2 цвета, пунктир), столешница одним прямоугольником 59.2×180.8 (не заходит на пеналы); grid-off — линий нет; `tsc` PASS, `eslint` PASS, vitest **1453/1453 PASS**.

### Сетка модулей: без горизонталей, верх — розовый (2026-11-23)
- Убраны горизонтальные линии сетки по столешнице/низу верхнего ряда — остались только вертикальные границы.
- Нижние границы (зелёные) строятся только по тумбам (без пеналов/техники); пенал больше не обводится «квадратом».
- Границы верхнего ряда — розовые (`#db2777`), ниже низа верхнего ряда — пунктиром.
- Проверки (CDP): 0 горизонтальных зелёных линий, 4 зелёные вертикали в диапазоне тумб (60/120/180/240), 6 розовых линий (3 границы × 2), пеналы вне сетки; `tsc`/`eslint` PASS, vitest 1453/1453 PASS.

### Свет: непрерывная подсветка верхнего ряда (2026-11-23)
- Причина «затухающих линий строго между верхними модулями»: glow подсветки рисовался отдельно на каждый модуль с отступами (`x+0.5…width−1`, линии `x+2…width−2`). На стыках оставалась полоса 1–4 см без свечения — она показывала плитку без тёплого свечения, поэтому цвет совпадал с плиткой, а вниз по градиенту линия «затухала».
- Исправление: ореол и градиент свечения тянутся на всю ширину модуля (`x…x+width`), соседние модули стыкуются без разрывов; плитка/швы за пределами glow не меняются.
- Проверки: CDP-снимки с белой и графитовой плиткой — свечение под верхним рядом непрерывное, разрывов на стыках нет; `tsc`/`eslint` PASS, vitest 1453/1453 PASS.

### Пенал: позиции духовки, СВЧ, ящик и холодильник 179 см (2026-11-23)
- Духовка получила два положения: `low` — в нижней зоне как «Плита + духовка» (верх на линии столешницы, под ней 1 выдвижной ящик), `high` — текущее (над нижней секцией).
- СВЧ: доступна только если духовки нет или она `low`; при `high` тумблер заблокирован с пояснением. СВЧ без духовки встаёт в позицию `high`-духовки. Кнопка «Поменять» и подпись про высоту/верхний шкаф удалены, порядок фиксирован.
- Встроенный холодильник: ниша **179 см** от дна корпуса, сверху отдельный верхний шкаф с полками и отдельным фасадом; ширина 60. Холодильник и приборы взаимоисключающие (включение одного снимает другое).
- Ящик под духовкой: 1 шт., тарифицируется направляющими/доводчиком/ручкой; в сцене — отдельный фасад с ручкой.
- Проверки: CDP — `high` блокирует СВЧ (`disabled`), `low` разблокирует; при выборе СВЧ кнопки «Поменять»/подписи нет; холодильник снимает приборы и наоборот; фасады холодильника/верха раздельные; API preview low+mw → 200 (383 000 ₽), fridge → 200 (371 300 ₽); `tsc`/`eslint` PASS, vitest **1456/1456 PASS**.

### Холодильник в пенале: ручки слева (2026-11-23)
- Фасад холодильника: ручка перенесена с правой стороны на левую, тип — выбранный для кухни (`config.handle`); для врезного профиля — вертикальная канавка слева.
- Верхний шкаф над холодильником: ручка слева, того же типа; профиль — вертикальная канавка у левой кромки. Фасады холодильника и верха по-прежнему раздельные.
- Проверки: CDP-снимок с профилем — ручки слева у обоих фасадов; `tsc`/`eslint` PASS, vitest 1456/1456 PASS.

### Пенал: зеркальные ручки по краю ряда (2026-11-23)
- Для пенала сторона ручек зависит от позиции в ряду: крайний левый — ручки справа, крайний правый — слева, в середине — слева. Правило применяется к фасаду холодильника, верхнему шкафу над ним, ящику под духовкой и обычной створке пенала; тип ручки — выбранный для кухни (профиль — вертикальная канавка у кромки открывания).
- Тесты: `pannal-scene.test.ts` — крайний левый пенал: вертикальные ручки на правой кромке (x=116), крайний правый: на левой (x=124). CDP-проверка подтверждает для профиля.
- `tsc`/`eslint` PASS (удалён неиспользуемый импорт), vitest **1458/1458 PASS** (135 файлов).

### «Плита + духовка»: отключаемая духовка, ящики/полки, блокировка с пеналом (2026-11-23)
- Из «Добавить модуль» убрана карточка «Плита»; существующие legacy-модули `hob` продолжают открываться (совместимость сохранена), новые добавляются только как «Плита + духовка».
- В «Плита + духовка» появился тумблер «Духовой шкаф»: при выключении — выбор наполнения **«Ящики» (минимум 2)** или **«Полки»**, взаимоисключающе; при включении — прежняя опция «ящик/глухой фасад под духовкой».
- Цена: без духовки ниша/усиление не начисляются, тарифицируются ящики (2+) или полки; с духовкой — как раньше.
- Блокировка: духовка не дублируется между «Плита + духовка» и пеналом — при активной духовке в одном модуле тумблер в другом заблокирован, добавление «Плита + духовка» при духовке в пенале недоступно.
- Полки без духовки: фасад как у нижних модулей, ручка справа сверху (bar/knob); для профиля — верхняя линия.
- Тесты: `hob-oven.test.ts` +2 кейса (ящики от 2/полки/не оба; духовка не дублируется); `tsc`/`eslint` PASS, vitest **1461/1461 PASS**.

### Полки по уровням хранения (2026-11-23)
- Добавлен справочник назначений (`storage-zones.ts`): специи/чай 150–190, чашки 170–210, тарелки 190–235, крупы 235–290, кастрюли 265–325, бутылки 310–350, техника 335–400 мм (мин/оптимум + причина).
- Модель: `storageZones` — упорядоченные просветы снизу вверх (модуль и секция мойки). Полок = уровней − 1; ручной слайдер сбрасывает уровни. Старые проекты без поля не меняются.
- Расчёт: `Σ opt + (n−1)×16 мм`; при запасе остаток делится **поровну** между уровнями; если не влезает — ошибка (блокирует расчёт/сохранение) с подсказкой замены уровня (например, «Кастрюли» → «Специи»). Полки в сцене рисуются по фактическим просветам; без уровней — равномерно.
- UI: чипы назначений (мультивыбор снизу вверх), список уровней с ↑/↓/удалить, фактический просмотр, кнопка «Равномерно», подсказки с мин/оптимумом. Доступно в базе/верхе/пенале/«Плите + духовке» без духовки/секциях мойки.
- Проверки: `storage-zones.test.ts` (7 кейсов: справочник, равномерный остаток, нехватка + замена, равномерный fallback, нормализация числа полок, блокировка, недоступность при духовке); CDP — 3 чипа дают 2 полки и ошибку нехватки 12 см с подсказкой; `tsc`/`eslint` PASS, vitest **1468/1468 PASS**.

### Фикс: дубли ключей у пинов RangeField (2026-11-23)
- Причина React-ошибки «Encountered two children with the same key»: массив `pins` (например, стандартные размеры мойки) содержал повторяющиеся значения, и `key={pin}` дублировался.
- Исправление: перед выводом пинов — `Array.from(new Set(pins))` (с сохранением фильтра по min/max). Дубли больше не рендерятся.
- Проверки: CDP с открытием мойки и вкладки «Расположение» — консоль без ошибок дублей ключей; `tsc`/`eslint` PASS, vitest 1468/1468 PASS.

### Уровни хранения: нумерация снизу вверх (2026-11-23)
- Список уровней отображается сверху вниз, но нумеруется по факту: **1 — самый нижний**, выше 2, 3 и т.д. Внутренний порядок `storageZones` остался снизу вверх.
- Кнопки ↑/↓ исправлены под отображение: «Выше» увеличивает индекс (поднимает уровень), «Ниже» — уменьшает.
- Проверки: CDP — 3 уровня отображаются как `3 Кастрюли / 2 Крупы / 1 Специи`; `tsc`/`eslint` PASS, vitest 1468/1468 PASS.

### Пенал: названия положений духовки (2026-11-23)
- «Текущее положение» → **«Верхняя часть»**; убраны пояснения «как «Плита + духовка»» и «над нижней секцией».
- Тексты подсказок/валидации про СВЧ переведены на «в верхней части».
- `tsc`/`eslint` PASS, vitest 1468/1468 PASS.

### Пенал: ручка ящика под духовкой по центру, у глухого фасада отсутствует (2026-11-23)
- Ящик под духовкой (low): ручка рисуется горизонтально по центру фасада, как у обычных ящиков (без зеркальной привязки к краю).
- Глухой фасад: ручка не рисуется совсем.
- Проверки: `tsc`/`eslint` PASS, vitest **1469/1469 PASS** (добавлен тест тарификации ящика vs глухого фасада: +4 000 ₽ за фурнитуру ящика).

### Пенал с духовкой: ручка верхнего шкафа как у верхних модулей (2026-11-23)
- Ручка верхнего шкафа над техникой в пенале перенесена к **нижней кромке** и рисуется горизонтально, как у верхних модулей (для профиля — линия по нижней кромке). Сторона — по правилу края ряда (крайний левый → справа, крайний правый → слева).
- `tsc`/`eslint` PASS, vitest 1469/1469 PASS.

### Пенал: убрана вторая (generic) ручка на фасаде (2026-11-23)
- Причина двух ручек: generic-фасад пенала рисовал « tall » ручку на высоте столешницы, а верхний шкаф/холодильник добавляли свою. Для пенала с техникой/холодильником generic-ручка отключена — остаются только ручки фактических фасадов (верхний шкаф, холодильник, ящик).
- `tsc`/`eslint` PASS, vitest 1469/1469 PASS.

### Пенал без нижней духовки: полки (со слайдером и уровнями) или ящики (2026-11-23)
- Если в пенале нет духовки в нижней части (например, только СВЧ или духовка сверху), нижняя секция настраивается отдельно: **Полки** или **Ящики**.
- Полки: слайдер количества (0–10) плюс чипы уровней хранения с расчётом просветов (как в остальных модулях); зоны переопределяют число полок. Ящики: от 2 до 6.
- Расчёт/цена: полки добавляют `kitchen.shelf`, ящики — направляющие/доводчики/ручки; 2D рисует полки по уровням или стопку ящиков в нижней зоне.
- Валидация: ящики 2–6, уровни нижней секции проверяются по её высоте.
- `tsc`/`eslint` PASS, vitest 1469/1469 PASS.

### Фикс: ложная ошибка «Блок ящиков» для нижних ящиков пенала (2026-11-23)
- Причина: общее правило запрещало `drawers` у любого модуля, кроме «Блока ящиков», и не знало про нижнюю секцию пенала.
- Исправление: исключение для `tall` с `pannalLowerType === "drawers"`; диапазон 2–6 проверяется отдельным правилом пенала.
- Тест: СВЧ + нижние ящики 2 шт. → ошибок нет. `tsc`/`eslint` PASS, vitest 1470/1470 PASS.

### 2D «наполнение»: ящики с коробами и направляющими (2026-11-23)
- В режиме «Показать наполнение» ящики рисуются: пунктирный короб каждого ящика + металлические направляющие по бокам. Работает для «Блока ящиков», «Плиты + духовки» без духовки и нижней секции пенала.
- Добавлены тесты `drawer-scene.test.ts` (3 короба для блока, 2 для hobOven без духовки). `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики в «наполнении»: вертикальные пунктиры и направляющие усилены (2026-11-23)
- Добавлены явные вертикальные пунктирные боковины короба и двухслойные направляющие (тёмная база + светлый полоз), контур короба сдвинут внутрь и утолщён — теперь видны и вертикали, и направляющие.
- Тесты `drawer-scene.test.ts` обновлены (3 короба × 2 боковины, цвет направляющих). `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики в «наполнении»: зазоры 13 мм по бокам и 8 мм по вертикали (2026-11-23)
- Короба ящиков больше не примыкают к корпусу: по 13 мм с каждой стороны под направляющую, по 8 мм сверху/снизу и между коробами.
- Направляющие занимают боковой зазор (тёмная база + светлый полоз); высота короба рассчитывается от доступной высоты с учётом всех зазоров.
- Тест `drawer-scene.test.ts` дополнен проверкой 13-мм отступа (`x="61.3"`). `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики в «наполнении»: зазоры 10/10/20 мм, направляющие красные (2026-11-23)
- Сверху от верхнего короба — 10 мм, снизу до дна — 10 мм, между коробами — 20 мм; по бокам — 13 мм на направляющую с каждой стороны.
- Направляющие перекрашены в красный (база `#dc2626`, полоз `#fca5a5`), занимают боковой зазор.
- Тест проверяет 20-мм промежутки между коробами и 13-мм отступ по X. `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики в «наполнении»: направляющие не рисуем, но зазор учтён (2026-11-23)
- Убраны красные направляющие и их полозья из 2D: боковой зазор 13 мм остаётся как место под направляющие, короба и вертикальные пунктиры сохранены.
- `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики в «наполнении»: боковой зазор 20 мм (2026-11-23)
- Зазор под направляющие увеличен до 20 мм с каждой стороны (короб уже на 40 мм); вертикальные зазоры 10/10/20 мм без изменений.
- Тест обновлён (`x="62"`). `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящики: боковой зазор 13 мм, сверху/снизу 20 мм (2026-11-23)
- Боковой зазор под направляющие — снова 13 мм; отступ сверху и снизу корпуса увеличен до 20 мм; между ящиками — 20 мм.
- Тест обновлён (`x="61.3"`). `tsc`/`eslint` PASS, vitest 1472/1472 PASS.

### Ящик под духовкой в «наполнении» пенала (2026-11-23)
- В режиме «Показать наполнение» ящик под духовкой (нижняя часть пенала) теперь рисуется как короб: пунктирный контур + вертикальные боковины, с теми же зазорами (13 мм бока, 20 мм верх/низ).
- Глухой фасад остаётся панелью без короба.
- Тест `drawer-scene.test.ts` +1 кейс (пенал с нижней духовкой и ящиком). `tsc`/`eslint` PASS, vitest 1473/1473 PASS.

### Мойка: ящики секций в «наполнении» без фасадов (2026-11-23)
- Причина: в режиме «Показать наполнение» секции мойки рисовали фасадные прямоугольники с ручками (код фасадов использовался внутри внутреннего слоя).
- Исправление: для `section.drawers` теперь рисуются внутренние короба (`renderDrawerInterior`): пунктирный контур, боковины, зазоры 13/20/20 мм; фасады и ручки в наполнении не рисуются (они есть в обычном режиме через `renderSinkDoors`).
- Расчёт проверен: фасадные панели ящиков учитываются в `sinkFacadeTotals` (площадь фронтов), фурнитура — по `section.drawers` (направляющие/доводчик/ручка), петли только на створки; минимум 2 ящика на секцию.
- Тест `drawer-scene.test.ts` +1 (мойка: 2 короба без фасадов). `tsc`/`eslint` PASS, vitest 1474/1474 PASS.

### «Плита + духовка»: ящик под духовкой в «наполнении» (2026-11-23)
- В режиме «Показать наполнение» под духовкой рисуется короб ящика (пунктир, боковины), если выбрано «Выдвижной ящик»; при «глухом фасаде» — панель без короба.
- Позиция: от низа духовки (вентзазор + 595 мм) до дна корпуса.
- Тесты `drawer-scene.test.ts` +1 (ящик/глухой фасад в hobOven). `tsc`/`eslint` PASS, vitest 1475/1475 PASS.

### Верхний шкаф: сушилка и хранение посуды (2026-11-23)
- Добавлено наполнение верхнего шкафа: `upperFill` — «Полки» / «Сушилка» / «Посуда». При сушилке/посуде полки заменяются (shelves=0), слайдер полок скрыт.
- 2D в «наполнении»: серыми линиями рисуется сушилка (каркас, прутья, поддон) с тарелками и чашками, либо хранение посуды (стопка тарелок, ряд чашек, полка). Без опции — прежние полки.
- Тест `drawer-scene.test.ts` +1 (сушилка/посуда, серые линии и эллипсы). `tsc`/`eslint` PASS, vitest 1476/1476 PASS.

### Фикс: ложная ошибка «Блок ящиков» у пенала после перезагрузки (2026-11-23)
- Причина: в сохранённом пенале оставался старый `drawers > 0` (например, после переключения с нижних ящиков на полки/духовку). При загрузке нормализация его не очищала, и общее правило валидации выдавало «Выдвижные ящики доступны в отдельном модуле «Блок ящиков»».
- Исправление: нормализация пенала очищает `drawers` во всех режимах, кроме `pannalLowerType === "drawers"` (пустой пенал, холодильник, духовка внизу, полки нижней секции, СВЧ с полками). В режиме нижних ящиков по-прежнему 2–6.
- Тест: старые `drawers` на пустом пенале и при нижней духовке → 0, ошибки «Блок ящиков» нет. `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Верхний шкаф: вместо «посуды/сушилки» — блок сушилки как коммуникации (2026-11-23)
- Удалён выбор «Посуда»; «Сушилка» стала одним тумблером. Детальная отрисовка тарелок/чашек убрана.
- В «наполнении» сушилка обозначена пунктирным блоком как зона коммуникаций: рамка, разделитель ярусов, подписи «Кружки · 200–250», «Тарелки · 320–350», «Сушилка», прутья нижнего яруса. Полки при сушилке заменяются.
- Старые `upperFill: "dishes"` нормализуются в обычные полки.
- Тест обновлён (блок сушилки, без эллипсов). `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Сушилка: без решётки, два блока 350/250 (2026-11-23)
- Убраны прутья решётки. Внутри блока сушилки рисуются два прямоугольника с подписями: нижний «Тарелки · 350» (35 см) и верхний «Кружки · 250» (25 см), плюс общая пунктирная рамка и метка «Сушилка».
- `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Сушилка: остаток высоты под полки (2026-11-23)
- Блоки 350/250 прижаты к низу; если над сушилкой остаётся ≥10 см, остаток делится полками (шаг ~25 см), линии серые. Пунктирная рамка остаётся по всему отсеку.
- `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Сушилка 600 мм + настраиваемые полки над ней (2026-11-23)
- Пунктирная рамка рисуется только вокруг блока сушилки высотой **600 мм** (350 тарелки + 250 кружки), а не по всему модулю.
- Остаток высоты сверху — настраиваемые полки: слайдер «Полок над сушилкой» (значение `shelves`), на схеме рисуются серыми линиями; уровни хранения считаются по свободной высоте.
- Нормализация больше не обнуляет счётчик полок при включении сушилки.
- Тест: сушилка + 2 полки при высоте 100 см → 2 линии полок. `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Полки над сушилкой — стиль как у обычных модулей (2026-11-23)
- Линии полок над сушилкой теперь используют цвет/толщину обычных полок (`shade(bodyColor, -18)`, 1.1, отступ 1.5 см), а не серые тонкие.
- Тест обновлён (2 линии полок при высоте 100 см). `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Полки над сушилкой: первая — сразу над пунктиром (2026-11-23)
- Первая полка рисуется на 1.5 см выше верхней пунктирной кромки сушилки, остальные распределяются вверх с равным шагом; верхний предел — внутренняя кромка модуля.
- `tsc`/`eslint` PASS, vitest 1477/1477 PASS.

### Верхний шкаф: встроенная вытяжка (2026-11-23)
- Опция `builtInHood` для `wall`: ширина фиксируется 60 см; корпус короче на 50 мм, низ занимает видимая часть вытяжки — низ шкафа остаётся в одной линии с другими модулями.
- Фасад открывается над корпусом без изменений; вытяжка рисуется отдельной нижней полосой (тёмная панель с прорезями).
- В «наполнении» зона вытяжки обозначена как коммуникации: пунктирный блок с подписью «Вытяжка».
- Полки, сушилка, уровни в таком шкафу недоступны (нормализация очищает, валидация блокирует).
- Свет: вытяжка прерывает ленту — модуль исключается из `availableLength`, сегменты делятся, `excludedM` учитывает 60 см; LED под вытяжкой не рисуется.
- Цена: площадь корпуса/фасада считается по высоте −50 мм (`effectiveHeight`).
- Тесты: свет (2 сегмента, исключено 0,6 м), сцена (подпись «Вытяжка»), полный прогон 1479/1479 PASS; `tsc`/`eslint` PASS.

### Вытяжка: зона на весь объём шкафа (2026-11-23)
- В режиме «Показать наполнение» пунктирная зона «Вытяжка» теперь занимает весь внутренний объём верхнего шкафа (от верха до низа), подпись по центру; раньше рисовалась только нижняя полоса 50 мм.
- Фасадный вид без изменений: корпус короче на 50 мм, внизу видимая панель вытяжки.
- `tsc`/`eslint` PASS, vitest 1479/1479 PASS.

### Вытяжка: подпись на видимой панели (2026-11-23)
- На нижней видимой панели вытяжки (50 мм) добавлена надпись «Вытяжка»; прорези уменьшены, чтобы не пересекать текст. В «наполнении» подпись на весь объём сохраняется.
- Тест проверяет подпись и в фасадном режиме. `tsc`/`eslint` PASS, vitest 1479/1479 PASS.

### Вытяжка: подпись только в режиме наполнения (2026-11-23)
- Убрана надпись «Вытяжка» с видимой нижней панели в фасадном режиме; прорези восстановлены на всю высоту полосы. В «Показать наполнение» подпись на весь объём шкафа сохранена.
- `tsc`/`eslint` PASS, vitest 1479/1479 PASS.

### Верхний шкаф: убрана подсказка в заголовке панели (2026-11-23)
- У выбранного верхнего шкафа больше нет иконки «?» с описанием пресета в заголовке панели; остальные модули без изменений.
- `tsc`/`eslint` PASS, vitest 1479/1479 PASS.

### Push-to-open на модуль (2026-11-23)
- Модуль получил `pushToOpen?: boolean`; эффективно `module.pushToOpen ?? config.pushToOpen` (старые проекты с глобальным флагом работают как раньше).
- Из вкладки «Фурнитура» убраны карточка «Без ручек» и глобальный тумблер Push-to-open. В панели выбранного модуля («Состав») добавлен `SwitchRow «Push-to-open»`.
- Ручка модуля: `moduleHandle = push ? "none" : config.handle`; все `HandleMark` в 2D используют эффективную ручку — у push-модуля ручек нет (створки, ящики, мойка, пенал, холодильник, вытяжка).
- Расчёт: для push-модуля не начисляются ручки; за каждый открывающийся фронт (створки **и фронты ящиков**) добавляется `pushToOpenPerDoor`; поддержаны мойка, пенал, «Плита + духовка», ящики.
- Валидация: глобальное правило «push требует без ручек» удалено.
- Тесты: helper/цена (дверь +570, 3 ящика +1 710 vs ручки bar), сцена без ручки, обновлён validation-тест. `tsc`/`eslint` PASS, vitest 1482/1482 PASS.

### Push-to-open: убрано пояснение (2026-11-23)
- У тумблера «Push-to-open» в панели модуля удалена подпись «Модуль без ручки: открывание нажатием; фурнитура учитывается в цене модуля.».
- `tsc`/`eslint` PASS, vitest 1483/1483 PASS.

### Push-to-open ящика под духовкой — отдельно (2026-11-23)
- Новое поле `ovenDrawerPushToOpen?: boolean`: ящик под духовкой (пенал low и «Плита + духовка») настраивается отдельно от push-to-open модуля; по умолчанию наследует флаг модуля.
- Если у ящика push отключён явно, ручка возвращается независимо от push остальных фронтов модуля.
- UI: тумблер «Push-to-open ящика под духовкой» появляется при выбранном выдвижном ящике (пенал/«Плита + духовка»).
- Расчёт/сцена: push за 1 фронт вместо ручки; HandleMark ящика использует эффективный флаг; поддержаны оба модуля.
- Тесты: helper-наследование/переопределение и цена (+570 ₽ от ручки bar). `tsc`/`eslint` PASS, vitest 1484/1484 PASS.

### Г-образный угловой модуль кухни — честный L-вариант (2026-11-25)
- Модель: типы `corner` (низ) / `wallCorner` (верх), `row: main|side`, `cornerSide` (габарит вдоль перпендикулярной стены, дефолт = `width`), `orientation: 0/90/180/270` у конфига. Все поля additive-optional, старые проекты читаются без миграции.
- Геометрия плана (`src/lib/configurator/cornerPlan.ts`): угол = union двух прямоугольников одним замкнутым 6-вершинным путём (без двойного контура и зазора), внутренняя линия стыка, фасад — одна створка на основной ноге; ноги раскладываются вплотную (угол → основная вправо, ответвление вниз); ориентация применяется одним поворотом вокруг начала координат (внешний угол стен).
- Режим «План» (вид сверху): новый `KitchenPlan.tsx` + переключатель «Вид сверху/План» в шапке сцены; при наличии угла план включается автоматически (пока вид не выбран вручную). Стены по двум перпендикулярам, размеры ног, invalid/выделение/кнопки перемещения работают как во фронтальной схеме.
- `SelectionOutline` расширен контуром `points`: выделение идёт по реальной геометрии (вогнутая вершина — без скобки).
- Раскладка/перемещение учли ногу: угол всегда первый в основной ноге, `kitchenMove` двигает модули только внутри своей ноги, угол в перемещении не участвует (закреплён в стыке стен).
- Панель: добавление угловых типов (≤1 на зону), «Сторона кухни» (основная/ответвление), ползунок «Габарит вдоль второй стены»; валидация угловых правил добавлена.
- Админ-импорт: пресеты с `basePrice = 0` не создают PriceItem/ModulePreset (контракты 91/88/9 сохранены, цена не менялась); QA-генератор исключает угловые типы.
- Верификация: `tsc` PASS, `eslint .` PASS, **vitest 142 файла / 1507 тестов PASS** (новые: cornerPlan 17, KitchenPlan render 5, KitchenScene render 1), `next build` PASS. Commit/push не выполнялись.

### Г-образный угол: тарификация как остальных модулей (2026-11-25)
- `corner.basePrice = 8200`, `wallCorner.basePrice = 6800` — ставки-аналоги base/wall; формула общая (`basePrice` + площадь × глубинный коэффициент + фасад/фурнитура/опоры), `cornerSide` отдельно не тарифицируется (решение владельца).
- Найдено тестом паритета и исправлено: угол выпадал из длины столешницы (расхождение 8 550 ₽). `pricing.ts:kitchenCountertopWidth` и inline-расчёт `engine.ts` теперь включают `corner` как обычный напольный модуль.
- Углы добавлены в состав: `KITCHEN_MODULE_TYPES`, `KITCHEN_TYPE_META`, `KITCHEN_MODULE_GROUPS` → preflight состава и `/admin/modules` их видят.
- Импорт: появились 2 PriceItem и 2 ModulePreset; контракт CA-T-208 ревизован 91/88/9 → **93/90/11** (оракулы обновлены, ожидания не «подгонялись» — состав изменён осознанно).
- UI: карточка добавления угла показывает цену; подсказка про вторую ногу.
- Новый `corner-pricing.test.ts` (5 тестов): ставки в снимке, расчёт без ошибки «нет пресета», паритет corner=base / wallCorner=wall, независимость цены от `cornerSide`.
- Верификация: `tsc` PASS, `eslint .` PASS, vitest **143 файла / 1512 тестов PASS**, `next build` PASS. Production-публикация новой PricingVersion — OPEN (нужно согласование).

### Выпуск версии прайса demo-2026-03 с угловыми ставками (2026-11-25)
- `PRICING.version` → `demo-2026-03` (golden-тест обновлён). Импорт `src/content` в локальное SQLite: +2 ставки (corner 8 200 ₽, wallCorner 6 800 ₽), конфликтов нет.
- Публикация: `price-demo-2026-03` — status published, seq 4, snapshot 99 (90 импортируемых used + 9 legacy), предыдущая `price-demo-2026-02` → superseded. Перед операцией снят backup `data/backups/formakub-before-corner-publish-*.db`.
- ModulePreset для углов создаётся только bootstrap-процедурой (в admin API create нет); добавлены разовой миграцией через тот же `buildBootstrapPlan` + Storage Adapter: пресетов стало 11, `priceRef` ведут на новые ставки. Оба временных скрипта удалены.
- Live-проверка на работающем приложении (`:3000`): POST `/api/calculation-inputs` (preview, угол 90 + тумба 60 + верх 60) → 200, total **90 000 ₽**, ставка `kitchen.module.corner.basePrice = 8 200` в снимке. Ошибки «нет ModulePreset» больше нет.

### Аксонометрия угловой кухни (2026-11-25)
- Новая проекция `src/lib/configurator/axonometric.ts`: локальные координаты X (основная стена) / Y (ответвление) / Z (высота), одна линейная проекция `S = X·u + Y·v + Z·w`, одинаковый масштаб сторон, ракурс 10–60° (по умолчанию 35°). Поворот модели для ориентаций 0/90/180/270 — до проекции.
- Сцена строится только из существующих раскладок/фасадов/опор: корпуса, фасады с панелями и ручками, техника, цоколь, опоры, LED, единая L-столешница без двойного учёта угла и без заезда на пеналы.
- Порядок отрисовки — painter's algorithm по глубине, детерминированный tie-break; hit-полигоны и выделение строятся по той же проекции (угол — один L-контур, 6 вершин).
- Компонент `KitchenAxonometric.tsx`: адаптивный `viewBox`, выносные размеры за габарит, кнопки перемещения вдоль ноги, invalid-подсветка.
- UI: сегмент «Фасад / План / Угол»; для угловой кухни по умолчанию включается «Угол» (автовыбор отключается ручным выбором), слайдер «Ракурс» — локальное состояние, в конфиг/проект не пишется.
- Верификация: `tsc` PASS, `eslint .` PASS, **145 файлов / 1534 теста PASS**, `next build` PASS; браузерные скриншоты: угловая кухня (аксонометрия по умолчанию, 35°) и прямая (фронтальная схема без изменений).

### Связь глубин верхнего и нижнего рядов (2026-11-25)
- Исправлена нормализация: глубину ряда теперь задаёт обычный модуль (`normalizeKitchenDepth`, `KitchenPanel.depthRange/addModule`), а не угловой. Ранее угол, стоящий первым в массиве, мог переопределить выбранную глубину ряда.
- Исправлена аксонометрия: верхний угловой модуль (`wallCorner`) строится по глубине верхнего ряда (`mainUpperDepth`/`sideUpperDepth`), а не по глубине нижнего. Визуально верхний L-корпус стал глубиной 35 см при нижнем 55.8 см и не реагирует на изменение нижнего ряда.
- Добавлены тесты `depth-coupling.test.ts` (6): независимость рядов, порядок угла в массиве, аксонометрия (обе ноги верхнего угла = глубина верхнего ряда), план (толщина рук = глубина верхнего ряда).
- Верификация: `tsc` PASS, `eslint .` PASS, **146 файлов / 1540 тестов PASS**, `next build` PASS; сервер перезапущен, демо-проект проверен визуально.

### Вид «на уровне глаз» (перспектива от первого лица) (2026-11-25)
- В `axonometric.ts` добавлена перспективная камера: высота глаз 165 см, азимут 10–80°, FOV 55°; позиция камеры и цель считаются от габаритов кухни, поворот ориентации применяется к камере и точкам согласованно. Проекция — перспективное деление, painter sort по глубине камеры; hit-полигоны, выделение и размеры используют ту же функцию.
- Режим «Угол» теперь по умолчанию открывается «на уровне глаз»; переключатель «Глаза/Сверху» сохраняет прежнюю параллельную аксонометрию. Слайдеры «Ракурс» (азимут) и «Высота» (140–190 см) — локальное состояние, в конфиг/проект не пишутся.
- Кадр симметричен относительно геометрии: размеры могут выноситься в сторону, кухня остаётся по центру.
- Тесты: +6 в `axonometric.test.ts` (камера, hit при разных азимутах/высотах, порядок, размеры, normalizeView, высота) и +4 в render-тесте (перспектива по умолчанию, смена параметров, L-выделение, центрирование).
- Верификация: `tsc` PASS, `eslint .` PASS, **146 файлов / 1550 тестов PASS**, `next build` PASS; приложение перезапущено, демо-проект проверен визуально.

### «Правый/левый угол» и отказ от настройки высоты камеры (2026-11-25)
- Добавлено additive-поле `handedness` у угловых модулей (`right` по умолчанию). Нормализация распространяет одно значение на нижний и верхний угол (приоритет нижнего) и снимает поле с обычных модулей; старые проекты читаются как `right`.
- План зеркалит ответвление в −Y через `mirrorPlanY`; L-контур, стены, фасады и размеры перестраиваются совместно.
- Аксонометрия и перспектива зеркалят модель до поворота ориентации, камера автоматически оказывается снаружи раскрытия: для левого угла ответвление видно справа.
- Панель углового модуля: сегмент «Правый угол / Левый угол» с подсказкой; все виды подхватывают значение.
- Из шапки убрана настройка «Высота» — остался только «Ракурс»; камера на уровне глаз 165 см фиксирована.
- Тесты: `handedness.test.ts` (11). Верификация: `tsc` PASS, `eslint .` PASS, **147 файлов / 1561 тест PASS**, `next build` PASS; визуально проверены правый (9kxcw6gm) и левый (du4xc5wy) угол.

### Удаление вида «Сверху» (2026-11-25)
- Из шапки убран переключатель «Глаза/Сверху» и связанная ветка: режим «Угол» всегда показывает камеру на уровне глаз (165 см), остаётся только слайдер «Ракурс» (азимут 10–80°).
- `KitchenAxonometric` принудительно использует перспективу; проп `angleDeg` удалён. «Фасад» и «План» сохранены, прямая кухня — без изменений.
- Внутренняя параллельная проекция в библиотеке оставлена только для тестов геометрии и не доступна из интерфейса.
- Верификация: tsc/eslint PASS, **147 файлов / 1561 тест PASS**, build PASS; сервер перезапущен, скриншот подтверждает отсутствие «Сверху».

### Фасад по стене для угловой кухни; параллельная проекция удалена (2026-11-25)
- `wallFacade.ts`: видимые ширины угла по стене (`A − ts`, `B − tm`) и конфигурация фасада одной стены — угол-половина + модули только этой ноги (нижний и верхний ряд).
- `KitchenScene` строит фасад из этой конфигурации: угол больше не рисуется как прямой на всю ширину; переключение стены не меняет выбор модулей, а если выбран модуль скрытой стены — выбирается угол. Кнопки перемещения для угла скрыты (он закреплён).
- В режиме «Фасад» добавлена стрелка со стороны угла «Стена B / Стена A» — переключение на другую стену.
- Параллельная проекция удалена полностью: из `axonometric.ts` убраны параллельный базис, `projectionFor`, `normalizeAxAngle`, константы углов сверху и ветка `projection`; `KitchenAxonometric` и тесты используют только перспективу 165 см. Вид «Угол» — единственный угловой вид.
- Верификация: `tsc`/`eslint` PASS, **148 файлов / 1568 тестов PASS**, `next build` PASS; CDP-скриншоты обоих фасадов (стрелка работает, угол-половина 34 см, общая длина 214 / 105 см).

### Удаление «правого/левого угла» (2026-11-25)
- Причина: зеркальная геометрия в фиксированной комнате некорректна — `left` ставил основную ногу за стену (`y<0`), из-за чего план/угол расходились с фасадами.
- Удалены: UI-сегмент «Правый/Левый угол», `patchHandedness`, `kitchenHandedness`/`mirrorPlanY`, зеркалирование в перспективной камере, поле `scene.handedness`. Стороны остаются через переключатель «Стена A/B» в «Фасаде».
- Совместимость: `handedness` остаётся optional в строгой схеме (старые проекты открываются), но игнорируется и снимается при нормализации; план канонический.
- Тесты: удалены 11 handedness-тестов, добавлен compat-тест (поле снимается, основная нога `y>=0`, ответвление в `+Y`). Верификация: tsc/eslint PASS, **147 файлов / 1560 тестов PASS**, build PASS; сервер перезапущен, UI без лишнего блока.

### Зеркальный вид «угол слева/справа» (2026-11-25)
- В шапке конфигуратора (для угловой кухни) добавлена кнопка **«Отразить»**: переключает угол слева/справа, зеркаля отображение, а не геометрию проекта.
- План: `kitchenPlanGeometry(config, mirror)` отражает X (стены, модули, размеры, выделение); поворот подписей нормализован, текст не переворачивается.
- Угол: `buildAxonometricScene(..., mirrorX)` зеркалит экранный X; hit-области, размеры и выделение строятся из той же проекции.
- Фасад: `mirrorFacadePlacements` отражает ряд, угол уходит на правый край, порядок модулей обратный; цоколь/столешница считаются от фактического диапазона, кнопки перемещения инвертируют направление; стрелка выбора стены переезжает на сторону угла.
- Ограничение: внутренние детали модулей не зеркалятся (остаются читаемыми); меняются позиции/порядок.
- Верификация: tsc/eslint PASS, **148 файлов / 1564 теста PASS**, build PASS; CDP-скриншоты всех трёх видов в зеркале.

### Чипы, drag-and-drop, тёмная тема, план (2026-11-25)
- Чипы нижнего ряда/пеналов и верхнего ряда строятся в порядке 2D-раскладки (`kitchenChipOrder`), в зеркальном виде порядок обратный.
- Добавлен drag-and-drop чипов (`reorderKitchenModule`): перетаскивание в пределах той же зоны и ноги, подсветка цели, перестановка сразу перерисовывает схему. Между ногами/рядами перестановка запрещена.
- Тёмная тема: `ThemeToggle` в шапке, хранение в localStorage, учёт `prefers-color-scheme`, inline-инициализация без вспышки; переопределены токены, glass-панели, чипы, сцена, подписи и размерные линии.
- План: зеркальный вид корректен в обе стороны; подписи размеров сдвинуты по нормали от линии, угол текста нормализуется (не вверх ногами).
- Верификация: tsc/eslint PASS, **149 файлов / 1568 тестов PASS**, build PASS; CDP-скриншоты тёмной темы и плана (слева/справа).

### Уточнения: слот при drag, тёмная тема, разметка высот (2026-11-25)
- При перетаскивании чипа на месте вставки появляется слот шириной с перетаскиваемый чип (до/после — по позиции курсора); после drop порядок меняется и схема перерисовывается. Проверено CDP: перестановка «Ящики ↔ Пенал» с обновлением фасада.
- Тёмная тема стала плоской: `#121212` фон, `#1a1a1a` панели, `#1c1c1c` сцена — без радиальных градиентов.
- Разметка высот перенесена на сторону, противоположную чипу угла: угол слева → размеры справа, угол справа → размеры слева; текст повёрнут и не пересекает чип.
- tsc/eslint PASS, **149 файлов / 1569 тестов PASS**, build PASS; CDP-скриншоты.

### Уточнения 2026-11-26: drag, разметка, тёмная тема, виды
- Drag-and-drop переписан на контейнерный расчёт вставки: «замороженные» rect чипов, один слот на зону, цель — только чипы той же ноги; вставка до/после по позиции курсора. Проверено: «Пенал» перед «Ящики» — порядок чипов и схема обновились.
- Тёмная тема: плоский фон `#121212`, панели `#1a1a1a`, сцена `#1c1c1c`; добавлены контрастные цвета подписей и размерных линий.
- Разметка высот переносится на сторону, противоположную чипу угла; чип и метрики не пересекаются.
- Угол в перспективе по умолчанию согласован с планом/фасадом A (основная нога справа); «Отразить» переключает сторону.
- tsc/eslint PASS, **149 файлов / 1569 тестов PASS**, build PASS.

### Drag чипов переведён на pointer-events (2026-11-26)
- Причина «не падает в разрыв»: HTML5 DnD мог не доставлять drop после перерисовки слота. Переведено на pointer-events: pointerdown с захватом, порог 6 px, слот и цель считаются по «замороженным» rect; pointerup вставляет чип в разрыв.
- Работает мышью и тачем (`touch-action: none` на чипах); обычный клик без движения по-прежнему выбирает модуль.
- Проверено CDP `Input.dispatchMouseEvent` (реальные mouse-события): «Пенал» → перед «Ящики», слот 1, порядок и схема обновились.

### Точная вставка чипа при перетаскивании (2026-11-26)
- Индекс вставки заменён на «ближайший чип по расстоянию до центра» — корректно при переносе строк и перетаскивании через 2+ чипа.
- На `pointerup` цель пересчитывается по фактической точке отпускания (раньше могла использоваться устаревшая позиция pointermove).
- Проверено реальными mouse-событиями: «База60» через две ячейки встаёт после «Пенал», а не в первую.

### Перетаскивание: устранена вставка «в предыдущую» (2026-11-26)
- Цель вставки — любой чип той же зоны, включая ответвление; при переносе на другую стену модуль меняет `row` (угол не перетаскивается).
- Drop использует показанный слот (WYSIWYG), а не координаты pointerup; это исключает расхождение «разрыв там, а чип в предыдущей».
- Проверено CDP реальными событиями: вправо через 2 ячейки, влево через 2, перенос на другую стену; tsc/eslint PASS, **149 файлов / 1571 тест PASS**, build PASS.

### Тёмная тема: ровный фон (2026-11-26)
- Градиент давали не токены, а декоративные radial-«свечения» в Hero/Footer/карточках и шумовой слой `body::before`. В тёмной теме они отключены, фон html/body — `#121212`.
- Проверено: главная и конфигуратор в тёмной теме — ровный фон; tsc/eslint/build PASS, 149 файлов / 1571 тест PASS.

### Ползунки: трек больше не пропадает (2026-11-26)
- Причина: `.range` имел трек `rgba(22,19,16,0.15)` — на тёмном фоне его не было видно, оставались только риски. В тёмной теме трек был тёмным.
- Трек сделан 3px и контрастным: светлая тема `rgba(22,19,16,0.22)`, тёмная `rgba(255,255,255,0.24)`; добавлен стиль для Firefox. Проверены все `RangeField` калькулятора, «Ракурс» и мини-конфигуратор; скриншоты обеих тем.

### Вид «Угол»: высоты как в фасаде, разметка вне габарита (2026-11-26)
- В перспективе добавлены три высоты: низ до столешницы, пенал (если есть), верхний ряд от пола — вместо одной общей.
- Высотные линии вынесены за правый габарит геометрии, подписи разнесены по вертикали, поэтому высокий пенал больше не пересекает измерение.
- Обновлены тесты (`axonometric.test.ts`, 18); скриншот подтверждает 226/220/98 справа; tsc/eslint/build PASS.

### Вид «Угол»: паритет с «Фасадом» (2026-11-26)
- Палитра приведена к фасаду: градиенты фасада/корпуса/столешницы с теми же стопами, цвет ручек, тёмное стекло техники, металлическая мойка.
- Столешница: вырез мойки + внутренняя чаша + смеситель, чёрная варочная панель (hob/hobOven); вырезы рисуются поверх всех граней (не скрываются большой плоскостью), угловой квадрат без внутренних кромок.
- Цоколь — одна непрерывная полоса на ногу (2 грани), угол продолжает полосу; убраны швы между модулями.
- Ручки: нижние створки — сверху справа, верхние — снизу справа, ящики — сверху по центру, пенал — вертикально слева, бутылочница — по центру.
- Добавлены схематичные ниши техники пенала, линия холодильника, тёмная зона вытяжки, рама/корзины бутылочницы; «Сетка модулей» работает в «Угле».
- Ограничения: рисунок плитки (только цвет), «Показать наполнение» в «Угле» скрыто (доступно в фасаде/плане), чаша/техника схематичны.
- Верификация: `axonometric.test.ts` (19), полный прогон **149 файлов / 1573 теста PASS**, tsc/eslint/build PASS; демо-проект `g3pc99rk`.

### Камера: сохранение и свободный dev-режим (2026-11-26)
- Текущая камера «Угла» сохраняется в `localStorage["formakub-camera"]` (азимут, наклон, дистанция, крен, пан, FOV, зеркало) и восстанавливается при загрузке; по умолчанию — прежние 40°/165 см/FOV 55.
- Для разработчика добавлен режим `?devcamera=1`: панель «Камера (dev)» с ползунками и сбросом; ПКМ — орбита, СКМ/Shift+ПКМ — пан, колесо — зум. Проекция расширена наклоном/дистанцией/креном/паном; hit, выделение и размеры строятся из той же камеры.
- Проверено CDP: изменения слайдеров/колеса/орбиты пишутся в хранилище и переживают reload; tsc/eslint PASS, **149 файлов / 1575 тестов PASS**, build PASS.

### Кнопка «Камера» для dev-режима (2026-11-26)
- В шапке сцены (только вид «Угол») добавлена видимая кнопка **«Камера»**: открывает/закрывает панель свободной камеры без URL-параметра. `?devcamera=1` и env остаются для авто-открытия.
- Панель: азимут/наклон/дистанция/крен/FOV + сброс; ПКМ-орбита, СКМ/Shift+ПКМ-пан, колесо-зум. Настройки сохраняются в localStorage.
- Проверено CDP: кнопка отображается, панель открывается; tsc/eslint/build PASS, 149 файлов / 1575 тестов PASS.

### Dev-камера: свободное перемещение по осям (2026-11-26)
- Добавлено перемещение цели камеры по X/Y/Z (`targetX/Y/Z`): панель «Сдвиг X/Y/Z», клавиши WASD (в плоскости камеры) и Q/E (вниз/вверх), Shift — шаг 60 см вместо 20. Стрелки — орбита.
- ЛКМ по фону/стене — орбита (по модулю — выбор), ПКМ — орбита, СКМ/Shift — пан, колесо — зум.
- Все параметры (включая target) сохраняются в localStorage и восстанавливаются.
- Проверено CDP: W/D/E меняют target, ЛКМ-орбита работает; tsc/eslint/build PASS, 149 файлов / 1575 тестов PASS.

### Dev-камера: отдельный свободный 3D-вид (2026-11-26)
- Dev-камера больше не пишет в пользовательскую: при входе берётся текущий вид как стартовая точка, все правки идут в отдельный `devView`; при выходе сцена возвращается к сохранённому пользовательскому виду.
- В dev-режиме скрыты «Ракурс» (больше не ограничивает поворот) и «Отразить»; доступны полный азимут 0–360°, наклон −85…85°, дистанция 0.2–5, FOV 25–100.
- Перемещение: WASD по X/Y, Q/E по Z (Shift — ускорение), слайдеры «Сдвиг X/Y/Z»; ЛКМ по фону/ПКМ — орбита, СКМ/Shift — пан, колесо — зум.
- Проверено CDP: store пользователя не меняется, после выхода вид восстанавливается; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS.

### «Угол»: стабильная отрисовка при вращении (2026-11-26)
- Причина пропаданий/просвечивания — painter sort по одной большой грани и отрисовка невидимых боковин. Добавлено back-face culling боковин/верхов/торцов, задние панели при отвёрнутом фасаде, тайлинг столешницы и стен (24–20 см).
- Стена, за которую ушла камера, скрывается, а не просвечивает; фартук и тайлы стен больше не перекрывают модули при облёте.
- Угловой модуль: видимые торцы/фасады и задние панели по положению камеры.
- Проверено скриншотами 40/120/220°, tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS.

### Тайлинг отменён, отсечение граней сохранено (2026-11-26)
- Разбиение столешницы и стен на тайлы давало видимые швы («квадраты»). Тайлинг убран: столешница — одна грань, стены/фартук — одна плоскость.
- Сохранены: back-face culling боковин/верхов/торцов, задние панели при отвёрнутом фасаде, скрытие стены, за которую ушла камера.
- Проверено: 40°/120°/220° без сетки, столешница на месте; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS.


### «Угол»: z-buffer и закрытая геометрия (2026-11-26) — финал
- Painter's algorithm по граням окончательно заменён программным z-buffer в canvas; SVG остался для выбора, размеров и выделения.
- Глубина хранится как `1/расстояние` (перспективно-корректная интерполяция) — исчезли диагональные перекрытия на больших наклонных гранях.
- У граней восстановлены мягкие градиенты и контурные обводки; угловой модуль, столешница и стены больше не «пропадают» при вращении.
- Корпуса закрыты: задняя панель у каждого модуля, дно при взгляде снизу, низ столешницы. Стена, за которую ушла камера, скрывается.
- Вернулось свечение подсветки под верхним рядом.
- Пользовательская камера санитизируется при чтении localStorage: старые dev-поля (наклон/дистанция/панорама/цель) больше не открывают «Угол» в случайном ракурсе.
- Dev-орбита возвращена полностью: 0–360°, наклон −85…85°; пользовательская камера остаётся 10–80°. Сзади корпуса закрыты задними панелями и дном, подсветка не просвечивает через них.
- Проверено CDP (40°, dev 120/220/300/359°, наклоны −60/20/80°, выбор, «Отразить», dev-вход/выход, старый localStorage), tsc/eslint/build PASS, **151 файл / 1584 теста PASS**.


### Управление мышью в «Угле» восстановлено (2026-11-26)
- Причина поломки: абсолютный canvas z-buffer перекрывал SVG, поэтому pointerdown/wheel не доходили до обработчиков; стрелки/слайдеры работали, мышь — нет.
- Исправление: canvas `pointer-events-none`; SVG `relative z-10` с прозрачной подложкой на весь viewBox; hit-полигоны и кнопки перемещения снова кликабельны.
- Пан перенесён в `viewBox` (авто-фит больше не компенсирует сдвиг); колесо управляет отдельным масштабом кадра (0.3–4), «Дистанция» остаётся перспективой.
- Проверено реальными событиями CDP: орбита 40°→61°, Shift+ЛКМ пан, колесо вверх/вниз, выбор модуля; dev-вход/выход не меняет пользовательскую камеру; tsc/eslint/build PASS, 151 файл / 1584 теста PASS.


### Свободная dev-камера, только «Сброс» (2026-11-26)
- Dev-камера больше не орбита вокруг цели: хранит позицию и yaw/pitch, стартует точно из пользовательского вида и двигается свободно.
- В dev-режиме кадр фиксируется по пользовательскому виду (авто-фит отключён), поэтому можно подойти к любой детали вплотную; камера не привязывается к центру кухни.
- Управление: мышь — обзор (ЛКМ по фону/с модуля после 4 px, ПКМ/СКМ в любом месте), WASD — движение, Q/E — вниз/вверх, стрелки — обзор, колесо — вперёд/назад, Shift — быстрее.
- Панель dev-камеры удалена. В dev-режиме в шапке только «Сброс»: выход и точное восстановление пользовательской камеры. Store пользователя не меняется.
- Простой клик по модулю по-прежнему выбирает его; перетаскивание с модуля не сбивает выбор.
- Попутно culling корпусов переведён в координаты модели — корректен при любой ориентации кухни.
- Проверки: CDP (вход/движение/приближение/клик/drag/сброс), tsc/eslint/build PASS, **151 файл / 1586 тестов PASS**.


### Свободная камера: рамка, коллизии, ЛКМ/ПКМ (2026-11-26)
- Кадр теперь подгоняется под пропорции видимой области (aspect контейнера) с сохранением центра — чёрных полей по бокам больше нет. В dev кадр фиксирован по пользовательскому виду, поэтому приближение не перецентровывает сцену.
- Добавлены коллизии: корпуса модулей (нижние — от пола вместе с цоколем), столешницы, стены/фартук и пол. Радиус камеры 2.5 см, шаг дробится по 1.5 см, при упоре — скольжение; сквозь текстуры пройти нельзя, но можно подойти вплотную и обойти стену за торцом/сверху.
- Мышь: **ЛКМ — угол** (yaw/pitch; с модуля — после 4 px, простой клик выбирает), **ПКМ/СКМ — перемещение** (screen-right и мировая Z), колесо — вперёд/назад. Клавиатура WASD/QE/стрелки сохранена.
- Панель dev-камеры отсутствует; в шапке только «Сброс» — возвращает пользовательский вид; store пользователя не меняется.
- Проверки: CDP-кадры и движения, упор в корпус, клик/драг, сброс; tsc/eslint/build PASS, **152 файла / 1591 тест PASS**.

### Качество рендера «Угол» (2026-11-26)
- Устранена пикселизация при приближении: динамический canvas (CSS × DPR × quality, HD 1.5×+), режимы HD/Баланс/Быстро. Быстрый draft во время движения, финальный проход после остановки.
- Добавлены нормальное освещение, спек/environment, процедурные материалы (дерево/камень/металл/микротекстура) и highlight-only ACES с лёгкой цветокоррекцией — без пересвета белых и провала тёмных декоров.
- Добавлены мягкие контактные тени под верхним рядом и столешницей; фартук теперь раскладывается плиткой из существующей конфигурации плитки.
- Производительность (CDP, DPR2): HD 4 Мп — финал 215–360 мс, draft 26–66 мс; Balanced 276 мс; Performance 65 мс. Взамен прежних ~1.8 с на кадр.
- Ограничения зафиксированы: текущий CPU-визуализатор не даёт истинного PBR/HDRI/GI/SSAO/SSR, полноценных shadow maps, пола и презентационного режима; Cycles/Blender не внедрялись.

### Phase 2: WebGL-рендерер (2026-11-26)
- Добавлен полноценный альтернативный рендерер Three.js/R3F: адаптер из существующей конфигурации, полная геометрия без отсечения по камере, PBR-материалы, Environment/PMREM, PCF-тени, ACES, OrbitControls, выбор модулей через raycasting, синхронизация с существующей панелью.
- Панели, ручки, техника, мойка/варочная, плитка и цоколь получили толщину/кромки; фартук строится из существующего tile-конфига; пол/стены — окружение.
- Кнопка WebGL/Canvas, динамический чанк, автоматический fallback на старый Canvas при недоступном WebGL/ошибке. Старый рендерер сохранён.
- Качество HD/Баланс/Быстро меняет dpr, shadow map, environment resolution и antialias; конфигурация и геометрия не меняются.
- Проверено CDP: WebGL-сцена, орбита, выбор из 3D и из списка, сброс ракурса, переключение движков, fallback без WebGL. tsc/eslint/build PASS, **153 файла / 1599 тестов PASS**.
- Ограничения: нет SSAO/GTAO/SSR/HDRI-ассета/Cycles; мойка/смеситель/полки/стекло упрощены; presentation/3 light scenarios нет; headless FPS не показателен.

### Phase 2.1: ракурсы, угол, материалы (2026-11-26)
- Режимы переименованы: **2D / Сверху / 3D**. Для 3D добавлены пять ракурсов: «Слева» (−34°), «Основной» (−16°), «Справа» (0°); камера смотрит с фронт-левого сектора, поэтому угол слева, как в 2D/Сверху; при входе в WebGL сцена не зеркалится, зеркало — только по явному «Отразить», плюс 2D-фасад и план сверху. Общие углы/подписи в `viewPresets.ts`; кнопки, заголовки, title и мобильные подписи синхронизированы.
- WebGL-камера получила пресеты и «Сброс ракурса» (Основной). При изменении габаритов кухни камера переносится/масштабируется, сохраняя направление; при смене материала/качества не сбрасывается.
- Угловой модуль: найдена причина z-fighting — две L-коробки давали по две перекрывающиеся горизонтальные грани. В адаптере они заменены одним L-верх/низ; фасады, столешница, цоколь и соседние модули проверены в пяти ракурсах.
- Материалы: переход на AgX + clearcoat фасадов сделал графит читаемым без пересвета белых; проверены white matte, dark walnut, PVC gloss, quartz, metal.
- Проверено CDP: 2D/Сверху/3D, Слева/Основной/Справа, выбор углового модуля, столешница, material matrix, сброс ракурса, адаптация к ширине модуля, fallback без WebGL. tsc/eslint/build PASS, **154 файла / 1602 теста PASS**.
- Ограничения: правый ракурс частично перекрыт пеналом; рисунок камня/глянца на общем плане малозаметен; 2D и Сверху остаются SVG-видами; прямая кухня — тест адаптера; presentation/3 световых сценария/Cycles/фотореализм не заявлены.

### 3D WebGL: сторона угла совпадает с 2D и «Сверху» (2026-11-27)
- **Дефект:** в запущенной сборке вид «3D» (WebGL) был зеркален относительно «2D» и «Сверху»: угловой модуль справа, пенал слева; Canvas-режим «Угол» при этом совпадал с 2D.
- **Причина:** канонический план использует левую систему (X вправо, Y вниз, Z вверх). `canonicalToWorld` — корректный поворот в правый мир three.js, но из-за смены handedness изображение получалось зеркальным; ось X сцены не компенсировалась.
- **Исправление:** добавлен `src/lib/configurator/threeView.ts` (`canonicalToWorld`, `threeMirrorX`, `threeCameraHome`). При `mirror=false` группа WebGL зеркалится по X относительно центра габарита (`scale.x=-1`) и камера зеркалится тем же преобразованием; при «Отразить» используется исходная ориентация. Камера при смене флага переставляется в зеркальный пресет, поэтому картинка — точное горизонтальное отражение. Свет key/fill переставлен на зеркальную сторону.
- **Проверка CDP (проект `g3pc99rk`):** «Основной» — угол/боковая нога слева, пенал справа; «Слева» — камера у угла; «Справа» — фронт, угол слева; «Отразить» — угол справа; выбор модуля кликом в WebGL работает; ошибок в консоли нет.
- **Проверки:** `npx tsc --noEmit` PASS, `npx eslint` PASS, `npm run build` PASS, `npm test` **155 файлов / 1605 тестов PASS**.
- **Попутно:** таймаут `mass.test.ts` (200 файловых записей) поднят с 30 до 90 с — при полном параллельном прогоне тест упирался в лимит (отдельно ~15 с); проверяемое поведение и замер времени не изменены.

### Стороны кухни: A/B вместо «Основная/Ответвление» (2026-11-27)
- В настройке «Сторона кухни» карточки переименованы: **«Сторона A»** (вдоль стены A) и **«Сторона B»** (вдоль стены B). Это те же `row: main/side`, внутренние id и расчёт не менялись.
- Поля углового модуля: «Габарит вдоль стены A» и «Габарит вдоль стены B»; подсказка обновлена.
- Для выбранного угла переключатель стороны скрыт: угол стоит на стыке A и B, его `row` не влияет на геометрию; у угла остаются только два габарита. Для обычных модулей переключатель доступен, если в зоне есть угол.
- Тексты validation: «Габарит угла вдоль стены A/B», «Сторона B есть только у Г-образной кухни…».
- Проверено CDP: «Пенал60» переключается с A на B и переезжает на перпендикулярную стену в плане; «Добавить модуль» → «База» встаёт в конец стороны A, после выбора ему доступны A/B; у угла переключателя нет. tsc/eslint PASS.

### Фасад стены B: направление от угла (2026-11-27)
- Правило: стена B смотрит навстречу стене A. При левом угле (`mirror=false`) её фасад зеркалится — угол справа, модули идут справа налево (это и есть «по левую руку»). При «Отразить» направление меняется вместе со всей кухней.
- Добавлен `facadeMirrorFor(wall, mirror)` в `wallFacade.ts`; `ConfiguratorStudio` передаёт его в `KitchenScene` (раньше передавался общий `mirrorView`, поэтому стена B рисовалась как A) и ставит кнопку «Стена A/B» со стороны угла. Title/aria кнопки переведены на A/B.
- Проверено CDP (g3pc99rk, левый угол): стена A — угол слева, 34…60; стена B — 50 слева, угол 74 справа; «Отразить» → A: угол справа, B: угол слева; размеры и кнопка стены перемещаются на сторону угла. tsc/eslint/build PASS, **155 файлов / 1607 тестов PASS**.

### Стороны A/B: добавление, drag и чипы (2026-11-27)
- **Добавление на активную стену:** `KitchenPanel` получает `wall` из 2D-фасада. На стене B новый модуль сразу получает `row: side` (если в зоне есть угол), на A — остаётся `main`. Подтверждать сторону не нужно; в карточке сразу выбрана B.
- **Чипы как на плане слева направо:** при левом угле `[B от угла влево][Угол][A]`; при правом — `[A от угла влево][Угол][B]`. Внутри B порядок обратный порядку конфигурации, поэтому drag пересчитывает before/after (`chipPlaceForTarget`).
- **Бросок на чип «Угол»:** `reorderKitchenModule` получил `mirror` и ветку `cornerDropRow`; бросок слева/справа от угла ставит модуль на B/A **вплотную к углу**. Проверено реальными pointer-событиями: «Мойка60» перетащена на левую половину угла → B, вплотную к углу; на фасаде B — `50 · 60 · 74`.
- **Вид «Сверху»:** стены толщиной 7 см, подписи модулей (тип + габарит) с inline `style.fill` (иначе глобальный CSS перекрывал цвет), нижний ряд подписан со стороны комнаты, размеры наследуют цвет темы, aria — A/B.
- **Чистка:** удалены ракурсы «Слева/Основной/Справа»: `viewPresets.ts`, тест, состояние, кнопки и ветки заголовка. `KitchenWebGL`/`threeView` используют один `THREE_VIEW_AZIMUTH_DEG`; `VIEW_MODE_LABELS` перенесены в `viewModes.ts`; «Сброс ракурса» сохранён.
- **Проверки:** CDP (add на B, drag на угол, чипы normal/mirror, план, 3D), tsc/eslint/build PASS, **154 файла / 1610 тестов PASS**.

### Подсказка над схемой: видна во всех режимах и темах (2026-11-27)
- Симптом: подсказка «Нажмите на модуль…» то пропадала, то была почти не видна. Она рисовалась как обычный текст `text-ink/40` прямо поверх сцены.
- Причина: в светлой теме `text-ink` тёмный, а WebGL-сцена всегда на чёрном фоне — текст сливался; в тёмной теме 40 % прозрачности давали слишком бледный текст.
- Исправление: подсказка стала контрастной плашкой `bg-black/55` + `text-white/85` + `border-white/20` + backdrop-blur, с `max-w-full` для мобильных. Одинаково читается в 2D, «Сверху» и 3D, в тёмной и светлой темах.
- Проверено CDP: 2D/Сверху/3D в обеих темах; HelpHint-поповеры по «?» открываются; размеры Canvas 3D на месте. tsc/eslint/build PASS, 154/1610 тестов PASS.
- Попутно таймаут `composition-bench.test.ts` поднят 5→30 с: под полным параллельным прогоном бенчмарк (только логирует замеры) выходил за 5 с; отдельно ~3 с.

### «?»-подсказки и опоры в 3D (2026-11-27)
- **Поповер подсказки:** имел фиксированный светлый фон `#f7f2ea`, а текст — `text-ink/60`; в тёмной теме ink светлый → светлый текст на светлом фоне. Переведён на токены `bg-cream` + `text-ink/70` + `border-ink/15`; читается в обеих темах. Верхняя подсказка остаётся контрастной плашкой.
- **Цоколь/ножки:** `plinthCm` был 0 при выключенном цоколе и использовался как z0 корпуса — модули падали на пол. Введён `baseGapCm = plinthHeight` (зона опор), `plinthCm` — только планка. Корпуса (включая пеналы) стоят на `baseGapCm`, как в 2D.
- **3D-опоры:** строятся из `computeSupports` (единый источник с 2D): пары спереди/сзади, одиночная по центру глубины; каждая ножка — 3.2 см параллелепипед (6 граней), z=0…baseGap. Работает в Canvas и WebGL; количество = `SupportPlan.legs`. Для пеналов и техники — усиленная система, для навесных/собственных опор — исключены.
- **Проверки:** CDP цоколь off → ножки видны в WebGL и Canvas, корпуса не на полу; «?»-поповер тёмной темы читаем; tsc/eslint/build PASS, **154/1613 тестов PASS**.

### Ножки видны и при включённом цоколе (2026-11-27)
- Раньше 3D-опоры строились только при `plinth=false`; с включённым цоколем их не было видно даже сбоку.
- Теперь `computeSupports`-ножки рисуются **всегда**: цоколь — только передняя декоративная планка, поэтому сбоку/сзади ножки видны. Передний ряд по-прежнему закрыт планкой.
- Проверено CDP: WebGL и Canvas 3D, цоколь включён — ножки видны сбоку; цоколь выключен — видны по всей высоте. tsc/eslint/build PASS, **154/1613 тестов PASS**.

### Бытовая техника в 3D: объёмные модели (2026-11-27)
- Добавлены роли `appliance` (нержавейка) и `hobRing` (конфорки) с отдельными материалами в Canvas и WebGL.
- **Мойка:** стальной борт, слив, объёмный смеситель (база, стойка, излив, рычаг) для основной и боковой ноги.
- **Варочная:** 4 конфорки (кольцо + центр), сенсорная полоса и LED-индикаторы.
- **Духовка (hobOven и пенал):** стеклянная дверца, стальная рамка, ручка, дисплей, вентиляционная полоса.
- **СВЧ:** стекло, рамка, панель управления, ручка. **Холодильник:** стальные панели, шов, две ручки, дисплей.
- **Встроенная вытяжка:** стальная рамка, фильтр-решётка, LED-подсветка.
- Проверено CDP (WebGL и Canvas 3D): мойка/смеситель, конфорки, духовка в пенале, вытяжка; tsc/eslint/build PASS, **154/1615 тестов PASS**.
- Ограничение: модели процедурные; чаша мойки — верхний вырез, без реального отверстия в столешнице.

### Техника 3D: реальная чаша мойки и объёмные накладки (2026-11-27)
- **Мойка:** столешница теперь действительно прорезана сверху и снизу; чаша 18 см (дно + 4 внутренние стенки), стальной борт, слив и смеситель. Верхняя панель корпуса под мойкой не рисуется, поэтому видна глубина, а не «дно» тумбы. Материал чаши — отдельный тёмный `sinkInner`, чтобы глубина читалась.
- **Варочная:** вместо плоской наклейки — тонкая объёмная чёрная панель (6 мм) с 4 конфорками, сенсорной полосой и LED.
- **Духовка/СВЧ/холодильник/вытяжка:** накладки получили глубину 1,4 см (`panelBox`), ручки — объёмные бруски 1,55 см; окна/рамки/дисплеи вынесены на 1,55 см. Ничего не «утопает» в фасаде и не z-fight'ит.
- Проверено CDP WebGL и Canvas 3D (мойка с глубиной, конфорки, духовка в пенале, вытяжка); tsc/eslint/build PASS, **154/1615 тестов PASS**.

### Встроенный холодильник: полностью за фасадом пенала (2026-11-27)
- Убраны накладная стальная панель, две ручки, дисплей и линия холодильника — и в 2D-фасаде, и в 3D.
- В закрытом виде это обычный фасад пенала; техника не выступает и не читается как отдельный прибор. В «Показать наполнение» (разрез) полость холодильника остаётся видна.
- Добавлен тест: у модуля с `fridge: true` нет ролей `appliance/tech/led/hob`, фасад `facade` присутствует.

### Вытяжка занимает низ шкафа (2026-11-27)
- В 3D добавлен корпус вытяжки на всю ширину/глубину нижней части верхнего шкафа (5,5 см): дно шкафа для `builtInHood` не рисуется, вместо него — корпус, фильтр-решётка и LED.
- Фронт вытяжки вынесен на 1,4 см (не утопает), фильтр/решётка и свет — на нижней плоскости; из-под шкафа видна именно вытяжка.
- 2D: полоса вытяжки по-прежнему занимает всю ширину нижней части, без «дна шкафа».
- Проверки: тест низа вытяжки (`appliance`/`tech`/`led`), tsc/eslint/build PASS, 154/1615 PASS.

### Аудит ящиков: фасады и ручки (2026-11-27)
- Найден дефект 3D: модули `drawers`/`hobOven`/нижние ящики пенала рисовались одним высоким фронтом, потому что 3D использовал `facadeField` (двери), а не `facadeStack`.
- Исправлено: 3D-панели ящиков строятся через `facadeStack` — равные фронты с зазором 0,2 см; каждая панель получает горизонтальную ручку по центру сверху. Глухой фронт (`hobOvenFill=blank`, blank пенала) ручки не получает.
- Устранён двойной вычет цоколя для фасада пенала; нижние ящики/ящик под духовкой позиционируются от дна корпуса.
- Фронты вынесены на 0,12 см, ручки — на 0,3 см: нет coplanar z-fighting между базовым фасадом и панелью.
- Проверено на демо `g3pc99rk`: «Ящики60» (3 ящика) — три равных фронта и три ручки в 2D и 3D; тесты +6; **154/1621 PASS**, tsc/eslint/build PASS.

### Ручки ящиков: исправлен ящик под духовкой в пенале (2026-11-27)
- Причина: в 3D ветка `isTall` срабатывала раньше `kind === "drawer"`, поэтому ящик под духовкой получал **вертикальную ручку пенала** (по центру столешницы), а не ящичную. Исправлен порядок: сначала drawer, затем tall.
- 3D-типы ручек приведены к 2D: `bar` у ящика — 36% от верха, `profile` — врезная канавка у верхней кромки; у пенала профиль теперь вертикальный (как в 2D).
- Учитывается push-to-open: `module.pushToOpen` и отдельный `ovenDrawerPushToOpen` убирают ручку; `none` не рисует ничего.
- Проверено CDP: пенал с духовкой внизу — ящик под духовкой с горизонтальной ящичной ручкой; демо «Ящики60» — 3 фронта/3 ручки; тесты +2; **154/1623 PASS**, tsc/eslint/build PASS.

### Ручки: типы, кромки и push-to-open (2026-11-27)
- 3D теперь различает `bar` / `profile` / `knob` / `none`: bar — скоба, profile — врезная канавка, knob — круглая накладка; none/push-to-open — без ручки.
- Створки: 10,1 см от верхней/нижней кромки, 4 см от бока (как 2D). Ящики: bar 36% от верха, profile — канавка у верхней кромки, knob — по центру. Пенал: вертикальная ручка/канавка у левого бока, центр по столешнице. Бутылочница: по центру сверху.
- Ключевой фикс: в 3D ветка `isTall` больше не перехватывает ящик под духовкой — порядок `drawer → tall`.
- Проверки: CDP (пенал с низкой духовкой, демо 3 ящика), тесты (+2), 154/1623 PASS, tsc/eslint/build PASS.

### Плита + духовка без духовки: 3D догнал 2D (2026-11-27)
- Причина: 3D всегда передавал в `kitchenFacadeField` тип `hobOven`, а он вычитает зону духовки даже при `hobOvenOven=false`. Поэтому ящики рисовались только в нижней полосе, а полки — отдельным низким фасадом.
- Исправление: при `hobOvenOven=false` 3D использует тип `hob`, как 2D: поле фасада — всё пространство от столешницы (с зазорами), без зоны духовки. Ящики делят это поле целиком; полки — одна дверь на всё поле.
- Проверено CDP на проекте с hobOven без духовки: 3 ящика на всю высоту, полки — один дверной фронт; 2D/3D совпадают. tsc/eslint/build PASS, **154/1623 PASS**.

### Аудит соответствия 2D / «Сверху» / 3D (2026-11-27)
- Пройдены ряды, угол, стороны A/B, зеркало, фасады, ящики, мойка, пенал, hobOven, техника, цоколь/опоры, ручки.
- Исправлено в ходе аудита:
  - hobOven без духовки: 3D использует полное поле `hob`, как 2D;
  - панель бутылочницы в мойке больше не получает ручку в 3D;
  - 3D-ручки створок учитывают сторону створки/модуля (нижние/верхние/двухстворчатые/пенал) и тип (bar/profile/knob);
  - ящик под духовкой в пенале получает ящичную, а не вертикальную ручку пенала;
  - push-to-open/none и отдельный `ovenDrawerPushToOpen` корректно убирают ручки.
- Проверки: CDP-сверка ключевых сценариев, тесты +; **154/1623 PASS**, tsc/eslint/build PASS.

### Верхний ряд, широкие створки, мойка-бутылочница (2026-11-27)
- **Широкий верхний шкаф:** 3D ставил обе ручки по `upperDoorAnchor(rowIndex)` в одну сторону. Теперь при двух створках — `lowerDoorAnchor(panelIndex, count)`: левая ручка справа, правая слева, как 2D.
- **Сторона B:** 3D верхнего ряда начинался от `corner.cornerSide` нижнего угла (130 см), а верхний `wallCorner` имеет 110 см → разрыв 20 см. Введён `upperCornerSide`; расстановка/подсветка/тень верхней стороны B теперь от 110 см.
- **План:** `buildKitchenPlan` раскладывал верхний ряд последовательно и рисовал шкаф над пеналом. `kitchenPlanGeometry` теперь передаёт config, план использует `upperRowLayout` — те же свободные пролёты, что 2D/3D; шкаф встаёт до/после пенала.
- **Бутылочница мойки:** добавлена ручка в 2D (`bottleAnchor`) и 3D (`handleAlign: center`, kind door); раньше 3D-панель была blank.
- Проверки: тесты на все 4 сценария; **154/1627 PASS**, tsc/eslint/build PASS.

### Зазор ящик — пенал: числа совпадают (2026-11-27)
- Проверил стык «модуль ящиков — пенал»: 2D-расчёт и 3D-грани дают одинаковые координаты — правый край фронта ящика 59,9 см, левый край фасада пенала 60,1 см, зазор **0,2 см (2 мм)**.
- Визуально в 3D он кажется больше из-за перспективы, тени в стыке и толщины линий; ошибки чисел/размеров нет.
- Добавлен тест на совпадение 2D-формулы и 3D-граней; **154/1628 PASS**.

### Полный аудит: верхняя сторона B с пеналом (2026-11-27)
- Дополнительно найдено: при пенале на **стороне B** верхний шкаф в 3D и плане раскладывался последовательно и попадал над/за пеналом. 2D-фасад уже учитывал свободные пролёты.
- Добавлен `upperSideRowLayout` (по аналогии с `upperRowLayout`): блокируются пеналы/техника нижней стороны B, старт от `wallCorner.cornerSide`. 3D `upperSide` и `buildKitchenPlan` используют его; подсветка/тень тоже.
- Проверено тестами: верхний шкаф B после пенала (190–250), minY 190 в 3D, y0 190 в плане; зазор ящик–пенал 0,2 см в 2D и 3D.
- **154/1631 PASS**, tsc/eslint/build PASS.

### Зазоры фасадов: видимость в 3D (2026-11-27)
- Значения не менялись: зазор 0,2 см. Чтобы шов читался в лоб, базовая плоскость фасада переведена в тёмный `reveal`, а вокруг каждой панели добавлена фаска 0,35 см.
- Геометрия/размеры/зазоры прежние; это только визуальное выделение. Работает в WebGL и Canvas 3D; 2D не менялся.
- Проверки: тест на наличие reveal-граней; **154/1631 PASS**, tsc/eslint/build PASS.

### Материалы и пол: первый пакет (2026-11-27)
- Добавлен пол как оформление: ламинат 4 декора × 3 укладки (вдоль/поперёк/диагональ), без влияния на цену.
- Реальная CC0 PBR-текстура WoodFloor040 (ambientCG): albedo/normal/roughness, тонируется цветом декора и поворачивается по укладке; лицензия в `public/textures/floor/LICENSE.txt`.
- `floor` — additive-optional в конфиге/схеме/нормализации; старые проекты получают дефолт; UI-блок «Пол».
- Остальные материалы сохраняют текущие цвета и процедурные текстуры; формат передачи точных фабричных материалов — `docs/MATERIALS/ASSET_REQUEST.md` + CSV-шаблоны.
- Проверки: CDP пола, **155/1636 PASS**, tsc/eslint/build PASS.

### Текстуры из открытых источников (2026-11-27)
- Скачаны CC0-текстуры ambientCG: Wood066 (дерево), Marble012/020/016 (светлый/тёплый/тёмный камень), ранее WoodFloor040 (пол).
- Пайплайн: 1K JPG albedo/normal/roughness → `public/textures/materials/`; лицензия `LICENSE.txt`; цвет финиша тонирует текстуру, UV повторяется.
- Подключены: корпус/фасады `oak/walnut/ash`; столешницы `light/ash/calacatta/marble` → светлый, `snow` → тёплый, `graphite/basalt/dark` → тёмный.
- Остальные декоры (молочный/графит/олив/терракота и т.п.) остаются sRGB + процедурные; для точных фабричных нужны swatches/hex.
- Проверки: **155/1637 PASS**, tsc/eslint/build PASS; источники — `docs/MATERIALS/SOURCES.md`.

### Пенал с духовкой и СВЧ: ручка верхнего шкафа (2026-11-27)
- Найдена причина: 3D рисовал только базовую tall-створку; отдельная верхняя створка над техникой (как в 2D) отсутствовала, поэтому не было ручки у нижней кромки.
- Добавлена overlay-панель верхнего шкафа с `handleEdge=bottom`, стороной `pannalHandleAlign`, толщиной/фаской; 2D-совпадение.
- Заодно одна tall-створка использует `pannalHandleAlign` (крайний левый — справа), как 2D.
- Тест: духовка внизу + СВЧ → ≥3 панели/3 ручки; **155/1638 PASS**, tsc/eslint/build PASS.

### Подсветка углового верхнего модуля (2026-11-27)
- Найдено: расчёт `computeLighting` брал только основную ширину верхнего угла и не включал верхний ряд стороны B; 3D вообще пропускал `wallCorner` в LED-цикле.
- Расчёт: угловой модуль даёт две кромки (A−ts, B−tm); добавлен `upperSideRowLayout` для стороны B; engine-price использует тот же расчёт.
- 3D: под `wallCorner` две LED-грани (основная/сторона B) + LED под шкафами стороны B; 2D уже рисовал обе половины на фасадах A/B.
- Проверки: тест длины (55+75+60+50 − торцы), 3D LED-грани, CDP 2D/3D; **155/1640 PASS**, tsc/eslint/build PASS.

### Реалистичная подсветка (2026-11-27)
- Найдено: LED рисовался полосой 0.35–0.5 см; свет не попадал на фартук, поэтому температура/мощность/рассеиватель визуально «ничего не меняли».
- Добавлено `lighting-visual` (цвет, яркость, смещение, мягкость, `washOpacity`, `lightIntensity`), световое пятно на фартуке: аддитивная геометрия в WebGL, overlay-грани в Canvas 3D, opacity градиента в 2D.
- Прозрачный рассеиватель даёт полосы-хотспоты, матовый — ровное пятно; мощность/температура/профиль масштабируют яркость и цвет.
- Проверки: CDP-клики в панели «Столешница и освещение» (2700/6000 K, 4.8/19.2 Вт/м, прозрачный/матовый) меняют сцену; **156/1648 PASS**, tsc/eslint/build PASS.
- Попутно: `SelectionOutline.polygonPath` теперь валидный SVG (`M ... Z`) — консоль без ошибок.

### Фасадные ряды и цоколь (2026-11-27)
- Найдено: в 2D нижний и верхний угол сжимались на разную глубину (55.8 и 35 см), из-за чего верхний ряд был сдвинут на ~21 см и шкаф перед пеналом «перепрыгивал» его.
- Исправлено: фасад обеих стен использует общий видимый угол (минимум по нижнему/верхнему ряду); ряды и блокеры пенала — в одной системе координат.
- Цоколь: притоплен, задняя плоскость на линии передних ножек, передняя — на `depth − inset + 1.6 + 0.2`; константы `LEG_FRONT_INSET_CM`/`PLINTH_THICKNESS_CM` общие с WebGL-экструзией.
- Проверки: 2D A/B, геометрия цоколя, **156/1653 PASS**, tsc/eslint/build PASS, консоль без ошибок.
- Цоколь в углу: планки доведены до передних плоскостей друг друга — внутренний угол без щели; тест на стык и визуальная проверка Canvas 3D.

### Профили подсветки (2026-11-27)
- Накладной/врезной перенесены с фронта на середину глубины дна, угловой — в угол стены; высота выступа задаёт профиль.
- Добавлено пятно на столешнице и разное распределение по фартуку; мощность линейно управляет интенсивностью.
- Рассеиватель больше не меняет картинку: clear и frosted визуально идентичны (проверено сравнением пикселей).
- Повторно проверен 2D: на стенах A и B верхний шкаф остаётся перед пеналом.
- **156/1655 PASS**, tsc/eslint/build PASS.

### Плавность и плитка (2026-11-28)
- Смена цвета: новые материалы стартуют с предыдущего цвета и плавно (260 мс) переходят к новому; текстуры кэшируются, Environment мемоизирован, настройки Canvas стабильны.
- Плитка: убрана экструзия плиточных граней, плоскость вынесена на 0.13 см — z-fighting и мерцание при вращении/зуме исчезли; анизотропия 16.
- Проверки: screencast перехода цвета, повороты/зум, 0 ошибок консоли; **156/1656 PASS**, tsc/eslint/build PASS.
- Дополнительно по плитке: отключены тени на фартуке (shadow acne), уменьшен bump (0.04) и поднята шероховатость (0.45), увеличены зазоры плитка/шов/засветка/столешница, добавлена дедупликация плиточных граней.

### Верхний шкаф у пенала (2026-11-28)
- Добавление верхнего модуля теперь заполняет свободный пролёт до пенала (в пределах каталога): новый шкаф встаёт вплотную, без щели.
- Если до пенала меньше минимальной ширины — добавление недоступно с пояснением, вместо перескока за пенал.
- Расчёт свободного места `upperRoomCm` работает для основной и боковой стены.
- Проверки: CDP add (80 см, вплотную; disabled при 20 см), 156/1662 PASS, tsc/eslint/build PASS.
- Догрузка проекта нормализует верхний ряд: маленький остаток у пенала растягивает последний шкаф, частичный пролёт подрезает его вплотную; валидация допускает суженный шкаф у пенала.
- Переполненный верхний ряд: если минимальные ширины помещаются, предыдущие модули поджимаются, последний остаётся перед пеналом; 2D дополнительно клампит фасад. Проверено на 5 модулях — без прыжка и чёрного разрыва.

### Декоры ЛамПлит (2026-11-28)
- С сайта lamplit.group взяты 10 декоров ЛДСП (Ультрадекор/Kronospan): 6 древесных с реальными фото-текстурами и 4 однотонных.
- Добавлены в корпус и фасады ЛДСП; в панели — реальные превью, в 3D — PBR-карта без тонирования; в 2D — средний цвет.
- Документация и права: `docs/MATERIALS/LAMPLIT.md`; цены пока базовые, нужен прайс ЛамПлит.
- Проверки: WebGL, панель, 156/1666 PASS, tsc/eslint/build.

### Снятие цветов, столешницы и ламинат (2026-11-28)
- Скрыты LDSP generic-цвета (молочный, песочный, орех, графит), Венге Цаво и Орех Экко; в UI остаются ЛамПлит-декоры и «Светлый дуб». В МДФ сохранены «Тёплый белый/Песок/Олива/Терракота», скрыт «Графит»
- Убраны чужие normal/roughness, фототекстуры выровнены по освещению, подобраны UV-repeat (200/400 см; пол — WoodFloor040 repeat 6 + микрофаска плашек).
- Столешницы: материал «Столешницы Ультрадекор» с 4 декорами и выбором; ламинат: 6 декоров Eurohome с выбором.
- Проверки: WebGL/панели, 157/1668 PASS, tsc/eslint/build.
- МДФ: в существующий материал «МДФ» добавлена палитра ЛМДФ Ultra M (13 декоров), Дуб Крафт K001-K004 с фототекстурами; 162PE оставлен.
- Пол: вместо повторов одной плашки собран тайл 4×6 плашек (480×120 см, каждая 120×20 см) — 24 разные плашки на декор; фото 2613/K051/2621 повёрнуты на 90°, чтобы волокно шло вдоль. Рисунок и цвет меняются вместе с декором, фото остаётся swatch-превью.
- Пол: фаска смягчена — шов 2 px тёмный + 1 px светлый, `normalScale 1.5` (было 4 px и 3.2); общие normal/roughness `lamplit-plank-*`. Базовые декоры — WoodFloor040 + `woodfloor040-color-bevel.jpg`.
- Пол: «Дуб светлый» и «Дуб натуральный» удалены из выбора; миграция старых проектов oak-light → 2613, oak-natural → 7876, дефолт — 7876.
- Столешницы ЛамПлит: вместо 1024² из thumbnail взяты `large_default` 1400×1400, кроп 1.2%, контраст 1.05 и unsharp r=1.2/70%; repeat 0.4 (2,5 м) вместо 0.25 (4 м) — плотность выше ~2,2 раза; в WebGL проверены мрамор, цемент, сонома, оникс.
- ЛДСП и МДФ ЛамПлит: текстуры пересобраны из `large_default` 1400×1400 (было 1024²), кроп 1.2%, контраст 1.03, unsharp r=1.0/55%, q88; repeat 0.5 (2 м) — 7 px/см. Проверено WebGL: корпус K003PW и фасады МДФ K003, 0 ошибок консоли.
- ЛДСП/МДФ/столешницы: найдены официальные фото UltraDecor 1893×2560; 3025PR, K001PW, K003PW и ЛМДФ K001–K004 пересобраны в 2048² (10,2 px/см). Столешницы: 2600 — 2560×1280 с нейтрализацией синего каста и repeat 0.4/0.8; C509 — 2560²→2048²; 3025 — повёрнут на 90°, волокно вдоль; 2710 оставлен 1400 (официальный слабее). Проверено WebGL, 0 ошибок консоли.
- Материалы фасадов: «МДФ» заглушён (`hidden: true`, запись сохранена для будущего переиспользования), в выборе остались ЛДСП и МДФ ПВХ; старые mdf-проекты нормализуются в mdf_pvc. Из МДФ ПВХ удалены Тёплый белый, Песок, Олива, Терракота; старые конфиги мигрируют на 0101SM/5981BS/0171PE/0522PE. Дефолт новой кухни — МДФ ПВХ + Белый 0101SM. Проверено UI (2 карточки, 13 видимых декоров), 157/1672 PASS.
- Фартук: добавлены 5 фотоколлекций ДКВ (dkv33.ru) с фактическими размерами — Катана белый 25×60, Пинто беж 25×60, Ametis TL00 60×120, Формворк Вайт 20×60, Респект коричневый 60×20. Формат коллекции фиксируется её размером; текстура покрывает 2×2 плитки (repeat от размера), свои швы. Работает в 2D и 3D; по умолчанию — Катана 25×60. Проверено WebGL/2D, 0 ошибок консоли; 157/1674 PASS.
- Плитка: оставлены только фотоколлекции (свой цвет убран), добавлены Катана серый 25×60, Ваби-Саби зелёный 30×90, Оникс Шарм Эво 25×75 — всего 8. Исправлен выбор укладки (pattern больше не перезатирается коллекцией), фартук опущен к верхней плоскости столешницы (убран зазор на толщину столешницы), добавлена микрофаска 1 мм и normal maps, швы затемнены. Проверено 2D/3D, 0 ошибок; 157/1674 PASS.
- Плитка: 3D-диагональ теперь реально поворачивает решётку и обрезается по фартуку (раньше 3D игнорировал поворот), «вразбежку» оставлена только для форматов с 2+ рядами. Добавлены Монти Беж/Блю 10×20 с ёлочкой и мозаика Монца Крим / Астро Оушн 30×30 — 12 коллекций. Проверено WebGL (диагональ, ёлочка, обе мозаики), 157/1674 PASS.
- Плитка: убрана зацикленность 1–2 плиток — в 3D каждая плитка берёт свою ячейку атласа (4×4/6×6/3×3), normal-атлас; UV раскладываются по плиткам для прямой, диагонали, ёлочки и вразбежки. 12 коллекций, 2D/3D проверены; 157/1674 PASS.

### Качество 3D-картинки (2026-11-30)
- Окружение: вместо трёх Lightformer'ов на чёрном фоне — студийный HDRI Poly Haven (CC0) с PMREM 512² и intensity 0.78; металл, кварц и стекло получили реальные отражения. Файл и лицензия — `public/textures/env/`.
- Свет: ambient/hemisphere приглушены, key/fill/rim сбалансированы, AgX exposure 1.0. Мягкие PCF-тени (radius 3, 2048) + контактные тени под кухней; убран эффект «парящей» мебели.
- LED: точечные светильники переведены в физические единицы для см-мира (60→0.12, distance 120), emissive 2.4×power; bloom показывает ленту, но не выжигает стену.
- PBR: все материалы — `MeshPhysicalMaterial`; clearcoat МДФ/кварца, anisotropy металла, корректное стекло и чёрная варочная панель; фототекстуры больше не тонируются hex-цветом; normalScale плитки из каталога.
- Микрорельеф: для ЛамПлит/ЛМДФ/столешниц без normal-map строится Собель-normal 512² (кэш, асинхронно), normalScale 0.28–0.35.
- Сцена: 3D-стена +160 см, пол +2200 см, фон-градиент с дизерингом, near/far от радиуса. Выделение — сплошной silhouette `Outlines` вместо пунктирного `Edges`.
- Постобработка: EffectComposer (RenderPass → GTAO на HD → UnrealBloom → OutputPass AgX → SMAA); tone mapping один раз, linear HDR.
- Проверки: CDP HD/Баланс/Быстро, выбор пенала кликом, 0 ошибок консоли; 157 файлов / 1680 тестов PASS, tsc/eslint/build PASS; 60.1 FPS при 1440×1000 @ dpr 1.75.

### Исправление глянца и зазоров (2026-11-30)
- Найдена причина «зеркальной» столешницы: roughness-map мрамора почти чёрная (0.048–0.114) и умножалось на базовую roughness 0.18. Убраны roughness-map у мрамора, для остальных карт roughness стала абсолютной. Тёмные прямоугольники HDRI на столешнице исчезли.
- Материалы переведены в сатин: МДФ ПВХ roughness 0.42 / clearcoat 0.14 / specular 0.6; кварц roughness 0.3 / clearcoat 0.25; плитка clearcoat 0.06 и roughness ≥0.34; пол clearcoat 0.03; металл env 1.05.
- Свет: env 0.45, key 1.35, fill 0.65, rim 0.24, exposure 1.04 — блики на панелях больше не «слепят», белый остаётся белым.
- Плитка: возвращён `receiveShadow=false` (регрессия P40) — ушли тёмные/светлые плитки; GTAO radius 5 / thickness 1.2 / blend 0.55; counter без castShadow — ушли тёмные ореолы на столешнице.
- Bloom: strength 0.07, threshold 2.6; LED emissive 4×power — светится только лента.
- Зазоры: reveal 0.6 см, offset 0.18/0.24, цвет #2a2521 — на dpr 1.75+ сплошные линии.
- Добавлен мягкий grade после OutputPass/SMAA: saturation 1.06, contrast 1.04, vignette 0.12; стена #ded9d2.
- Проверки: CDP белый и wood, dpr 2 close-up, 0 ошибок консоли; 157/1681 PASS, tsc/eslint/build PASS, 60 FPS.

### Зазоры фасадов (2026-11-30)
- Найдена причина «пунктира»: reveal-полосы были за передней плоскостью двери (дверь +0.24, полоса +0.18) и выглядывали только на 1 px кромки.
- За фасадами добавлена тёмная подложка (+0.04): в реальной щели видна тёмная плоскость, а не светлый корпус.
- Полосы шва вынесены вперёд (+0.30 база, +0.32 overlay), ширина 0.35 см; переведены на `MeshBasicMaterial` без теней/бликов/AO.
- high dpr min 1.25 — тонкие линии не распадаются на обычном мониторе; на retina 1.75 шов сплошной.
- Проверки: dpr 1.25 и 2, двери/ящики/пенал, 2D; 157/1681 PASS, tsc/eslint/build PASS, 60 FPS. Прод на :3000 перезапущен.

### Угол и мягкие зазоры (2026-11-30)
- Угловой модуль (`corner`/`wallCorner`) рисуется отдельной веткой и не использовал общий reveal: полные facade-квады были светлыми, панели — без шва. Полные квады заменены на тёмную подложку (+0.04), панели вынесены на +0.06; добавлены reveal-полосы 0.3 см на обе панели — зазор у самого угла теперь есть.
- Цвет шва смягчён: #2a2521 → #4a443d (тёплый тёмно-серый), ширина 0.35 → 0.3 см. Чёрная рамка ушла, шов читается как тень.
- Проверки: угловая кухня (низ/верх), dpr 1.25/2, 2D; 157/1681 PASS, tsc/eslint/build PASS, 60 FPS. Прод :3000 перезапущен.

### Реальная толщина фасадов (2026-11-30)
- 3D-двери/ящики теперь имеют фактическую толщину из `facadeThickness` (16/18/19/22 мм), для стекла — 6 мм. Это накладной prism: фронт на толщине, задняя плоскость у корпуса.
- Боковины вынесены в отдельный `edge`-материал (цвет финиша, темнее 8%; стекло — алюминий); по периметру фронта — 1 мм кромка, тёмный шов сдвинут внутрь.
- Столешница: глубина = корпус + фасад + ХДФ 0.3 + 20 мм ≈ 60 см. Пенал/духовка — глубина полная, корпус короче на фасад (фронт 60, корпус 58.1).
- Selection-боксы удлинены на толщину фасада — Outlines/клик покрывают дверь.
- Проверки: белый/wood, база/верх/пенал/угол, dpr 1.25/2; 157 файлов / 1683 теста PASS, tsc/eslint/build PASS, 60.2 FPS. Прод :3000 перезапущен.

### Соответствие ЛДСП и МДФ (2026-11-30)
- Фасады ЛДСП: добавлен «Светлый дуб» (oak), видимый набор совпадает с корпусом.
- МДФ/МДФ ПВХ: добавлены 162PE, 112PE, 3025PR, 3356PR, oak; K001/K003 переведены на фото ЛДСП; добавлены Favorit 2.0: 096 UM, 514 UM, 7045 UM, 7166 UG, Макиато, Дымчатый Зелёный, Сумеречный Голубой (всего 25).
- CDP: body 3025PR + facade MDF 3025PR — одинаковая текстура; 157/1686 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.
- Ограничение: LMDF Ultra M не содержит 3025PR/3356PR/162PE как плиты; для МДФ ПВХ это плёнка/фотокарта ЛДСП.

### Техника в пенале (2026-11-30)
- Причина: после реальной толщины фасада `boxFrame +1.4` оказался за дверью 1.9 см; духовка/СВЧ/слоты исчезли.
- Исправлено: `boxFrame = panelThickness + 0.2`, `detailFrame = panelThickness + 0.35`; приборы на 2 мм впереди фасада, ручки на +3.1.
- CDP: пенал с духовкой/СВЧ — фронты видны; 157/1687 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Фасады, зазоры, цоколь, ручки, свет (2026-11-30)
- Пенал: убрано укорочение корпуса на толщину фасада; фронт = корпус + t, в одной плоскости с базой.
- Зазоры: убраны 1-мм накладная кромка и передние reveal-полосы, а также Outlines выделения — остаётся реальная щель (19-мм боковины, backing +0.04, зазор 0.4/0.2).
- Цоколь: `bodyColorBase` (hex финиша), а не белая база; на wood-корпусе beige.
- Ручки: отдельный чёрный материал `handle` #1c1b19; 2D тоже тёмная; опоры — металл.
- Свет: counter больше не receiveShadow (нет прямоугольных теней); wall больше не receiveShadow; боковой fill 0.55 + ambient 0.26/hemi 0.38 — стены и плитка светлее.
- Техника: boxFrame t+0.2, detail t+0.35 для pannal и hobOven; тесты на оба.
- Верхние модули: тёмный шов 0.25 см на границе соседей по дну/крышке — ряд не одной плитой.
- Проверки: CDP wood (цоколь/ручки/стены/техника), 157/1689 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Кромка, зазоры, LED-профиль, угол (2026-11-30)
- Кромка 1 мм: 19-мм торец разделён на 1-мм `edgeBand` у фронта и остальной `edge`; передней накладной обводки нет.
- Зазоры: тёмная reveal-полоса 0.3 см восстановлена — щель читается без рамки.
- Цоколь: получает bodyTextureSet (map/normal/roughness), как корпус; 2D — цвет корпуса.
- LED: профиль-рамка 1.2 мм металл + плафон; clear/frosted меняет прозрачность; LED исключён из cast/receive — прямоугольных теней на столешнице/плитке нет.
- Угол: 19-мм передний возврат боковины с 1-мм кромкой; гейбл не утоплен.
- Столешница: убран боковой выступ, конец на краю последнего модуля; передний свес остаётся.
- Дно/крышка верхних модулей: шов 0.4 см.
- Проверки: 157/1689 PASS, tsc/eslint/build PASS, CDP; прод :3000 перезапущен.

### Верхний угловой модуль (2026-12-01)
- `wallCorner`: светло-серые швы 0.4 см по верху/низу на x=A и y=B к соседним модулям.
- В внутреннем углу — вертикальная diagonal-reveal-плоскость между кромками панелей; фасад угла разделён.
- Панели угла на том же prism; боковины с 19-мм возвратом; фасад не утоплен.
- Передние накладные 1-мм/тёмные полосы убраны; 3D-панель ужата на 0.18 см на сторону — зазор из тени/глубины.
- Проверки: CDP «Угол верх», 157/1690 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Кромка корпуса в цвет корпуса (2026-12-01)
- Найдено: 1-мм кромка на 19-мм возврате боковины углового корпуса использовала `edgeBand` — цвет фасада. 19-мм плоскость была в цвет корпуса, а полоса — в цвет фасада.
- Добавлена роль/материал `bodyEdgeBand` (`bodyColorBase`, матовая, без текстуры); заменены 4 квада кромки на нижнем и верхнем угловом корпусе (main/side).
- 2D `KitchenAxonometric` для `bodyEdgeBand` берёт `bodyColor`/`bodyMaterial`; фасадная кромка `edgeBand` не изменена.
- Проверки: `threeAdapter.test.ts` 28 PASS (корпус #C1A890, фасад #F5F3EE), `axonometric.test.ts` 58 PASS, `tsc --noEmit` PASS, `eslint` PASS.

### Кромка передних граней всех модулей (2026-12-01)
- Причина повторной жалобы: правка касалась только 1-мм полосы углового возврата; у обычных модулей в зазорах между фасадами была видна тёмная `reveal`-подложка, а не торец корпуса.
- Для каждого не-углового модуля добавлена 19-мм полоса `bodyEdgeBand` по периметру фасадного проёма (лево/право/верх/низ) на +0.07 см перед `reveal` и за передней плоскостью фасада. В зазорах теперь виден цвет корпуса.
- Кромка углового возврата (1 мм) остаётся `bodyEdgeBand`; фасадные `edge`/`edgeBand` не тронуты.
- Проверки: `threeAdapter.test.ts` 28 PASS, `axonometric.test.ts` 58 PASS, полный `vitest` **157 файлов / 1691 тест PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 (body 101SM, facade 3025PR): кромки корпуса белые, 2D без регрессий; сервер перезапущен.

### Верхний угловой модуль: два отдельных корпуса, дно/крышка/кромки (2026-12-01)
- Причина: угловой модуль строился как один L-корпус. `boxSide` шёл `y=0..B` и перекрывал длинный main в угловом квадрате; его дно/крышка/текстура ложились поверх main и фасада, а на стыке с соседом читался наезд.
- `corner` и `wallCorner`: теперь **два отдельных корпуса**. Длинный main: x=0..A, y=0..tm. Короткий side: x=0..ts, **y=tm..B**. У каждого свои дно/крышка: main A×tm, side ts×(B−tm). Общая площадь L не изменилась (5075 см² в тесте), но слои больше не накладываются.
- На стыке y=tm добавлен шов 0.4 см сверху и снизу; side-корпус не заходит в зону main и не наезжает на соседний модуль.
- Общий `bodyEdgeFrame`: 19-мм `bodyEdgeBand` по периметру фасадного проёма на +0.07 перед `reveal` и за передней плоскостью фасада; применён к обеим ногам угла и обычным модулям.
- Проверки: `axonometric.test.ts` 61 PASS, полный `vitest` **157/1694 PASS**, `tsc --noEmit` PASS, `eslint .` PASS, `next build` PASS; CDP :3000 high angle, body/facade white↔wood — два отдельных топа/дна, без наложений; сервер перезапущен.

### Угол: статус визуальной проверки (2026-12-01)
- Код разложен: `corner`/`wallCorner` теперь два корпуса (main x0..A,y0..tm; side x0..ts,y=tm..B), у каждого свои дно/крышка; добавлен шов y=tm; площади 3150+1925 см².
- Локально high-angle :3000 (body/facade white↔wood) — два отдельных топа/дна, без наложения.
- Владелец сообщает, что визуально не изменилось; для точного воспроизведения нужен скриншот/размеры угла и цвета. Открыт P52-VISUAL-2.

### Полная перезагрузка сборки (2026-12-01)
- Остановлен `next-server` на :3000; `.next` перемещён в резервную папку (не удалён); выполнен чистый `npm run build`; сервер запущен заново.
- `GET /configurator/kitchen` → 200; CDP с `ignoreCache` загрузил новые чанки, сцена строится без ошибок.
- Данные проектов/черновиков не удалялись.

### Фасады вровень, кромка не поверх (2026-12-01)
- Убраны верхние/нижние полосы `bodyEdgeFrame`: у дверей больше нет полосы корпуса сверху/снизу, только боковые торцы.
- Зазор углового фасада уменьшен с 0.4 до 0.2 см; 3D-inset панели уменьшен с 0.18 до 0.05 см — дверь ближе к корпусу, эффект «утопленности» слабее.
- Canvas-бэкенд (`KitchenAxonometric`) больше не растрирует `bodyEdgeBand`: в плоском 2D фасад не перекрывается полосой корпуса.
- Проверки: `axonometric.test.ts` 61 PASS, `threeAdapter.test.ts` 28 PASS, полный `vitest` **157/1694 PASS**, tsc/eslint/build PASS; CDP high-angle WebGL/Canvas; сервер перезапущен.

### Угловые фасады на всю высоту (2026-12-01)
- Проверил нормали: side-фасад угла при `cornerSide=20…90` выступает на `ts+t` (x=36.9 при t=1.9), то есть внутрь корпуса не уходит; проблема была не в нормали, а в зазоре.
- `corner`/`wallCorner`: панель фасада теперь `y=0`, `height=frame.height` — верхний и нижний торцы корпуса не выглядывают над/под дверью.
- Ранее в этой же итерации: верх/низ `bodyEdgeFrame` убраны, зазор угла 0.2, 3D-inset 0.05, Canvas не рисует `bodyEdgeBand`; это убирает полосу кромки поверх плоского фасада.
- Проверки: `axonometric.test.ts` 62 PASS, полный `vitest` **157/1695 PASS**, tsc/eslint/build PASS; CDP high-angle WebGL/Canvas; сервер перезапущен.

### Рамка выделения угла (2026-12-01)
- Замерил 3D selection-боксы. Было для угла: main `x1=A+t, y1=tm+t`, side `x1=ts+t, y1=B+t` — каждый бокс удлинялся по обеим осям, поэтому рамка выходила за корпус на `t` (1.9 см) и наезжала на соседа.
- Стало: main `x1=A, y1=tm+t`; side `x1=ts+t, y1=B`. Рамка = корпус + фасад только по оси открывания.
- Убран `scale=1.012` у selection-меша (давал ещё ~0.5 см на 90-см модуль).
- Нормали проверил отдельно: side-фасад выступает на `ts+t` (x=36.9), внутрь не уходит.
- Проверки: `threeAdapter.test.ts` 29 PASS, `axonometric.test.ts` 62 PASS, полный `vitest` 157/1696 PASS, tsc/eslint/build PASS; CDP selected corner; сервер перезапущен.

### Выделение без мерцания + снапшот (2026-12-01)
- Причина мерцания: полупрозрачный selection-меш рисовался копланарно с гранью корпуса/фасада → z-fighting. Для выделенного модуля бокс увеличен на 0.04 см наружу.
- Снапшот: `selected-corner.png` (корпус 101SM + фасад 3025PR, угол B=40, выделен). Деревянная текстура фасада видна на дверях до самого верха; светлая полоса над дверью — стена, а не корпус.
- Проверки: полный `vitest` 157/1696 PASS, tsc/eslint/build PASS; сервер перезапущен.

### Торец фасада сверху (2026-12-01)
- Разобрал скриншоты владельца: верхний торец двери был не виден/не синий, потому что 3D-inset панели (0.05 см) опускал фасад ниже крышки корпуса — сверху крышка корпуса перекрывала торец.
- `insetPanelFace` 0.05→0: фасад вровень с корпусом, торец виден.
- Материал `edge` переведён на `facadeColorBase` (убрано затемнение 0.92) — торец ровно в цвет фасада (синий для `lmdf-twilight-blue`).
- Снапшот: `artifacts/corner/blue-edge-after.png` — переход: белая крышка корпуса → синий торец → синий фасад.
- Проверки: полный vitest 157/1696 PASS, tsc/eslint/build PASS; сервер перезапущен.

### Крышка/дно угла и торец фасада (2026-12-01)
- Причина мерцания торца: L-полигон дна/крышки `wallCorner` в `threeAdapter` брался из selection-боксов, удлинённых по оси фасада (`main.y1+t`, `side.x1+t`), и заходил под фасад. Он лежал в одной плоскости с верхней/нижней гранью двери → z-fighting: деревянная крышка мерцала поверх синего торца.
- Исправлено: L строится по реальным торцам корпуса (`tm = main.y1 − t`, `ts = side.x1 − t`) и отступает на 0.01 см от плоскостей фасада (`topZ = z1 − 0.01`, `bottomZ = z0 + 0.01`).
- Итог на снапшоте `blue-woodbody-edge.png`: древесная крышка → синий торец → синий фасад, без наложений.
- Проверки: `threeAdapter.test.ts` 30 PASS, полный `vitest` 157/1697 PASS, tsc/eslint/build PASS; сервер перезапущен.

### Боковины/крышка/дно против рёбер фасада (2026-12-01)
- Причина «дерево перекрывает синий торец» и мерцания на стене B: плоскости корпуса (`bodySide`, `bodyTop`, `bodyBottom`) были копланарны с рёбрами двери → z-fighting/перекрытие.
- Добавлен `insetBodyFace` (0.05 см): крышка −Z, дно +Z, боковины — внутрь к центру бокса. Рёбра фасада теперь строго впереди.
- L-полигон дна/крышки угла отступ увеличен 0.01→0.05.
- Снапшот `artifacts/corner/wallb-door-zoom.png`: синий торец двери перед деревянной торцевой панелью.
- Проверки: полный vitest 157/1697 PASS, tsc/eslint/build PASS; сервер перезапущен.

### Корпус угла меньше фасада по периметру (2026-12-01)
- По просьбе владельца корпус углового модуля уменьшен на толщину фасада по внешнему периметру.
- `insetBodyFace` для corner/wallCorner использует `panelThicknessCm` (а не 0.05): крышка −Z, дно +Z, боковины внутрь к центру бокса.
- L-полигон крышки/дна: `topZ=z1−t`, `bottomZ=z0+t`; внешние вершины сдвинуты на t (лево/назад/право/перед side), внутренний стык `(ts,tm)` и фасадная плоскость не тронуты.
- Швы угла перенесены на утопленные кромки: `outerA=A−t`, `outerB=B−t`, z на утопленных плоскостях.
- Снапшоты: `artifacts/corner/blue-top-woodbody-check.png`, `blue-front-check.png`.
- Проверки: полный vitest 157/1697 PASS, tsc/eslint/build PASS; сервер перезапущен.

### Верхний угол как обычный модуль (2026-12-01)
- Разобрал построение: обычный «Верх» идёт через `addModuleFaces` (поле `kitchenFacadeField`, зазоры, панели, ручки, кромка, швы, reveal). Угловой `wallCorner` имел отдельный bespoke-ветку — отсюда расхождения.
- Рефакторинг: обе ноги L верхнего угла теперь вызывают `addModuleFaces` с `type: "wall"` (стандартные зазоры/панели/ручки/кромки/швы). Bespoke-тело угла (боковины, крышка/дно, панели, ручки, швы, возвраты) удалено; оставлены selection-боксы и диагональный reveal внутреннего угла.
- `addModuleFaces` получил `pushModule=false` для ног угла — один selection-запись `wc1` с двумя боксами.
- `threeAdapter`: убран skip `bodyTop/bodyBottom` для угла и L-полигон; индивидуальные грани инсетятся на `panelThicknessCm`.
- Тест «фасады угла» обновлён: ожидается стандартный зазор `FACADE_EDGE_GAP_CM`, а не полная высота.
- Проверки: полный vitest 157/1697 PASS, tsc/eslint/build PASS; снапшоты `artifacts/corner/blue-front-regular.png`, `blue-top-woodbody-regular.png`; сервер перезапущен.

### Полная перезагрузка сборки (2026-12-01, 16:36)
- Остановлен `next-server` :3000, `.next` перемещён в резерв, выполнен чистый `npm run build` (BUILD_ID 16:36:36), сервер запущен заново.
- CDP с `?v=clean2` и `ignoreCache`: страница и WebGL-сцена загружаются, новые чанки подключены.

### Угловой корпус: откат утопления (2026-12-01)
- Причина «странной фигуры»: корпус угла утапливался на толщину фасада (1.9 см) по периметру — крышка/дно/боковины оказывались меньше фасада, по периметру шли ступеньки.
- Откат: `insetBodyFace` для corner снова использует `BODY_INSET` (0.05 см) — как у обычного модуля. Корпус полноразмерный.
- Восстановлен внутренний шов между main и side по верху и низу (`y=tm`), ширина 0.4 см.
- Проверки: полный vitest 157/1697 PASS, tsc/eslint/build PASS; снапшоты `artifacts/corner/blue-front-fixed.png`, `blue-top-woodbody-fixed.png`; сервер перезапущен.

### Лед-лента: светильник, свет вниз, без теней (2026-12-01)
- Причина «полоски» и «прямых теней»: `materialKey("ledProfile")` возвращал `metal`, поэтому профиль попадал в общую группу металлов и `castShadow=true` — прямоугольная рамка профиля кидала тень на столешницу; плафон (`led`) был тонким и скрытым за дном шкафа.
- Исправлено: отдельная группа/material `ledProfile` (алюминий, без теней/приёма света); светильник переведён на `spotLight` с целью на 45 см ниже — поток вниз, а не в стороны; `surface.protrudeCm` 0.6→1.1 — полоса видна снизу/с фасада.
- Тесты позиции света/пятна не менялись (профиль по-прежнему на середине глубины).
- Снапшоты: `artifacts/led/led-zoom3.png` (светящаяся полоса), `counter-after2.png` (столешница).
- Проверки: полный vitest 157/1697 PASS, tsc/eslint/build PASS; сервер перезапущен.
