# PROJECT LIFECYCLE & REVISION MANAGEMENT — ARCHITECTURE PROPOSAL

- **Revision:** 3
- **Дата:** 2026-11-17
- **Статус:** **APPROVED BY OWNER** (2026-11-17) · **IMPLEMENTED** (2026-11-17, по отдельному распоряжению)
- **Утверждено:** Q-1…Q-7, OQ-9 (см. §18); реализация выполнена по Rev.4 Implementation Plan
- **Тип:** архитектурное исследование и проект ADR
- **Scope:** кухонный калькулятор; модель проектов; конфигурационные ревизии; ценовая история; PriceSnapshot; заявки; API проектов; совместимость.
- **Вне scope:** UX-переработка, новые функции калькулятора, гардеробная, реализация.

**Маркировка:** `[ФАКТ]` — подтверждено кодом · `[УТВЕРЖДЕНО]` — решение владельца · `[ПРЕДЛОЖЕНО]` — проект решения · `[ASSUMPTION]` — допущение · `[NOT VERIFIED]` — не проверено · `[ТРЕБУЕТ РЕШЕНИЯ ВЛАДЕЛЬЦА]` — остаётся открытым.

**История решений:**

| Rev | Дата | Статус | Событие |
|---|---|---|---|
| 1 | 2026-11-17 | DRAFT | первичное исследование, варианты A/B/C |
| 2 | 2026-11-17 | DRAFT | разделение Configuration Revision / Price History Event |
| 3 | 2026-11-17 | DRAFT | Lead→Revision, Pricing-связи, legacy-классификация, storage |
| **3** | **2026-11-17** | **APPROVED** | **владелец утвердил Q-1…Q-7** (`APPROVED BY OWNER`) |
| **3** | **2026-11-17** | **APPROVED** | **OQ-9: synthetic ID = `synthetic:<projectId>@<configFingerprint>`** (`APPROVED BY OWNER`) |
| **3** | **2026-11-17** | **IMPLEMENTED** | **этапы A–F реализованы по Rev.4 Implementation Plan** (модель D, без новых сущностей) |
| **3** | **2026-11-17** | **ACCEPTED** | **OQ-10 (superseded pin — fail-closed), OQ-11 (rules pin), OQ-12 (идентичность строк) закрыты** (`APPROVED BY OWNER`) |

---

## 0. Изменения относительно Revision 1

| # | Что изменилось |
|---|---|
| C-1 | Введено **жёсткое разделение** двух типов событий: **Configuration Revision** (снимок конфигурации) и **Price History Event** (изменение коммерческого состояния). В Rev.1 оба типа жили в `priceHistory` без различимого дискриминатора — это признано архитектурным дефектом. |
| C-2 | Добавлен дискриминатор `kind: "config_revision" \| "price_event"` и правило: **ценовое событие никогда не создаёт и не меняет `revisionId`**. |
| C-3 | Введён монотонный `revisionNumber` (per project), выделяемый **внутри** атомарного updater-а; `computedAt` — метаданные, не источник порядка (Q-7). |
| C-4 | `expectedRevisionId` закреплён как механизм optimistic concurrency с атомарной проверкой (409). |
| C-5 | Формализована **synthetic legacy revision** — только в read-слое, **никогда не записывается**. |
| C-6 | Заявка: `revisionId` optional; сервер **сам** разрешает текущую ревизию, если клиент её не передал → каждая новая заявка с проектом всегда указывает на конкретную ревизию. |
| C-7 | Заполнены Q-1…Q-7; добавлен чек-лист противоречий (§21) и раздел атомарности/конкурентности (§13–§14). |
| C-8 | Зафиксировано: **изменений storage-слоя не требуется** — проект и его ревизии лежат в одном документе `projects.json`, запись которого уже транзакционна. |

### 0.1 Изменения Revision 3

| # | Что изменилось |
|---|---|
| D-1 | **Lead → Revision** зафиксирован окончательно: клиент фиксирует `revisionId` при открытии формы и передаёт его; сервер проверяет проект, принадлежность и `kind`; описано поведение при гонке «форма → отправка». |
| D-2 | **Pricing-семантика** уточнена: ревизия хранит неизменяемый `breakdown`; текущая цена проекта может отличаться; ручной пересчёт без изменения цены не создаёт событие. Добавлена матрица связей `revisionId ↔ priceVersion ↔ breakdown ↔ текущая цена`. |
| D-3 | **Legacy classification**: таблица `reason → kind` с явным списком подтверждённых значений и правилом «неизвестное не классифицируется автоматически». |
| D-4 | **Storage clarification**: подтверждено кодом — SQLite, `collection_state(collection PK, payload)`, `projects.json` — логический ключ, атомарность **одной коллекции**; `applyBatch` (много коллекций) — только bootstrap. |
| D-5 | Q-1…Q-7 зафиксированы; **утверждены владельцем 2026-11-17** (§18). |

---

## 1. Executive Summary

**Проблема.** Сейчас изменение сохранённой конфигурации приводит к появлению **нового проекта** с новым `projectId`: `POST /api/projects` умеет только создавать, эндпоинта обновления нет. История (`priceHistory`) хранит цену и версии, но **не хранит конфигурацию**, поэтому «какой была конфигурация в конкретной ревизии» восстановить нельзя. Дополнительно смешаны два разных по смыслу события: сохранение конфигурации и пересчёт цены.

**Предложение (Rev.3, черновик).** Вариант **D**:
- постоянный `projectId`;
- **Configuration Revision** — неизменяемый снимок конфигурации, создаётся при сохранении изменённой конфигурации;
- **Price History Event** — изменение коммерческого состояния без изменения конфигурации;
- оба типа физически хранятся в существующем `ProjectPriceHistory` с дискриминатором `kind` (новых коллекций и миграций нет);
- `PATCH /api/projects/[id]` + `expectedRevisionId` (409) + no-op при неизменной конфигурации;
- `lead.revisionId` optional, с серверным разрешением текущей ревизии;
- legacy-проекты читаются через **synthetic revision** (только чтение).

**Цена решения:** один новый endpoint, три optional-поля в истории, одно optional-поле в заявке. Storage, Engine, формулы, цены и правила не меняются.

---

## 2. AS IS — текущее состояние

### 2.1 Сохранение проекта
```
ConfiguratorStudio.saveProject()
  → POST /api/projects (Idempotency-Key)
    → findCreateReplay()            — replay по operationId
    → resolveCalculationInputs()    — DataResolver (pins, priceSnapshot, rules)
    → calculatePriceFromInputs()    — Engine + display adapter
    → updateCollection("projects.json", items => [...items, NEW project])
```
`[ФАКТ]` `ConfiguratorStudio.tsx:321–390`; `projects.ts:283–509`; `api/projects/route.ts:1–120`.

### 2.2 Изменение конфигурации
`updateConfig` сбрасывает `savedProjectId = null` и удаляет `?project=` из URL; следующее сохранение — **новый проект**.
`[ФАКТ]` `ConfiguratorStudio.tsx:309–327`.

> **[AS-IS BASELINE — историческое состояние до реализации Rev.4, не действующее требование.]**
> Поведение «`updateConfig` обнуляет `savedProjectId`» описывает состояние **до** реализации Implementation Plan Rev.4. Утверждённым и реализованным поведением Rev.4 (этап E, распоряжение владельца; план §11, этап E — DONE) является **сохранение** прежнего `savedProjectId` при изменении конфигурации (обновление существующего проекта через `PATCH`, а не создание нового). Действующий источник — Implementation Plan Rev.4 §11; настоящий раздел сохранён как исторический baseline (решение по UX-A1, 2026-11-17).

### 2.3 Открытие проекта
`GET /api/projects/[id]` → `getProject(id)` → `StoredProject` целиком.
`[ФАКТ]` `api/projects/[id]/route.ts:8`; `projects.ts:965`.

### 2.4 Пересчёт цены
`recalculateProject()` → новый `priceHistory`-event + обновление `price/priceVersion/updatedAt`; `config` не меняется; CAS по `calcVersion`/`priceVersion`/`compositionVersionId`.
`[ФАКТ]` `projects.ts:505–700` (проверки `:640–690`).

### 2.5 Заявка
`POST /api/leads` → `createLead()`; при `projectId` сервер проверяет существование проекта (`getProject`).
`[ФАКТ]` `leads.ts:29–95`; `leadPayloadSchema.projectId` — `configurator/schema.ts`.

### 2.6 Storage
Один адаптер (`getStorage()`); production — SQLite; `updateCollection` → `BEGIN IMMEDIATE … COMMIT/ROLLBACK`.
`[ФАКТ]` `store.ts:30–37`; `storage/sqlite-storage.ts:171,225,247`.

---

## 3. Подтверждённые факты (перепроверено для Rev.3)

| # | Факт | Файл / строка |
|---|---|---|
| F-1 | `StoredProject`: `id, config, schemaVersion?, calcVersion?, priceVersion?, compositionVersionId?, rulesSnapshotId?, pins?, priceHistory?, price, createdAt, updatedAt` | `configurator/types.ts` (`StoredProject`) |
| F-2 | `ProjectPriceHistory`: `id, projectId, operationId, reason, from/toPriceVersionId, schemaVersion, calcVersion, oldPrice, newPrice, delta, breakdown, breakdownVersion, compositionVersionId?, compositionTrace?, requestFingerprint(+Version), computedAt` — **поля `config` и дискуиминатора нет** | `configurator/types.ts` (`ProjectPriceHistory`) |
| F-3 | `saveProject` только **добавляет** проект в коллекцию | `projects.ts:450–509` |
| F-4 | Идемпотентность создания: `operationId` + `requestFingerprint`; расхождение → `409 IDEMPOTENCY_CONFLICT` | `projects.ts:226–244, 265–290` |
| F-5 | `updateConfig` обнуляет `savedProjectId` | `ConfiguratorStudio.tsx:309–327` (**AS-IS baseline до Rev.4**; действующее поведение Rev.4 — сохранение `savedProjectId`, см. §2.2 и Implementation Plan Rev.4 §11, этап E) |
| F-6 | API: `POST /api/projects`, `GET /api/projects/[id]`; **PATCH/PUT отсутствуют** | `api/projects/route.ts`, `api/projects/[id]/route.ts:8` |
| F-7 | Пересчёт создаёт событие `reason: "manual_recalc"`, `config` не меняет | `projects.ts:679–720` |
| F-8 | CAS пересчёта: `expectedProjectCalcVersion`, `expectedSourcePriceVersion`, `COMPOSITION_PIN_CHANGED` | `projects.ts:640–690` |
| F-9 | `projectFromHistoryEvent` восстанавливает цену/версии из события, но не `config` | `projects.ts:171–195` |
| F-10 | `applyProjectPriceHistory` не вызывается в production | `projects.ts:724` |
| F-11 | Заявка проверяет существование проекта на сервере | `leads.ts:40–55` |
| F-12 | `updateCollection` атомарен в пределах коллекции | `sqlite-storage.ts:171,225,247` |
| F-13 | Проект и его история — **один документ** `projects.json` (одна запись коллекции) | `projects.ts:450–509`, `store.ts` |
| F-14 | Legacy-поля optional, чтение fail-closed по `storedProjectSchema` | `configurator/schema.ts`, `projects.ts:965–995` |

**Расхождений с Revision 1 и 2 не обнаружено.** Уточнение: `reason` уже содержит `"create" | "manual_recalc"`, что позволяет вывести `kind` без изменения семантики старых записей (§6.3).

---

## 4. Проблемы текущей модели

| # | Проблема | Следствие |
|---|---|---|
| P-1 | Изменение конфигурации → новый `projectId` | «одна работа» = несколько проектов |
| P-2 | История не хранит конфигурацию | ревизию нельзя восстановить |
| P-3 | Заявка ссылается только на проект | после изменения проекта заявка указывает на другую конфигурацию |
| P-4 | Нет endpoint обновления | нет способа сохранить изменение в тот же проект |
| P-5 | `savedProjectId` — только клиентское состояние | перезагрузка/вкладка теряет связь |
| P-6 | Смешение ценовых и конфигурационных событий | невозможно отличить «что изменилось»: состав или цена |

---

## 5. Ключевая семантика: два разных типа событий (Rev.3)

### 5.1 Configuration Revision (конфигурационная ревизия)
Создаётся **только** при успешном сохранении **изменённой** конфигурации проекта.

| Поле | Назначение |
|---|---|
| `id` | идентификатор ревизии (`ProjectPriceHistory.id`) |
| `revisionNumber` | монотонный номер внутри проекта (1,2,3…) `[ПРЕДЛОЖЕНО]` |
| `config` | **полный неизменяемый снимок** `FurnitureConfig` |
| `configFingerprint` | fingerprint канонического config `[ПРЕДЛОЖЕНО]` |
| `computedAt` | дата создания (метаданные) |
| `source` | `"user" \| "import" \| "migration"` `[ПРЕДЛОЖЕНО]` |
| `breakdown`, `toPriceVersionId`, `compositionVersionId?`, `compositionTrace?` | ценовое состояние, соответствующее этой конфигурации |

### 5.2 Price History Event (ценовое событие)
Отражает изменение коммерческого состояния **без** изменения конфигурации: пересчёт, изменение `priceVersion`, изменение `breakdown`.

| Поле | Назначение |
|---|---|
| `id` | идентификатор события |
| `kind: "price_event"` | дискриминатор |
| `breakdown`, `from/toPriceVersionId`, `oldPrice`, `newPrice`, `delta` | новое коммерческое состояние |
| `revisionNumber` | **отсутствует** (или `null`) |
| `config` / `configFingerprint` | **отсутствуют** |

### 5.3 Дискриминатор
`[ПРЕДЛОЖЕНО]` Добавить в `ProjectPriceHistory` optional `kind`:

```ts
kind?: "config_revision" | "price_event";
```

**Правило вывода для legacy-записей (без миграции):**
```
kind = reason === "create" || (reason === "manual_recalc" && config !== undefined)
         ? "config_revision"
         : "price_event"
```
`[ФАКТ]` `reason` уже существует и имеет **ровно два** значения (`configurator/types.ts:489`): `"create" | "manual_recalc"`, вызовы — `projects.ts:484` и `:702`.

**Таблица классификации legacy-событий `[ПОДТВЕРЖДЕНО КОДОМ]`:**

| `reason` | Наличие `config` | `kind` | Смысл |
|---|---|---|---|
| `"create"` | — (не хранится) | `"config_revision"` | первая ревизия проекта, создана вместе с проектом |
| `"manual_recalc"` | — (не хранится) | `"price_event"` | пересчёт цены; конфигурация не менялась (F-7) |
| **любое иное / отсутствует** | — | **`"unknown"`** | **не классифицируется автоматически** |

**Правило для неизвестных значений:**
1. событие получает `kind = "unknown"` **только в read-слое** (поле не записывается);
2. такое событие **не считается** конфигурационной ревизией и **не участвует** в выборе актуальной ревизии;
3. если у проекта **все** события `unknown` → используется synthetic revision (§15.1);
4. исторические данные **не изменяются**, миграция не выполняется;
5. `PATCH` с `expectedRevisionId` неизвестного события → `409 REVISION_CONFLICT`.

`[ASSUMPTION]` Третье значение `reason` не может появиться без изменения типа; правило введено на случай legacy-записей из внешних источников.

### 5.4 Неразрывные инварианты семантики

| IN-1 | Ценовое событие **не создаёт** конфигурационную ревизию |
| IN-2 | Ценовое событие **не меняет** `revisionId`, `revisionNumber`, `config` |
| IN-3 | Конфигурационная ревизия **не перезаписывает** предыдущие |
| IN-4 | «Актуальная ревизия» = последняя запись с `kind === "config_revision"` по `revisionNumber` |
| IN-5 | `revisionNumber` уникален в пределах проекта |

---

## 6. Варианты

### Вариант A. Один `projectId`, перезапись конфигурации
Перезапись `config`/`price`, истории конфигураций нет.
**Отклонён:** нарушает «нельзя незаметно изменять историческую конфигурацию»; заявка теряет привязку.

### Вариант B. Один `projectId`, отдельная сущность Revision
Полноценные ревизии отдельной коллекцией/таблицей.
**Плюсы:** чистое разделение. **Минусы:** новая коллекция, транзакция на две коллекции (атомарность сложнее), миграция чтения.

### Вариант C. Новый `projectId` на каждую ревизию (текущее)
**Минусы:** дубли, «логический проект» размывается, история фрагментирована.

### Вариант D (рекомендуемый). Ревизии на существующем `ProjectPriceHistory`
Новых коллекций нет; проект и ревизии — один документ → **атомарность уже обеспечена** (F-13, F-12); legacy классифицируется через `reason` (F-2); миграция не требуется.

| Критерий | A | B | C | **D** |
|---|---|---|---|---|
| Стабильный `projectId` | ✅ | ✅ | ❌ | ✅ |
| История конфигураций | ❌ | ✅ | ✅ (как проекты) | ✅ |
| Разделение конфигурации и цены | ❌ | ✅ | ❌ | ✅ (`kind`) |
| Новые коллекции | 0 | 1 | 0 | **0** |
| Атомарность «проект+ревизия» | ⚠️ | ⚠️ (2 коллекции) | ✅ | **✅ (1 документ)** |
| Массовая миграция | нужна | нужна | нет | **нет** |
| Совместимость legacy | ❌ | ⚠️ | ✅ | **✅** |

---

## 7. Сценарии

| Сценарий | D |
|---|---|
| Открыл, ничего не изменил, сохранил | **no-op**: `200`, ревизия не создаётся, возвращается текущий `revisionId` |
| Изменил и сохранил | новая `config_revision` |
| Изменил и сразу оформил заявку | `revisionId` фиксируется на новой ревизии |
| Изменил, закрыл вкладку, вернулся | локальный черновик; новая ревизия при сохранении |
| Два окна меняют один проект | второе сохранение → **409** (`expectedRevisionId` устарел) |
| Цены изменились между открытием и сохранением | цена пересчитывается при сохранении и фиксируется в ревизии; `config` не меняется |
| Открыт проект старой версии | synthetic legacy revision (чтение) |
| Заявка на старую ревизию, затем проект изменён | заявка остаётся на своей ревизии |

---

## 8. TO BE — модель `[ПРЕДЛОЖЕНО]`

1. **Логический проект** — `StoredProject`, `id` неизменен.
2. **Конфигурационная ревизия** — запись `priceHistory` с `kind:"config_revision"`, `config`, `configFingerprint`, `revisionNumber`.
3. **Ценовое событие** — запись `priceHistory` с `kind:"price_event"`, без `config`.
4. **Актуальная ревизия** — максимальный `revisionNumber` среди `config_revision`.
5. **Черновик** — локальный (существующий механизм браузера).
6. `StoredProject.config` — **зеркало** актуальной ревизии (для быстрого чтения и обратной совместимости).

---

## 9. ERD (Mermaid)

```mermaid
erDiagram
    PROJECT ||--o{ EVENT : "priceHistory[]"
    PROJECT ||--o{ LEAD : "получает"
    EVENT ||--o{ LEAD : "revisionId (только config_revision)"

    PROJECT {
        string id PK "стабильный projectId"
        json config "зеркало актуальной ревизии"
        json price "текущий PriceBreakdown"
        string priceVersion
        string rulesSnapshotId
        json pins
        int schemaVersion
        string calcVersion
        datetime createdAt
        datetime updatedAt
    }

    EVENT {
        string id PK "Revisions + PriceHistory"
        string projectId FK
        string kind "config_revision | price_event | unknown (NEW)"
        int revisionNumber "NEW, только config_revision"
        json config "NEW, только config_revision"
        string configFingerprint "NEW, только config_revision"
        string source "NEW: user|import|migration"
        string reason "EXISTING: create|manual_recalc"
        json breakdown "EXISTING"
        string fromPriceVersionId "EXISTING"
        string toPriceVersionId "EXISTING"
        string compositionVersionId "EXISTING optional"
        json compositionTrace "EXISTING optional (E4)"
        string operationId "EXISTING"
        string requestFingerprint "EXISTING"
        datetime computedAt "EXISTING"
    }

    LEAD {
        string id PK
        string projectId FK "optional"
        string revisionId FK "NEW optional"
        json customer
        json config "legacy snapshot"
        json price
        datetime createdAt
    }
```

**Существующие поля:** всё, что помечено `EXISTING`.
**Предлагаемые:** `kind`, `revisionNumber`, `config`, `configFingerprint`, `source`, `LEAD.revisionId`.
**Требует решения владельца:** `source`; необходимость `seq` при наличии `revisionNumber` (дублируют друг друга — `revisionNumber` достаточно).

---

## 10. API-контракты `[ПРЕДЛОЖЕНО]`

### 10.1 `POST /api/projects` (существующий, контракт не меняется)
Создаёт проект + **первую конфигурационную ревизию** (`revisionNumber = 1`, `kind = "config_revision"`, `config` = сохраняемая конфигурация).
Идемпотентность: `Idempotency-Key` + `requestFingerprint` (как сейчас, F-4).

### 10.2 `GET /api/projects/[id]` (существующий, аддитивно)
```json
{
  "ok": true,
  "project": { "...StoredProject" },
  "currentRevision": {
    "id": "...", "revisionNumber": 3,
    "kind": "config_revision", "computedAt": "...",
    "synthetic": false, "configFingerprint": "..."
  }
}
```
Legacy: `currentRevision.synthetic = true`, `revisionNumber = 0`, `id = "synthetic:<projectId>@<configFingerprint>"` (OQ-9).

**[OQ-5, APPROVED] Полный массив `revisions[]` в `GET` не возвращается** — только
`currentRevision` (id, номер, kind, computedAt, fingerprint): этого достаточно
для `PATCH` и привязки заявки.

### 10.3 `PATCH /api/projects/[id]` `[НОВЫЙ]`

| Поле | Значение |
|---|---|
| **Назначение** | сохранить изменённую конфигурацию как новую `config_revision` |
| **Вход** | `{ config, expectedRevisionId: string \| null, operationId?: string }` + `Idempotency-Key` |
| **Проверки** | проект существует (**404**); `expectedRevisionId` = текущий (**409 `REVISION_CONFLICT`**); `configFingerprint` ≠ текущего (**200 no-op**, `revisionId` текущий); валидация конфигурации (**422**); расчёт (**422**) |
| **Действие** | DataResolver → Engine вне транзакции; затем **одна** `updateCollection`: новая ревизия + обновление проекта |
| **Ответ** | `{ ok, projectId, revisionId, revisionNumber, price, replay }` |
| **Ошибки** | 404 · 409 (`REVISION_CONFLICT`, `IDEMPOTENCY_CONFLICT`) · 422 · 429 |
| **Доступ** | публичный, как `POST`; rate-limit; capability-`projectId` `[ASSUMPTION]` |
| **Атомарность** | одна коллекция, одна транзакция (F-12, F-13) |

### 10.4 `GET /api/projects/[id]/revisions` `[ОПЦИОНАЛЬНО, вне scope]`
Список ревизий без тяжёлых `breakdown`; используется будущим Inspector (Q-6).

### 10.5 `POST /api/leads` (аддитивно)
```json
{ "projectId": "abc12345", "revisionId": "uuid-or-null", "customer": {...}, "config": {...} }
```
- `projectId` (уже есть) — проверка существования;
- `revisionId` (новое, optional): если передан — должен существовать, принадлежать `projectId` и иметь `kind:"config_revision"` → иначе **422**;
- если **не** передан — сервер сам подставляет текущую ревизию (или `null` для legacy-проекта без ревизий);
- legacy-заявки без поля читаются как раньше.

#### 10.5.1 Поток для нового клиента (с фиксацией ревизии)

```
1. Открытие формы заявки
   client: revisionId = currentRevision.id   (получен из GET /api/projects/[id])
2. Отправка
   POST /api/leads { projectId, revisionId, customer, ... }
3. Сервер:
   a) проект существует?                    → иначе 404/422
   b) revisionId принадлежит projectId?     → иначе 422
   c) kind === "config_revision"?           → иначе 422
   d) запись lead.revisionId = revisionId
4. Ответ: { ok, leadId, projectId, revisionId }
```

**Инвариант:** `lead.revisionId` устанавливается **только** из проверенной ревизии; последующее изменение проекта связь уже созданной заявки не меняет.

#### 10.5.2 Поток для старого клиента (без `revisionId`)

```
1. POST /api/leads { projectId, customer, ... }   (без revisionId)
2. Сервер:
   a) проект существует?
   b) currentRevision = последняя config_revision
   c) если найдена → lead.revisionId = currentRevision.id
      иначе (legacy-проект без физических ревизий) → lead.revisionId = null
3. Ответ: { ok, leadId, projectId, revisionId: <записанное или null> }
```

#### 10.5.3 Гонка «форма открыта → ревизия сменилась»

| Ситуация | Поведение |
|---|---|
| Клиент передал `revisionId` (новый клиент), проект успел измениться | Заявка привязывается к **переданной** ревизии. Сервер не подменяет её текущей. Владелец видит именно ту конфигурацию, по которой оформлена заявка |
| Ревизия удалена/не существует | **422** (не подставлять текущую молча) |
| Ревизия принадлежит другому проекту | **422** |
| Клиент не передал `revisionId` (старый клиент) | Привязка к ревизии, актуальной **на момент создания заявки** (документированный fallback) |
| Проект legacy без физических ревизий | `revisionId = null`, заявка валидна |

`[ПРЕДЛОЖЕНО]` Клиент обязан отправлять `revisionId`, если он был получен при открытии формы; отсутствие допустимо только для legacy-клиентов.

---

## 11. Атомарность

| Операция | Граница | Доказательство |
|---|---|---|
| Создание проекта + ревизия 1 | один `updateCollection("projects.json")` | F-12, F-13 |
| `PATCH` = ревизия + обновление проекта | один `updateCollection` (обе записи в одном документе) | F-13 |
| Пересчёт цены | один `updateCollection` | F-7, F-12 |
| Заявка + `projectId` | две коллекции: проверка `projects` → запись `leads` | F-11 |

**Заявка не атомарна с проектом.** Последствие: между проверкой и записью проект может исчезнуть (проекты не удаляются `[ФАКТ: delete-операции нет]`) → риск `[ASSUMPTION: теоретический]`. Минимальное ужесточение (если потребуется): при создании заявки читать проект в том же процессе и не полагаться на кэш; удаление проектов в модели отсутствует → реального окна нет.

**Storage — подтверждено кодом `[ФАКТ]`:**

| Свойство | Факт |
|---|---|
| Production backend | SQLite (`resolveStorageKind`: production допускает только `sqlite`) |
| Физическая схема | `collection_state(collection TEXT PRIMARY KEY, payload TEXT NOT NULL, updated_at TEXT NOT NULL)`; **одна строка на коллекцию**, `payload` = JSON всего массива |
| `projects.json` | **логический ключ коллекции** (значение поля `collection`), не файл на диске в SQLite-режиме |
| Обычная запись (`update()` → `writeCollection`) | `BEGIN IMMEDIATE` → `INSERT OR REPLACE` одной строки → `COMMIT`; ошибка → `ROLLBACK` |
| Гарантия | **атомарность в пределах одной коллекции**: проект и все его `priceHistory`-события лежат в одной строке `payload` → запись целиком либо не записывается вовсе |
| `applyBatch` (несколько коллекций) | отдельная транзакция, используется **только bootstrap**; в жизненном цикле проекта не участвует |
| Межколлекционная транзакционность | **не подтверждена и не используется** для проекта+заявки |

**Следствие:** `PATCH` (ревизия + обновление проекта) атомарен без изменений storage-слоя. Заявка и проект — разные коллекции, единой транзакции нет (см. §14).

**Нельзя допустить (проверки в updater-е):**
- проект обновлён без ревизии → запрещено конструкцией (обе записи в одном `return`);
- ревизия без проекта → невозможно;
- частично записанный снимок → `ROLLBACK`;
- заявка на несуществующую ревизию → проверка в `POST /api/leads` (422).

---

## 12. Конкурентность

| Механизм | Правило |
|---|---|
| `expectedRevisionId` | сравнивается **внутри** atomic updater с текущим `revisionNumber`/`id` последней `config_revision`; расхождение → `409 REVISION_CONFLICT` |
| Выделение `revisionNumber` | `max(revisionNumber) + 1` **внутри** того же updater → дубли невозможны |
| Двойное сохранение | `Idempotency-Key` + `requestFingerprint`: повтор → replay; иное содержимое → 409 |
| No-op сохранение | `configFingerprint === current.configFingerprint` → `200`, ревизия не создаётся |
| Две вкладки | вторая получает 409 и в ответе актуальный `revisionId` |

**Свойство:** конфликт обнаруживается до записи; частичных состояний нет.

---

## 13. Pricing и Snapshot lifecycle

| Вопрос | Ответ |
|---|---|
| Источник конфигурации для расчёта | `config` из тела запроса (`POST`/`PATCH`) — валидируется и сохраняется как ревизия |
| Как фиксируется цена ревизии | `breakdown` (PriceBreakdown) + `toPriceVersionId` записываются **в ту же** запись-ревизию |
| Соотношение `revisionId` ↔ `priceVersion` ↔ snapshot | `revisionId` — идентификатор конфигурации; `toPriceVersionId` — версия прайса; `breakdown` — фактический результат Engine для пары (config, snapshot) |
| Изменение цен | не трогает `config`, геометрию, `pins`; при следующем сохранении/пересчёте создаётся новая запись (ревизия только если изменился config) |
| Старый коммерческий снимок | остаётся в своей ревизии/ценовом событии; не перезаписывается |
| Пересчёт старого проекта | `manual_recalc` → **price_event**; `config` не меняется (F-7) |
| Исключение изменения конфигурации при пересчёте | пересчёт не принимает `config` и не пишет его |

#### 13.1 Точные связи `revisionId` ↔ `priceVersion` ↔ `breakdown` ↔ текущая цена

```
ConfigurationRevision (kind = "config_revision")
├── id                → revisionId (неизменяем)
├── revisionNumber    → порядок (неизменяем)
├── config            → снимок конфигурации (неизменяем)
├── configFingerprint → хеш конфигурации (неизменяем)
├── breakdown         → ЦЕНА НА МОМЕНТ РЕВИЗИИ (неизменяема)
└── toPriceVersionId  → ВЕРСИЯ ПРАЙСА ЭТОЙ РЕВИЗИИ (неизменяема)

PriceEvent (kind = "price_event")
├── breakdown         → новое коммерческое состояние
├── from/toPriceVersionId
└── config / revisionNumber → ОТСУТСТВУЮТ

StoredProject
├── config            → зеркало config актуальной ревизии (не меняется от цен)
├── price             → ТЕКУЩАЯ цена (последнее событие: ревизия или price_event)
├── priceVersion      → текущая версия прайса
└── priceHistory[]    → все ревизии и ценовые события
```

**Ключевое следствие:** `StoredProject.price` может **отличаться** от `breakdown` актуальной конфигурационной ревизии — если после неё было ценовое событие (пересчёт при новых ценах). Это нормальное состояние, а не рассинхронизация.

| Вопрос | Ответ |
|---|---|
| Цена на момент конфигурации | `revision.breakdown` (неизменяема) |
| Текущая цена проекта | `StoredProject.price` = `breakdown` последнего события |
| Версия прайса ревизии | `revision.toPriceVersionId` |
| Версия прайса текущая | `StoredProject.priceVersion` |
| Может ли изменяться `revision.breakdown`? | **нет** (IN-3) |
| Может ли текущая цена отличаться от цены ревизии? | **да**, после `price_event` |
| Создаёт ли пересчёт ревизию? | **нет** (IN-1) |
| Создаёт ли пересчёт событие, если цена не изменилась? | **нет** (см. ниже) |

**Правило no-op для ценового события `[УТВЕРЖДЕНО — Q-3]`:** no-op определяется сравнением **полного коммерческого `breakdown`**, а не только `total`.
Сравниваются: `total`, `baseCost`, `bodyCost`, `frontsCost`, `fittingsCost`, `optionsCost`, `complexityFactor`, `subtotal`, `discount`, `minOrderApplied`, `promo` и постатейный состав `lines` (id + amount + числовые поля строки); плюс `toPriceVersionId`.
Если всё совпадает — **событие не создаётся**.
**Технические метаданные** (`computedAt`, `requestFingerprint`, `operationId`, `breakdownVersion`, служебные поля trace), не влияющие на коммерческий результат, **не являются основанием** для создания события.

`[OQ-12 — CLOSED]` Идентификаторы строк — существующий `CalculationLine.id` расчётного
breakdown; они сохраняются в событии как additive `lineIds` (в порядке
`breakdown.lines`) и сравниваются вместе с суммами. Для исторических событий без
`lineIds` действует совместимое сравнение по суммам. Публичный `PriceLine` не менялся.

**Утверждённые принципы сохраняются:** автопересчёт не меняет `StoredProject.config`, геометрию, reference pins и исторические конфигурации; PriceSnapshot остаётся достоверным для соответствующего состояния.

---

## 14. Lead lifecycle

1. Заявка из калькулятора: `projectId` обязателен (реализовано), `revisionId` — optional.
2. Сервер: проект существует → если `revisionId` передан, он должен быть `config_revision` этого проекта → иначе 422.
3. Если `revisionId` не передан — подставляется текущая ревизия (или `null`, если ревизий нет — legacy).
4. Legacy-заявки без `projectId`/`revisionId` читаются без изменений.
5. Изменение проекта после заявки не меняет `lead.revisionId` → владелец видит ту конфигурацию, по которой оформлена заявка.

---

## 15. Legacy и совместимость

### 15.1 Synthetic legacy revision (только чтение)
```
currentRevision =
  последняя запись с kind === "config_revision"
  ?? {
       id: `synthetic:${project.id}@${configFingerprint(project.config)}`,
       revisionNumber: 0,
       kind: "config_revision",
       synthetic: true,
       config: project.config,
       configFingerprint: configFingerprint(project.config),
       breakdown: project.price,
       toPriceVersionId: project.priceVersion ?? null,
       computedAt: project.updatedAt   // только метаданные, не идентичность
     }
```
- **не записывается** при чтении (IN-6);
- помечена `synthetic: true` и **не может** быть целью `PATCH` (`expectedRevisionId` = `synthetic:…` → 409/422);
- при первом изменении создаётся физическая ревизия с `revisionNumber = 1`.

**[УТВЕРЖДЕНО — OQ-9]** Идентификатор synthetic revision зависит **только от конфигурации**:
`synthetic:<projectId>@<configFingerprint>`, где `configFingerprint` вычисляется по алгоритму §5.3
(валидация → нормализация сохраняемых полей → `canonicalJson` → SHA-256).

| Событие | Меняет конфигурацию | Меняет synthetic ID |
|---|---|---|
| пересчёт цены (`manual_recalc`) | нет | **нет** |
| запись `price_event` | нет | **нет** |
| replay из истории (`projectFromHistoryEvent`) | нет | **нет** |
| `composition-transition` (admin) | нет | **нет** |
| изменение `updatedAt` | нет | **нет** |
| изменение конфигурации | да | **да** |

Причина: `updatedAt` меняется при коммерческих операциях (`projects.ts:727`, `:910`, `:263`,
`composition-transition.ts:150`), поэтому он **не может** служить источником идентичности
synthetic revision — иначе клиент получал бы ложный `409` после любого пересчёта.

### 15.2 Классификация legacy-событий
`kind` не хранится у старых записей → выводится из `reason` (§5.3). Миграция не требуется.

### 15.3 JSON ↔ SQLite
Не объединяются. `projectId` в JSON-наборе недоступен активному SQLite-стору — как и сейчас; перенос — отдельное решение владельца.

### 15.4 Заявки
`revisionId` optional → старые заявки валидны; новые без `revisionId` получают текущую ревизию.

---

## 16. План перехода (не выполнять)

| Шаг | Действие | Миграция |
|---|---|---|
| S1 | Типы: `kind?`, `revisionNumber?`, `config?`, `configFingerprint?`, `source?` в `ProjectPriceHistory` (optional) + `lead.revisionId?` | нет |
| S2 | Read-слой: классификация `kind` по `reason`, synthetic revision | нет |
| S3 | Сервис `createConfigurationRevision(project, config, …)` — чистая функция в updater-е | нет |
| S4 | `PATCH /api/projects/[id]` c `expectedRevisionId` и no-op | нет |
| S5 | Клиент: при изменении сохранённого проекта — `PATCH` вместо `POST` | нет |
| S6 | `POST /api/leads`: приём и проверка `revisionId`, подстановка текущей | нет |
| S7 | Тесты: ревизии, 409, no-op, legacy, заявки | нет |
| S8 | Постепенное включение (feature-flag поведения клиента) | нет |

Ни один шаг не выполняется в этом проходе.

---

## 17. Риски

| # | Риск | Митигация |
|---|---|---|
| R-1 | Рост документа `projects.json` (config ~2–4 КБ на ревизию) | Q-4: без лимита в v1; измерение после эксплуатации; архивация — отдельно |
| R-2 | Семантическое расширение `priceHistory` | `kind` + документация; legacy выводится по `reason` |
| R-3 | Конфликт вкладок | `expectedRevisionId` → 409 |
| R-4 | Двойной клик | `Idempotency-Key` + fingerprint no-op |
| R-5 | Legacy-проект без ревизий | synthetic revision на чтении |
| R-6 | `synthetic` как цель `PATCH` | явный отказ (409/422) |

---

## 18. Q-1 … Q-7 — УТВЕРЖДЕНО ВЛАДЕЛЬЦЕМ (2026-11-17)

> Ниже зафиксированы **утверждённые** решения. Изменение возможно только новым решением владельца.

| # | Вопрос | Решение (APPROVED) | Обоснование |
|---|---|---|---|
| **Q-1** | Модель проекта | **D — минимальная модель ревизий на основе существующего `ProjectPriceHistory`** | стабильный id, разделение config/price, 0 новых коллекций, 0 миграций (§6) |
| **Q-2** | Когда создаётся ревизия | Новая `config_revision` создаётся при сохранении **изменённой** конфигурации проекта. Изменение = `configFingerprint` ≠ текущего. Повтор идентичной конфигурации → `200 no-op` без ревизии. Неуспешное сохранение (422/409) ревизию не создаёт | исключение дублей, F-4 |
| **Q-3** | Ручной пересчёт | Создаёт отдельное `price_event`, **не создавая** конфигурационную ревизию. No-op — по **полному коммерческому `breakdown`**, а не только `total`; изменения технических метаданных событие не создают. CAS сохраняется | IN-1, F-7, F-8, §13.1 |
| **Q-4** | Лимит ревизий | Искусственный лимит в v1 **отсутствует**; удаление истории запрещено. Оценка роста и архивация — отдельное решение | история не должна теряться |
| **Q-5** | Привязка заявки | Новый клиент фиксирует `revisionId` при открытии формы и передаёт его; сервер проверяет проект, принадлежность и `kind`. Старые клиенты — fallback на текущую ревизию. Legacy-проект без физической ревизии — `revisionId = null` | однозначность заявки, §10.5 |
| **Q-6** | Inspector | UI истории ревизий **вне текущего scope**; модель допускает показ позже без изменения данных | не расширять scope |
| **Q-7** | Порядок ревизий | **`revisionNumber`** — монотонный, per project, внутри atomic updater; **отдельный `seq` не вводится**. `computedAt` — метаданные | уникальность и конкуренция |

**Утверждение:** Q-1…Q-7 утверждены владельцем **2026-11-17**. Зафиксированные ранее открытые подвопросы закрыты: критерий no-op — полный `breakdown` (Q-3); `seq` не вводится (Q-7); ответ на вопрос о политике роста/архивации — отдельное будущее решение, текущая модель лимита не имеет (Q-4).

---

### 18.1 OQ-9 — РЕШЕНО ВЛАДЕЛЬЦЕМ (2026-11-17)

| Аспект | Решение |
|---|---|
| Формула | `synthetic:<projectId>@<configFingerprint>` (прежняя формула на основе `updatedAt` отменена) |
| Смысл | synthetic revision идентифицирует **состояние конфигурации** legacy-проекта |
| `configFingerprint` | валидация → нормализация сохраняемых полей → `canonicalJson` → SHA-256 (§5.3) |
| Цена/`price_event`/replay/composition-transition/`updatedAt` | **не меняют** synthetic ID |
| Изменение конфигурации | **меняет** synthetic ID |
| Первое физическое сохранение legacy | создаёт `config_revision` с `revisionNumber = 1` |
| Новые сущности/таблицы/миграции | **не вводятся** |

---

## 19. Что требует изменения сверх текущей модели

| # | Требование | Минимальное изменение |
|---|---|---|
| N-1 | Различать ревизии и ценовые события | optional `kind` в `ProjectPriceHistory` |
| N-2 | Хранить конфигурацию ревизии | optional `config` + `configFingerprint` |
| N-3 | Монотонный порядок | optional `revisionNumber` |
| N-4 | Обновление проекта | новый `PATCH /api/projects/[id]` |
| N-5 | Связь заявки с ревизией | optional `revisionId` в `LeadPayload` |

Storage, Engine, формулы, цены, правила, схема `FurnitureConfig` — **без изменений**.

---

## 20. Чек-лист противоречий (§11 mandate)

| # | Проверка | Статус |
|---|---|---|
| 1 | Конфигурационная ревизия не создаётся при обычном пересчёте цены | ✅ IN-1 |
| 2 | Изменение цены не меняет `revisionId` | ✅ IN-2 |
| 3 | Изменение конфигурации не перезаписывает старые ревизии | ✅ IN-3 |
| 4 | Заявка сохраняет связь с конкретной ревизией | ✅ §14 |
| 5 | Synthetic legacy revision не записывается при чтении | ✅ IN-6 (§15.1) |
| 6 | `revisionNumber` уникален в пределах проекта | ✅ §12 |
| 7 | `expectedRevisionId` проверяется атомарно | ✅ §12 |
| 8 | Старые проекты и legacy-заявки читаются | ✅ §15 |
| 9 | Массовая миграция не требуется | ✅ §15.2, §16 |
| 10 | Утверждённые правила расчёта не меняются | ✅ §13, N-таблица |
| 11 | `revision.breakdown` не перезаписывается ценовым событием | ✅ §13.1, IN-2 |
| 12 | Текущая цена может отличаться от цены ревизии | ✅ §13.1 |
| 13 | Неизвестный `reason` не классифицируется автоматически | ✅ §5.3 |
| 14 | Межколлекционная транзакционность не заявляется | ✅ §11 |
| 15 | `lead.revisionId` не подменяется текущей ревизией, если передан | ✅ §10.5.3 |

**Закрыто утверждением 2026-11-17:** no-op для `price_event` — по полному коммерческому `breakdown` (Q-3). **Остаётся открытым:** необходимость поля `source`; политика ретеншна (Q-4 — отдельное решение, лимит не вводится).

---

## 21. Финальная рекомендация `[ПРЕДЛОЖЕНО]`

> **Принять Вариант D:** постоянный `projectId`; **Configuration Revision** и **Price History Event** — два типа записей в существующем `ProjectPriceHistory` с дискриминатором `kind`; монотонный `revisionNumber`; `PATCH /api/projects/[id]` с `expectedRevisionId` (409) и no-op при неизменной конфигурации; `lead.revisionId` optional с серверной проверкой и подстановкой текущей ревизии; legacy-проекты читаются через synthetic revision без записи и без миграции.

| Решение | Рекомендация | Основание | Статус |
|---|---|---|---|
| Модель жизненного цикла | **D** | F-2, F-12, F-13, §6 | ✅ APPROVED (Q-1) |
| Разделение событий | `kind: config_revision \| price_event` | IN-1…IN-5 | ✅ APPROVED |
| Новые коллекции/сущности | **нет** | F-13 | ✅ APPROVED |
| `PATCH` endpoint | да, с `expectedRevisionId` | F-6 | ✅ APPROVED |
| `revisionNumber` | да | Q-7 | ✅ APPROVED |
| Лимит ревизий | нет в v1 | Q-4 | ✅ APPROVED |
| `lead.revisionId` | optional + подстановка | Q-5 | ✅ APPROVED |
| Ручной пересчёт = ценовое событие | да, без config-ревизии | F-7 | ✅ APPROVED (Q-3) |
| Synthetic legacy revision | только чтение | §15.1 | Нет |
| Массовая миграция | не требуется | §15.2 | Нет |
| Изменение кода в этом проходе | не выполнялось | IMPLEMENTATION FORBIDDEN | — |

### Допущения и непроверенное

- `[ASSUMPTION]` `configFingerprint` вычисляется существующим `requestFingerprint`-механизмом (`operation-fingerprint.ts`), без новых зависимостей.
- `[ASSUMPTION]` Публичный `PATCH` допустим на текущем уровне модели угроз (capability-`projectId`), как и `GET`.
- `[ASSUMPTION]` Средний размер снимка config — 2–4 КБ (не измерялось).
- `[NOT VERIFIED]` Поведение при двух одновременных `PATCH` (endpoint отсутствует).
- `[NOT VERIFIED]` Фактическое распределение числа ревизий на реальных проектах (0 проектов в SQLite; 200 в JSON).
- `[NOT VERIFIED]` Влияние роста документа на время чтения при тысячах ревизий.
