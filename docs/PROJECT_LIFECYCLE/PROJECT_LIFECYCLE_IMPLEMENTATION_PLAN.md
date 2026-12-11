# PROJECT LIFECYCLE — IMPLEMENTATION PLAN

- **Revision:** 4
- **Дата:** 2026-11-17
- **Основание:** `docs/PROJECT_LIFECYCLE/PROJECT_LIFECYCLE_ARCHITECTURE_PROPOSAL.md` — **Revision 3, APPROVED BY OWNER**
- **Режим:** DOCUMENTATION ONLY + TARGETED CODE RESEARCH · **РЕАЛИЗАЦИЯ ЗАПРЕЩЕНА**
- **Статус плана:** готов к финальному аудиту владельцем; ни одна строка кода не изменена.

> **Статус реализации (2026-11-17):** владелец выдал отдельное распоряжение на
> реализацию Rev.4; этапы A–F выполнены. Фактическое состояние, отклонения и
> результаты проверок — §11 «Статус реализации».

### Изменения Revision 3

| # | Что изменилось |
|---|---|
| Q-1 | **OQ-8 закрыт владельцем**: OIDC и ownership-token в v1 не внедряются; сохраняется публичная модель; риск изменения проекта при знании ID зафиксирован как **принятое ограничение безопасности v1** |
| Q-2 | **Исследован `updatedAt`** (5 точек записи): он меняется при пересчёте цены, при `price_event`, при replay и при composition-transition — **независимо от конфигурации** |
| Q-3 | **Найден дефект формулы** synthetic revision из ADR §15.1 (`@<updatedAt>`): идентификатор меняется без изменения конфигурации → ложный `409` у клиента |
| Q-4 | **Предложена корректировка в рамках модели D**: `synthetic:<projectId>@<configFingerprint>`; вынесено в **OQ-9** (требует правки формулировки ADR §15.1) |
| Q-5 | Добавлена **таблица HTTP-ошибок PATCH** с разделением «валидация / конфликт / недоступность» и требованием не раскрывать лишних сведений |
| Q-6 | Добавлены тесты T-25…T-27 (устойчивость synthetic при `price_event`, при `updatedAt`-изменениях, политика ответов об ошибках) |

#### Изменения Revision 4

| # | Что изменилось |
|---|---|
| R-1 | **OQ-9 APPROVED владельцем**: synthetic ID = `synthetic:<projectId>@<configFingerprint>`; ADR §15.1 синхронизирован |
| R-2 | Раздел 5.7 переведён из `[ПРЕДЛОЖЕНО]` в `[УТВЕРЖДЕНО]`; убраны формулировки, допускающие `updatedAt`-формулу |
| R-3 | Тестовая матрица дополнена: T-28 (replay не меняет synthetic ID), T-29 (изменение конфигурации меняет synthetic ID), T-30 (устаревший synthetic ID при изменённой конфигурации → 409) |
| R-4 | Критерии PASS/FAIL уточнены: первая физическая ревизия legacy = `revisionNumber = 1` |

### Изменения Revision 2

| # | Что изменилось |
|---|---|
| P-1 | **OQ-1 закрыт**: no-op `price_event` сравнивает все коммерчески значимые поля, включая `lines[]` (id, количество/единицы в полях строки, стоимость); `disclaimer` игнорируется; `lines[].detail` — только после доказательства отсутствия коммерческого смысла |
| P-2 | **OQ-2 закрыт**: зафиксирован 4-шаговый алгоритм `configFingerprint` (валидация → нормализация сохраняемых полей → стабильная сериализация → sha256); defaults не вычищаются |
| P-3 | **OQ-3 закрыт**: `expectedRevisionId = null` **недопустим** при наличии физических ревизий; legacy использует synthetic revision как исходную точку; первое сохранение создаёт ревизию №1 |
| P-4 | **OQ-4 закрыт**: поле `source` в v1 **не добавляется** |
| P-5 | **OQ-5 закрыт**: `GET` возвращает только `currentRevision` (id/номер/kind/метаданные), **без массива** `revisions[]` |
| P-6 | **OQ-6**: проведено исследование фактической защиты API; выявлен **недостаток авторизации** → зафиксирован новый `OPEN QUESTION OQ-8` (без самостоятельного расширения архитектуры) |
| P-7 | **OQ-7 закрыт**: контракт `POST` не меняется, создаёт `config_revision` №1; повторное сохранение — только `PATCH` |
| P-8 | Добавлены PASS/FAIL по каждому решению и тесты T-21…T-24 (legacy synthetic concurrency, PATCH rate-limit, null `expectedRevisionId`, `detail`-политика) |

> План не дублирует ADR. Все архитектурные решения — по ссылке на ADR Rev.3 (§5 семантика, §10 API, §11 атомарность, §12 конкурентность, §13.1 Pricing, §15 legacy).

---

## 1. Краткое резюме архитектуры (по ADR Rev.3)

| Элемент | Решение |
|---|---|
| Модель | **D** — ревизии на существующем `ProjectPriceHistory` |
| Разделение | `kind: "config_revision" \| "price_event" \| "unknown"` |
| Порядок | `revisionNumber` (монотонный, per project), без `seq` |
| Изменение конфигурации | `PATCH /api/projects/[id]` + `expectedRevisionId` → 409 при конфликте |
| Пересчёт цены | отдельное `price_event`; no-op по **полному коммерческому breakdown** |
| Заявка | `projectId` + `revisionId?`; серверная проверка принадлежности и `kind` |
| Legacy | synthetic revision только на чтении; миграций нет |

---

## 2. Карта затрагиваемых файлов

### 2.1 Изменяемые (по этапам)

| Файл | Этап | Характер изменения |
|---|---|---|
| `src/lib/configurator/types.ts` | A, D | optional-поля в `ProjectPriceHistory`; `revisionId?` в `LeadPayload` |
| `src/lib/configurator/schema.ts` | A, D | optional-поля в `projectPriceHistorySchema` (strictObject) и `leadPayloadSchema` |
| `src/lib/server/project-revisions.ts` | B | **новый**: классификация, fingerprint, сравнение breakdown, next revisionNumber, synthetic revision |
| `src/lib/server/projects.ts` | B | `saveProject` пишет config в ревизию 1; новый `saveProjectRevision()`; `createHistoryEvent` получает `kind` |
| `src/app/api/projects/[id]/route.ts` | C | добавление `PATCH` (файл уже содержит `GET`) |
| `src/lib/server/leads.ts` | D | валидация `revisionId` (принадлежность + `kind`) |
| `src/components/configurator/ConfiguratorStudio.tsx` | E | сохранение `projectId` при изменении; `PATCH` вместо `POST`; `expectedRevisionId`; обработка 409; фиксация `revisionId` для формы заявки |
| `src/components/configurator/LeadModal.tsx` | E/D | передача `revisionId` (проброс) |
| `src/components/site/LeadForm.tsx` | E/D | optional `revisionId` в тело запроса |

### 2.2 Тесты (изменяемые/новые)

| Файл | Этап |
|---|---|
| `src/lib/server/project-revisions.test.ts` | **новый** (F) |
| `src/lib/server/projects.test.ts` | F (расширение) |
| `src/lib/server/leads.test.ts`, `leads-project.integration.test.ts` | F (расширение) |
| `src/app/api/projects/[id]/route.test.ts` | F (PATCH-кейсы) |
| `src/app/api/projects/route.test.ts` | F (ревизия в первом POST) |
| `src/lib/admin/price-contour.test.ts` | F (неизменность breakdown/цен) |

### 2.3 Нельзя затрагивать

`src/lib/configurator/engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, `geometry*.ts`, `wardrobe-*.ts`, `src/lib/admin/composition*.ts`, `managed-rules*.ts`, `src/app/api/admin/**`, ADR-01…08, `data/**`, `PROJECT_LIFECYCLE_ARCHITECTURE_PROPOSAL.md`, любые цены/справочники.

---

## 3. Этапы реализации

### Этап A. Типы и модель истории

**Задачи**
1. `ProjectPriceHistory`: добавить **optional**:
   ```ts
   kind?: "config_revision" | "price_event" | "unknown";
   revisionNumber?: number;      // только config_revision, ≥1, уникален в проекте
   config?: FurnitureConfig;     // только config_revision
   configFingerprint?: string;   // sha256 канонического config
   ```
   Поле `source` **не добавляется** (OQ-4); в раннем черновике этапа A оно
   упоминалось ошибочно.
2. `projectPriceHistorySchema` (`z.strictObject`) — те же поля как `.optional()`; `config` — `furnitureConfigSchema.optional()`, `revisionNumber` — `z.number().int().min(1).optional()`.
3. `LeadPayload.revisionId?: string` + `leadPayloadSchema.revisionId`.
4. Никаких изменений в существующих полях и в `StoredProject`.

**Критерии PASS**
- Старые записи проходят схему и читаются без изменений (`projects.test.ts`, `leads.test.ts` — зелёные без правок фикстур).
- `tsc` PASS.
- Запись без новых полей остаётся валидной.

**FAIL** — любое обязательное поле; любое изменение `StoredProject`.

**Зависимости:** нет (первый этап).

---

### Этап B. Серверная логика

**Задачи** (новый модуль `src/lib/server/project-revisions.ts`)

1. `classifyEvent(event)` → `"config_revision" | "price_event" | "unknown"`:
   - `kind` задан → как есть;
   - иначе `reason === "create"` → `config_revision`;
   - иначе `reason === "manual_recalc"` → `price_event`;
   - иначе → `unknown` (не участвует в выборе актуальной ревизии).
2. `configFingerprint(config)`:
   ```ts
   createHash("sha256").update(canonicalJson({ v: 1, kind: config.kind, config })).digest("hex")
   ```
   `canonicalJson` — существующий (`operation-fingerprint.ts:33`). Вход — **только** `config`; никакого UI-состояния, времени, id, замыканий.
3. `currentRevision(events)` → последняя `config_revision` по `revisionNumber`; если нет — `syntheticRevision(project)` (**только чтение**).
4. `syntheticRevision(project)` → `{ id: "synthetic:<projectId>@<configFingerprint>", revisionNumber: 0, synthetic: true, config: project.config, configFingerprint, breakdown: project.price, toPriceVersionId: project.priceVersion ?? null }` (OQ-9; `updatedAt` в идентификатор **не входит**).
5. `nextRevisionNumber(events)` → `max(revisionNumber) + 1` (учитывать только `config_revision`).
6. `commercialBreakdownEquals(a, b)` — сравнение **полного коммерческого** breakdown:
   - включать: `total, baseCost, bodyCost, frontsCost, fittingsCost, optionsCost, complexityFactor, subtotal, discount, minOrderApplied, promo`, `lines[]` (`id` + `amount` + числовые поля строки — через `canonicalJson`);
   - **исключать** технические/презентационные: `disclaimer`, `lines[].detail`, `lines[].label` `[OPEN QUESTION OQ-1]`;
   - плюс `toPriceVersionId`.
7. `saveProjectRevision(projectId, config, expectedRevisionId, operationId?)`:
   - вне транзакции: `resolveCalculationInputs` + `calculatePriceFromInputs`;
   - внутри `updateCollection("projects.json", …)`:
     a) найти проект (иначе `404`);
     b) `current = currentRevision(events)`; если `expectedRevisionId !== current.id` → `409 REVISION_CONFLICT` (с актуальным `revisionId` в ответе);
     c) если `configFingerprint(config) === current.configFingerprint` → **no-op** (`200`, без записи);
     d) иначе `revisionNumber = nextRevisionNumber`, новая запись `{kind:"config_revision", config, configFingerprint, revisionNumber, breakdown, toPriceVersionId, operationId, requestFingerprint, computedAt}` + обновление проекта (`config`, `price`, `priceVersion`, `updatedAt`). Поле `source` **не добавляется** (OQ-4).
8. Идемпотентность: `operationId` + `requestFingerprint` (паттерн `replayOrConflict`, `projects.ts:265`); повтор с тем же ключом → replay; иное содержимое → `409 IDEMPOTENCY_CONFLICT`.
9. `saveProject` (create): первая ревизия получает `kind:"config_revision"`, `revisionNumber: 1`, `config`, `configFingerprint` (без `source`).
10. `recalculateProject`: событие получает `kind:"price_event"`; **no-op по `commercialBreakdownEquals`** — если результат идентичен текущему и `priceVersion` не изменился → событие не создаётся, `200` без записи.

**Критерии PASS**
- Ревизия и обновление проекта — в одном `updateCollection` (атомарно).
- Повтор идентичной конфигурации не создаёт запись.
- `revisionNumber` уникален и монотонен при конкурентных вызовах (проверено тестом с параллельными вызовами на disposable).
- Пересчёт не меняет `config`, `pins`, геометрию; старый `breakdown` не перезаписывается.

**FAIL** — два `updateCollection`; `revisionNumber` вне updater; no-op по `total`.

**Зависимости:** A.

---

### Этап C. API

**`PATCH /api/projects/[id]`** (`src/app/api/projects/[id]/route.ts`)

| Аспект | Спецификация |
|---|---|
| Вход | `{ config: FurnitureConfig, expectedRevisionId: string \| null, operationId?: string }`; `strictObject`; `Idempotency-Key` обязателен |
| Валидация | `projectIdSchema`; `furnitureConfigSchema` (**422**); наличие ключа (**400**); **`expectedRevisionId` обязателен** |
| Ответ 200 | `{ ok: true, projectId, revisionId, revisionNumber, price, replay: boolean }` |
| Ответ 200 (no-op) | `{ ok: true, noop: true, revisionId: current.id, projectId, price }` |
| 404 | проект не найден |
| 409 | `REVISION_CONFLICT` (устаревший `expectedRevisionId`) — тело содержит `currentRevisionId`; `IDEMPOTENCY_CONFLICT` |
| `null` в `expectedRevisionId` | **недопустим** при наличии физических ревизий (**409**). Для legacy: клиент обязан передать `synthetic:<projectId>@<configFingerprint>` (полученный из `GET`), иначе **409** — обход concurrency невозможен (OQ-3) |
| 422 | конфигурация/расчёт |
| 429 | rate-limit (как в `POST /api/leads`) |

`GET` и `POST` — без изменения контракта; `GET` **аддитивно** может возвращать `currentRevision` (этап F/будущее, `[OPEN QUESTION OQ-7]`).

**Критерии PASS**
- PATCH не ломает существующие тесты `GET`/`POST`.
- 409 содержит актуальный `revisionId`.
- Rate-limit и same-origin проверки — по образцу существующих мутаций.

**Зависимости:** B.

#### C.1 Таблица HTTP-ошибок `PATCH` `[УТВЕРЖДЕНО]`

| Класс | Причина | HTTP | Тело | Раскрытие |
|---|---|---|---|---|
| **Валидация запроса** | отсутствует/пустой `expectedRevisionId`; `config` невалиден; нет `Idempotency-Key`; неверный `content-type` | **400 / 422** | `{ ok:false, error, issues? }` | не раскрывает состояние проекта |
| **Конфликт** | `expectedRevisionId` устарел (другая вкладка/устройство); повтор ключа с другим содержимым | **409** | `{ ok:false, error:"revision_conflict", currentRevisionId }` *(только для существующего проекта)* | `currentRevisionId` — минимально необходимый для восстановления |
| **Недоступность** | проект не найден; запись повреждена (quarantine) | **404 / 409** | **единый безопасный текст** «Проект не найден или недоступен» | **не различает** «нет проекта» и «нет прав» (OQ-8) |
| **Расчёт** | DataResolver/Engine отклонили конфигурацию | **422** | `{ ok:false, error, issues }` | без внутренних путей/стеков |
| **Защита** | rate-limit | **429** + `Retry-After` | `{ ok:false, error }` | — |

**Правило:** ответы не содержат `config`, `breakdown`, `price` и иных данных проекта при ошибке; отсутствие проекта и отсутствие доступа неотличимы.

---

### Этап D. Заявки

1. `LeadPayload.revisionId?: string` (этап A).
2. `createLead`: если `projectId` есть и `revisionId` передан:
   - ревизия существует в `project.priceHistory`;
   - `classifyEvent(revision) === "config_revision"`;
   - иначе `422`.
3. Если `revisionId` **не** передан: `revisionId = currentRevision?.id ?? null` (для legacy — `null`).
4. `LeadModal`/`LeadForm`: `revisionId` пробрасывается; форма **не** подставляет текущую ревизию сама.
5. `ConfiguratorStudio`: при открытии формы фиксирует `revisionId` из `savedRevisionId`.

**Критерии PASS**
- Заявка хранит переданный `revisionId` даже если проект изменён позже.
- Чужая/несуществующая ревизия → 422.
- Legacy-заявки и заявки без поля — валидны.

**Зависимости:** A, C (для клиента).

---

### Этап E. Клиентский калькулятор

1. `updateConfig` **перестаёт** обнулять `savedProjectId`; вместо этого помечает состояние «изменено» (`dirty`).
2. «Сохранить»: `projectId` есть → `PATCH` с `expectedRevisionId`; иначе `POST`.
3. После успеха: `savedRevisionId = response.revisionId`, `dirty = false`, URL `?project=` обновляется.
4. 409 → показать сообщение «Проект изменён в другой вкладке» + предложить «Загрузить актуальную версию» (без автоперезаписи).
5. «Оформить заявку»: автосейв (существующий), затем `LeadModal` получает `projectId` и фиксированный `revisionId`.
6. UX-изменения — минимальные: сохранение статуса «сохранён/изменён», без новой навигации.

**Критерии PASS**
- Изменение конфигурации больше не создаёт новый проект.
- Повторное сохранение без изменений — no-op без нового проекта.
- 409 обрабатывается без потери введённых изменений.
- Заявка уходит с корректным `revisionId`.

**Зависимости:** C, D.

---

### Этап F. Тестирование

Матрица — §4.

---

## 4. Тестовая матрица

| # | Сценарий | Уровень | Ожидание |
|---|---|---|---|
| T-01 | Новая конфигурационная ревизия | unit/service | `revisionNumber = prev+1`, `config` сохранён, `breakdown` записан |
| T-02 | Идентичная конфигурация | service | `noop`, новых записей 0 |
| T-03 | Конкурентное сохранение (2 параллельных PATCH) | integration (disposable) | один успех, один `409`; номера уникальны |
| T-04 | Устаревший `expectedRevisionId` | API | `409 REVISION_CONFLICT` + `currentRevisionId` |
| T-05 | Пересчёт без изменения конфигурации | service | `kind:"price_event"`, `config_revision` не создана |
| T-06 | Пересчёт при неизменном breakdown | service | события нет (`noop`) |
| T-07 | Неизменяемость старого breakdown | service | ранее записанный `breakdown` не меняется |
| T-08 | Legacy-классификация `reason` | unit | `create`→`config_revision`, `manual_recalc`→`price_event` |
| T-09 | Неизвестный `reason` | unit | `unknown`, не участвует в выборе актуальной ревизии |
| T-10 | Новая заявка с `revisionId` | API/service | `lead.revisionId` = переданный |
| T-11 | Старая заявка без `revisionId` | service | fallback на текущую ревизию |
| T-12 | Legacy-проект без ревизий | service | `revisionId = null`, заявка валидна |
| T-13 | Чужая/невалидная ревизия | API | `422` |
| T-14 | Повторная отправка заявки (replay) | API | без дубля (существующий паттерн) |
| T-15 | Регрессия сохранения/открытия проектов | integration | существующие тесты зелёные |
| T-16 | `configFingerprint` стабилен | unit | одинаковый config → одинаковый fingerprint; разный → разный |
| T-17 | `commercialBreakdownEquals` игнорирует `disclaimer`/`detail` | unit | `true` при различии только в презентационных полях `[OQ-1]` |
| T-18 | `PATCH` не ломает `GET` | API | контракт `GET` без изменений |
| T-19 | Атомарность: сбой записи | service (mock storage) | проект и ревизия не изменены вместе |
| T-20 | Rate-limit `PATCH` | API | `429` при превышении (6/10 мин, как POST) |
| T-21 | Legacy synthetic revision + concurrency | integration (disposable) | `GET` отдаёт `synthetic:<projectId>@<configFingerprint>`; PATCH с этим id создаёт **ревизию №1**; PATCH с `null` → 409 |
| T-22 | `expectedRevisionId = null` при наличии ревизий | API | `409 REVISION_CONFLICT` (обход запрещён) |
| T-23 | Два параллельных PATCH на legacy-проекте | integration | ровно одна ревизия №1; второй → 409 |
| T-24 | `lines[].detail`/`disclaimer` не создают `price_event` | service | `noop`, если изменились только эти поля |
| T-25 | `price_event` не меняет synthetic revision id | integration (disposable) | после пересчёта `synthetic:<id>@<configFingerprint>` идентичен |
| T-26 | `updatedAt` не влияет на synthetic id | unit | два разных `updatedAt` при одинаковом config → одинаковый synthetic id |
| T-27 | Ошибки `PATCH` не раскрывают данные | API | 404 без `config`/`price`; тело не различает «нет проекта» и «нет доступа» |
| T-28 | Replay из истории не меняет synthetic ID | integration (disposable) | `projectFromHistoryEvent` при неизменной конфигурации → тот же `synthetic:…@<fingerprint>` |
| T-29 | Изменение конфигурации меняет synthetic ID | unit | другой config → другой `configFingerprint` и другой synthetic ID |
| T-30 | Устаревший synthetic ID при изменённой конфигурации | API | `409 REVISION_CONFLICT` (не «тихое» применение к другой конфигурации) |

**Только на disposable Store:** T-03, T-04, T-09, T-13, T-19, T-20 (создают/мутируют проекты). Production SQLite не затрагивается.

---

## 5. Особые технические решения

### 5.1 Атомарность ревизии и обновления проекта
`[ФАКТ]` `collection_state(collection PK, payload JSON)` — проект и весь `priceHistory` в одной строке; `writeCollection` = `BEGIN IMMEDIATE → INSERT OR REPLACE → COMMIT`.
**Решение:** и ревизия, и обновление проекта формируются **в одном** `updateCollection("projects.json", …)`; дополнительных транзакций/storage-изменений не требуется.

### 5.2 `expectedRevisionId` при параллельных запросах
Проверка выполняется **внутри** updater-а (после чтения `items`), а не до него.

`[УТОЧНЕНО — F-05]` Сериализация чтения и updater-а обеспечивается
**in-process lock** адаптера (`withLock`); сама запись выполняется транзакцией
`BEGIN IMMEDIATE → INSERT → COMMIT` (ошибка → `ROLLBACK`). Чтение коллекции
транзакцией **не охвачено**. Для поддерживаемого однопроцессного запуска
(`next start` / standalone) этого достаточно: второй запрос видит ревизию
первого → `409`, `revisionNumber` вычисляется в том же updater-е.
**Многопроцессный запуск текущей архитектурой не поддерживается** (возможен
lost update между процессами); отдельная система блокировок не вводится.

### 5.3 Канонический `configFingerprint` `[УТВЕРЖДЕНО — OQ-2]`

Алгоритм (ровно 4 шага, в этом порядке):

1. **Валидация** — `furnitureConfigSchema.parse(config)` (существующая схема, без ослаблений).
2. **Нормализация сохраняемых полей** — те же преобразования, что применяет `saveProject` перед записью (`normalizeKitchen`, `FIXED_BODY_MATERIAL_ID`). Нормализация должна совпадать с той, что попадёт в `StoredProject.config`, иначе fingerprint будет расходиться.
3. **Стабильная сериализация** — `canonicalJson({ v: 1, kind, config })` (`operation-fingerprint.ts:33`, сортировка ключей).
4. **Хеширование** — `sha256` от результата шага 3.

**Запрещено включать:** `savedProjectId`, `savedRevisionId`, `selectedId`, активную вкладку, время, `userAgent`, результат расчёта, любые UI-поля.

**Запрещено вычищать** значимые значения только потому, что они совпадают с дефолтами (пустой `promoCode`, `sidePanels: 0`, `pushToOpen: false` — это часть конфигурации).

**PASS:** одинаковый нормализованный config → одинаковый fingerprint; изменение любого значимого поля → другой fingerprint; повторный вызов детерминирован.
**FAIL:** зависимость от времени/порядка вставки ключей/UI-состояния.

### 5.4 No-op по полному коммерческому breakdown `[УТВЕРЖДЕНО — OQ-1]`

Сравниваются **все коммерчески значимые** поля:

| Включается | Исключается |
|---|---|
| `total`, `baseCost`, `bodyCost`, `frontsCost`, `fittingsCost`, `optionsCost` | `disclaimer` — презентационный текст |
| `complexityFactor`, `subtotal`, `discount`, `minOrderApplied` | `computedAt`, `requestFingerprint`, `operationId`, `breakdownVersion` |
| `promo` (code/valid/reason — целиком) | `calcVersion`, `schemaVersion` (технические) |
| `lines[]`: `id`, `amount`, все числовые поля строки (количество, единицы, стоимость) | — |
| `toPriceVersionId` | — |

**Политика `lines[].detail`** `[УТВЕРЖДЕНО]`: исключается **только** после подтверждения, что поле не несёт коммерческого смысла. Факт `[ФАКТ]`: `detail` формируется display-adapter из `LineDefinitions` (`display-metadata`) и содержит текстовые подписи/числа для отображения; в расчёте цены не участвует. **Решение:** в v1 `detail` **не участвует** в сравнении, но это фиксируется тестом T-24: изменение только `detail` при неизменных коммерческих полях → `noop`. Если позднее выяснится, что `detail` влияет на интерпретацию позиции (например, содержит количество), правило пересматривается отдельным решением.

**PASS:** событие создаётся при любом изменении коммерческого поля; не создаётся при изменении только `disclaimer`/`detail`/технических метаданных.
**FAIL:** сравнение по `total`; создание события при изменении `computedAt`.

### 5.7 Устойчивость synthetic revision `[УТВЕРЖДЕНО — OQ-9]`

**Исследование `updatedAt` (факты):**

| Точка записи | Строка | Меняет ли `updatedAt` |
|---|---|---|
| `saveProject` (создание) | `projects.ts:511` | да (`now`) |
| `recalculateProject` (пересчёт) | `projects.ts:727` | **да (`now`)** — при неизменной конфигурации |
| `applyProjectPriceHistory` (`price_event` через admin) | `projects.ts:910` | **да (`event.computedAt`)** |
| `projectFromHistoryEvent` (replay из истории) | `projects.ts:263` | **да (`event.computedAt`)** |
| `composition-transition` (admin) | `composition-transition.ts:150` | **да (`new Date()`)** |

**Ответы:**
1. Меняется ли `updatedAt` при пересчёте цены без изменения конфигурации? — **Да** (`:727`).
2. Меняется ли при записи `price_event`? — **Да** (`:910`, `:263`).
3. Может ли `synthetic:<id>@<updatedAt>` измениться без изменения конфигурации? — **Да**.
4. Может ли это вызвать ложный `409`? — **Да**: клиент, получивший synthetic id, после любого пересчёта в другой вкладке/сессии получит `REVISION_CONFLICT` при сохранении, хотя конфигурация не менялась.
5. Как обеспечить устойчивость? — **Строить synthetic id от конфигурации, а не от `updatedAt`.**

**Утверждённое решение (OQ-9, в рамках модели D, без новых сущностей):**
```
synthetic:<projectId>@<configFingerprint>
```
`configFingerprint` вычисляется по алгоритму §5.3 (валидация → нормализация сохраняемых полей → `canonicalJson` → SHA-256) и зависит **только** от конфигурации → не меняется при `price_event`, replay, composition-transition и изменении `updatedAt`.

**Следствия:**
- клиент, открывший legacy-проект, получает **стабильный** `expectedRevisionId`, пока конфигурация не изменена;
- первое сохранение создаёт физическую ревизию №1 и далее synthetic больше не используется;
- формат полностью детерминирован и проверяем тестом.

**Синхронизация с ADR:** ADR §15.1 обновлён на `synthetic:<projectId>@<configFingerprint>` (OQ-9, APPROVED BY OWNER). Оба документа используют одну формулу; упоминаний `updatedAt` как источника идентичности не осталось.

### 5.5 Совместимость истории и заявок
Исторические события без `kind`/`config` классифицируются на чтении; synthetic revision не пишется; заявки без `revisionId` читаются; `revisionId` в старых заявках отсутствует (`undefined`), а не `null` — отображение не меняется.

### 5.6 Тесты вне production
Все мутирующие проверки — disposable SQLite (`FORMAKUB_DATA_DIR` = temp, `FORMAKUB_STORAGE=sqlite`). Production `data/formakub.db` не используется. Перед прогоном — `VACUUM INTO` для контрольной копии (процедура уже применялась).

---

## 6. Риски

| # | Риск | Влияние | Митигация |
|---|---|---|---|
| R-1 | Рост `payload` `projects.json` (config 2–4 КБ/ревизия) | время чтения, размер БД | измерение после внедрения; архив — отдельное решение (Q-4) |
| R-2 | Двойное сохранение из двух вкладок | потеря изменений | 409 + явный выбор пользователя |
| R-3 | Расхождение `configFingerprint` из-за нормализации | ложные ревизии | зафиксировать правило нормализации до сравнения (OQ-2) |
| R-4 | Ложные `price_event` из-за презентационных полей | мусор в истории | `commercialBreakdownEquals` без `disclaimer`/`detail` (OQ-1) |
| R-5 | Legacy-проект с `synthetic` как цель PATCH | некорректная запись | явный отказ (409/422) |
| R-6 | Публичный PATCH | злоупотребление | rate-limit + capability-`projectId` |

---

## 7. Решения по OQ-1…OQ-7 `[УТВЕРЖДЕНО]`

| # | Решение | PASS | FAIL |
|---|---|---|---|
| **OQ-1** | no-op `price_event` — по полному коммерческому breakdown; `disclaimer` и `lines[].detail` не участвуют; `promo` участвует целиком; `toPriceVersionId` участвует | изменение любого коммерческого поля → событие; изменение только `disclaimer`/`detail`/`computedAt` → события нет | событие создаётся при изменении `computedAt`; сравнение по `total` |
| **OQ-2** | 4 шага: валидация → нормализация → каноническая сериализация → sha256; defaults сохраняются | детерминизм, независимость от UI/времени | зависимость от порядка ключей или UI-состояния |
| **OQ-3** | `expectedRevisionId` обязателен; `null` запрещён при наличии ревизий; legacy → synthetic id как исходная точка; первая физическая ревизия = №1 | PATCH с `null` на проекте с ревизиями → 409; PATCH legacy с synthetic id → создаёт ревизию №1 | PATCH без проверки; создание ревизии №2 для legacy |
| **OQ-4** | поле `source` не добавляется | схема без `source`; тесты ревизий без него | появление `source` в записи |
| **OQ-5** | `GET` отдаёт `currentRevision` (id, revisionNumber, kind, computedAt, configFingerprint) без массива `revisions[]` | ответ не содержит `revisions[]`; клиент получает `revisionId` для PATCH/заявки | массив ревизий в ответе |
| **OQ-6** | исследование защиты выполнено; выявленный недостаток → **OQ-8** (см. ниже), архитектура не расширяется | PATCH использует существующие механизмы (rate-limit, same-origin, размер payload) | собственная «capability-система» без решения владельца |
| **OQ-7** | `POST` без изменения контракта; создаёт `config_revision` №1; повторное сохранение — только `PATCH` | повторный POST не используется клиентом после E; сервер не дедуплицирует POST | POST переиспользуется для обновления; дубли остаются |

### 7.1 OQ-6 — фактическая защита API (исследование)

`[ФАКТ]`:
- `POST /api/projects`: обязательный `Idempotency-Key`, проверка `content-type`, **rate-limit 6 запросов / 10 мин** на клиента (`rate-limit.ts:7–8`, `projects/route.ts:95`);
- `GET /api/projects/[id]`: **без аутентификации и без rate-limit**; доступ по 8-символьному `projectId` (`projects/[id]/route.ts:8–30`);
- серверной привязки проекта к владельцу/capability-токену **нет** (`StoredProject` не содержит такого поля);
- `/api/admin/**` защищён OIDC/RBAC, но публичные project-маршруты — нет.

**Следствие:** `PATCH` по той же модели будет доступен любому, кто знает `projectId` (8 символов `[a-z0-9]` ≈ 2.8·10¹²). Это **не хуже**, чем текущий `GET` (данные проекта уже доступны по id), но **позволяет изменять** проект.

### OQ-8 — РЕШЕНО ВЛАДЕЛЬЦЕМ (v1): публичная модель доступа сохраняется

| Положение | Решение |
|---|---|
| OIDC для project API | **не внедряется в v1** |
| Ownership-token | **не внедряется в v1** |
| Модель доступа | сохраняется существующая публичная (доступ по `projectId`) |
| Защита `PATCH` | существующий rate-limit + серверная валидация; `expectedRevisionId` **обязателен** |
| Раскрытие информации в ошибках | ошибки `PATCH` **не должны** раскрывать лишних сведений о существовании/содержимом чужих проектов |
| `projectId` | **фактически секрет доступа**, но **не** полноценная авторизация |
| Rate-limit | ограничивает частоту, но **не подтверждает право доступа** |
| Риск | несанкционированное изменение проекта при знании ID — **принятое ограничение безопасности v1** |

**PASS:** `PATCH` использует rate-limit `POST` (6/10 мин) и `expectedRevisionId`; ошибки не различают «нет проекта» и «нет доступа» по содержимому.
**FAIL:** внедрение OIDC/ownership-token в v1; раскрытие существования проекта в теле ошибки.
**Новая система авторизации не создаётся.**

### 7.2 OQ-9 — РЕШЕНО ВЛАДЕЛЬЦЕМ (APPROVED): формат synthetic revision

| Аспект | Содержание |
|---|---|
| Проблема | прежняя формула `synthetic:<projectId>@<updatedAt>` нестабильна: `updatedAt` меняется при пересчёте (`projects.ts:727`), `price_event` (`:910`), replay (`:263`), composition-transition (`composition-transition.ts:150`) |
| **Решение (APPROVED)** | `synthetic:<projectId>@<configFingerprint>`; `configFingerprint` — по алгоритму §5.3 |
| ADR §15.1 | **синхронизирован** с утверждённой формулой |
| Новые сущности/миграции | не вводятся |

## 8. Последовательность и зависимости

```
A (типы)
 └─► B (сервис)
      ├─► C (PATCH)
      │    └─► E (клиент)
      │         └─► D (заявки, клиентская часть)
      └─► D (серверная валидация revisionId)
F (тесты) — параллельно каждому этапу, финальный прогон после E
```

**Рекомендуемый порядок:** A → B → F(unit) → C → F(API) → D(server) → E → D(client) → F(full) → ручная браузерная проверка на disposable.

---

## 9. Критерии завершения всей работы

| # | Критерий |
|---|---|
| 1 | Изменение конфигурации сохраняется в тот же `projectId` |
| 2 | Повтор идентичной конфигурации не создаёт запись |
| 3 | Пересчёт цены не создаёт `config_revision` и не меняет `config` |
| 4 | Старые `breakdown` неизменяемы |
| 5 | Конкурентное сохранение → 409, без потери данных |
| 6 | Заявка привязана к конкретной ревизии; чужая ревизия → 422 |
| 7 | Legacy-проекты и заявки читаются без миграции |
| 8 | `tsc`, `eslint`, `vitest` — PASS; golden не изменён |
| 9 | Production-данные не изменялись |
| 10 | `expectedRevisionId = null` не позволяет обойти concurrency |
| 11 | `GET` не раздувается массивом ревизий |
| 12 | `source` отсутствует в модели v1 |
| 13 | synthetic revision устойчив к `price_event`, replay, composition-transition и изменению `updatedAt`; меняется только при изменении конфигурации; первая физическая ревизия legacy = `revisionNumber = 1` |
| 14 | ошибки `PATCH` не раскрывают данные чужих проектов |
| 15 | публичная модель доступа v1 сохранена; OIDC/ownership-token не внедрялись |

---

## 10. Статус

> **[ИСТОРИЧЕСКОЕ СОСТОЯНИЕ — на момент Rev.4, до распоряжения владельца на реализацию.]** Текст ниже сохранён как baseline; фактическое состояние реализации — §11 «Статус реализации» (этапы A–F выполнены).

**Revision 4 плана готова к финальному аудиту владельцем.** Реализация не начиналась; код, API, схемы, данные, цены и правила не изменялись.

Закрыто: **OQ-1…OQ-9**. Открытых вопросов нет. ADR Rev.3 и план используют одну формулу synthetic revision. После распоряжения владельца — этап A.

---

## 11. Статус реализации (2026-11-17)

Реализация выполнена по отдельному распоряжению владельца. Спецификация Rev.4
не менялась; ниже — фактическое состояние.

| Этап | Результат | Основные файлы |
|---|---|---|
| A | DONE — optional-поля истории и `LeadPayload.revisionId`; `source` **не** добавлялся (OQ-4) | `src/lib/configurator/types.ts`, `src/lib/configurator/schema.ts` |
| B | DONE — `project-revisions.ts` (классификация, fingerprint, no-op, synthetic, `nextRevisionNumber`); `saveProjectRevision`, ревизия №1 в `saveProject`, `price_event` + no-op в `recalculateProject` | `src/lib/server/project-revisions.ts`, `src/lib/server/projects.ts` |
| C | DONE — `PATCH /api/projects/[id]`, `GET` + `currentRevision` (без `revisions[]`), безопасные ошибки, rate-limit 6/10 мин | `src/app/api/projects/[id]/route.ts` |
| D | DONE — `revisionId` в заявке: принадлежность проекту, `kind`, fallback на текущую физическую ревизию, `null` для legacy | `src/lib/server/leads.ts`, `src/app/api/leads/route.ts` |
| E | DONE — PATCH вместо POST при наличии проекта, `dirty`, `savedRevisionId`, 409 + «Загрузить актуальную версию», `revisionId` в форме заявки | `ConfiguratorStudio.tsx`, `LeadModal.tsx`, `LeadForm.tsx` |
| F | DONE — T-01…T-30 (см. §4), полный прогон 127 файлов / 1351 тест PASS (на момент этапа F; после аудитных исправлений финальный прогон приёмки — 1362, §11.2) | новые/расширенные тесты |

### 11.1 Отклонения и уточнения (в рамках модели D)

1. `POST /api/projects` дополнительно возвращает `revisionId`/`revisionNumber` (аддитивно, контракт не сломан) — клиенту нужен id ревизии №1 сразу после создания.
2. Для новой ревизии `reason` остаётся `"create"` (обязательное legacy-поле); тип записи задаёт `kind`. Новых значений `reason` не вводилось.
3. **[ИСПРАВЛЕНО после аудита F-01]** `saveProjectRevision` использует **существующий composition pin проекта** (`StoredProject.compositionVersionId`) для резолва, проверки покрытия и trace. Исторические ревизии не перезаписываются, pin проекта не подменяется текущим published-составом. Если pin стал `superseded`, сервис отклоняет сохранение (**422** `COMPOSITION_VERSION_INVALID`), а публичный API отдаёт безопасный **404** без деталей (F-13). Это утверждённое поведение **OQ-10 (APPROVED, CLOSED)**. Проекты без pin сохраняются без состава (как `POST` без явного `compositionVersionId`).
4. `GET` не отдаёт `revisions[]` (OQ-5), хотя пример ADR §10.2 его содержал; пример ADR синхронизирован.
5. `source` отсутствует в модели (OQ-4), несмотря на упоминание в раннем черновике этапа A.
6. PATCH-кейсы вынесены в новый `src/app/api/projects/[id]/route-revisions.test.ts`: существующий `route.test.ts` (CA-T-413, GET-snapshot) сохранён без изменений.
7. T-14 (replay заявки) — **N/A**: идемпотентности заявок в коде не существовало («существующий паттерн» в плане отсутствует); введение нового механизма выходило бы за scope. Поведение заявок не менялось.

8. **[F-02]** Порядок обработки PATCH: валидация исходной конфигурации → нормализация → fingerprint. Недопустимая толщина фасада (`mdf/18`) отклоняется (`422`), а не «исправляется» до 19.
9. **[F-04]** `requestFingerprint` config_revision — это `configFingerprint` (содержимое запроса исчерпывается конфигурацией); схема версии не менялась, replay проверен тестами.
10. **[F-07]** Логический no-op не создаёт событий и не меняет `updatedAt`/payload; физическая перезапись идентичного payload остаётся (INFO, storage не менялся).
11. **[F-08 → OQ-12 CLOSED]** Сравнение строк: `lineIds` (существующий `CalculationLine.id`) сохраняются в событии; сравниваются `id → amount` (порядок не важен), для legacy без `lineIds` — по суммам. Публичный `PriceLine` не менялся.
12. **[F-12]** Rate-limit PATCH перенесён до чтения тела (некорректные запросы тоже лимитируются).
13. **[F-13]** `PROJECT_UNSUPPORTED`/`PROJECT_QUARANTINED` и статус состава (`COMPOSITION_VERSION_UNKNOWN/INVALID/CORRUPT` на `inputs.composition`) отдаются как `404` без деталей; ошибки покрытия конфигурации остаются полезными.
14. **[F-14]** Поле `operationId` удалено из тела PATCH; единственный источник — заголовок `Idempotency-Key`.
15. **[F-15]** Replay возвращает текущее состояние проекта (консистентные `config`/`price`) и `revisionId` фактически применённой операции; повторная ревизия не создаётся.

16. **[OQ-10 — APPROVED, CLOSED]** `superseded` composition pin: fail-closed. PATCH отклоняется (сервис 422 `COMPOSITION_VERSION_INVALID`, API 404 без деталей), проект/история/pin не меняются; автоматического переприкрепления к новому published-составу нет. Ручное переприкрепление — вне v1.
17. **[OQ-11 — APPROVED, CLOSED]** `StoredProject.rulesSnapshotId` при новой config_revision не меняется; фактически использованный снимок правил фиксируется в `compositionTrace.rulesSnapshotId` ревизии; исторические trace неизменны. Различимость версий подтверждена тестом с двумя активными снимками.
18. **[OQ-12 — CLOSED]** Идентичность строк: существующий `CalculationLine.id` сохраняется в событии как additive `lineIds` (в порядке `breakdown.lines`). `commercialBreakdownEquals` сравнивает `id → amount` (порядок не важен, дубликаты id учитываются); для legacy-событий без `lineIds` — прежнее сравнение по суммам. Публичный `PriceLine`/`GET`/golden не менялись.

### 11.2 Фактические проверки

| Проверка | Результат |
|---|---|
| `npx tsc --noEmit` | PASS |
| `npx eslint .` | PASS |
| `npx vitest run` | PASS — 127 файлов / 1362 теста (на момент финальной приёмки Rev.4, 2026-11-17) |
| `npm run build` | PASS (первый запуск прерывается security-проверкой Next.js, повтор — успешно) |
| Браузер (CDP, изолированная копия SQLite) | create → rev1; edit → rev2 (тот же `projectId`, 210100 → 189100 ₽); повторное сохранение → no-op; заявка с `revisionId` = rev2; 409 → «Загрузить актуальную версию» → rev3 |
| API на живом сервере (копия SQLite) | параллельные PATCH → `[200, 409]`; legacy synthetic → PATCH создаёт ревизию №1; replay → `replay:true` без новой ревизии; тот же ключ с другим config → 409; `operationId` в теле → 422 |
| Production data | не изменялись (`projects.json` SHA-256 `0472da8a…`, 1 проект, 0 заявок) |
### 11.3 Решения по OQ-10…OQ-12 (APPROVED / CLOSED)

| ID | Вопрос | Решение владельца | Статус |
|---|---|---|---|
| **OQ-10** | Политика `superseded` composition pin | **APPROVED владельцем: вариант 1 (fail-closed).** Автоматическая замена запрещена; ручное переприкрепление — вне v1 | **CLOSED** |
| **OQ-11** | `rulesSnapshotId` при новой config_revision | **APPROVED владельцем.** Pin проекта не меняется; использованные правила — в `compositionTrace` ревизии; исторические trace неизменны | **CLOSED** |
| **OQ-12** | Идентичность строк в no-op | **CLOSED.** `lineIds` (существующий `CalculationLine.id`) в событии; сравнение id+amount; legacy — по суммам. Публичный контракт не менялся | **CLOSED** |

Дополнительное ограничение: многопроцессный запуск не поддерживается (F-05).

