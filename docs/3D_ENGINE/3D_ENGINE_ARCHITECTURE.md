# 3D ENGINE — ARCHITECTURE

**Статус:** проект архитектуры, Этап 0 (без реализации)
**Дата:** 2026-11-25
**Связанные документы:** `3D_ENGINE_DISCOVERY.md` (факты), `3D_ENGINE_TECHNOLOGY_COMPARISON.md` (стек), `3D_ENGINE_GEOMETRY_SPECIFICATION.md`, `3D_ENGINE_INTEGRATION_SPECIFICATION.md`.

---

## 1. Принцип: 3D — изолированная подсистема-потребитель

```
┌────────────────────────────────────────────────────────────────┐
│ ИСТОЧНИКИ ИСТИНЫ (не изменяются 3D)                           │
│  FurnitureConfig (types.ts) │ Engine (engine.ts) │ validation  │
└───────────────┬────────────────────────────────────────────────┘
                │ read-only, без записи обратно
┌───────────────▼────────────────────────────────────────────────┐
│ 3D SUBSYSTEM (новая, отключаемая)                              │
│  C1 SceneModelBuilder  — чистый адаптер: config → SceneModel   │
│  C2 GeometryCache      — кеш геометрии по ключу конфигурации   │
│  C3 SceneEngine        — иерархия/камера/обновление            │
│  C4 Material/Light/Render/Interaction Engines                  │
│  C5 RendererAdapter    — three.js WebGPU ⇄ WebGL2 (абстракция) │
└───────────────┬────────────────────────────────────────────────┘
                │ только пропсы/колбэки React
┌───────────────▼────────────────────────────────────────────────┐
│ UI: ConfiguratorStudio (2D SVG остаётся как есть)              │
└────────────────────────────────────────────────────────────────┘
```

**Жёсткие правила:**
- R-1: 3D **никогда** не пишет в `FurnitureConfig`, `StoredProject`, `PriceBreakdown`, `AdminParameter`, коллекции правил и в `src/lib/configurator/engine.ts`/`pricing.ts`/`validation.ts`.
- R-2: 3D **не считает** стоимость, нормы комплектации, допустимость опций — только читает готовое и отображает.
- R-3: 3D-код не импортируется из расчётного ядра (обратный импорт запрещён; проверяется будущим тестом «чистоты границ»).
- R-4: 3D может быть выключен полностью (feature flag) без компиляционных и поведенческих изменений 2D.
- R-5: Ошибки 3D не деградируют 2D: падение генерации/рендера → локальный error-state сцены, расчёт/сохранение продолжают работать.

---

## 2. Границы ответственности 2D и 3D

| Аспект | 2D (существующий) | 3D (новый) |
|---|---|---|
| Источник геометрии | `FurnitureConfig` + `kitchenLayout`/`facade-geometry`/`wardrobeGeometry` | **тот же** источник через `SceneModelBuilder` (без пересчёта) |
| Зазоры/ограничения | `facade-geometry.ts`, `validation.ts` | читает готовые значения; **не вводит собственных зазоров** |
| Выбор объекта | `selectedId` + `onSelect` | подписка на тот же `selectedId`; излучает `onSelect(id)` |
| Ошибки конфигурации | `invalidIds` (красная подсветка) | тот же вход: подсветка/скрытие невалидных элементов |
| Единицы | см (SVG) | мм внутри SceneModel, конвертация один раз на границе |
| Стоимость/нормы | `calculateBreakdown` | не участвует |

**Общая модель геометрических данных** — единый read-only контракт `FurnitureSceneModel` (§3), который могут использовать и 2D, и 3D в будущем; на этом этапе он **не подключается к 2D** (запрет изменений).

---

## 3. Интерфейс передачи конфигурации в 3D (контракт, proposal)

```ts
// Расположение при реализации: src/lib/scene3d/ (новый слой)
// Зависимости: только src/lib/configurator/types.ts + чистые гео-функции.

type Millimeters = number;
type SceneModelFingerprint = string; // sha256 стабильной сериализации входа

interface FurnitureSceneModel {
  fingerprint: SceneModelFingerprint;
  furniture: { kind: "kitchen" | "wardrobe" };
  units: "mm";                       // внутри модели — только мм
  coordinateSystem: "right-handed-y-up";
  modules: SceneModule[];            // 1:1 с KitchenModule[] / sections[]
  environment: SceneEnvironment;     // пол, стены, комнатная коробка (опц.)
  diagnostics: SceneDiagnostic[];    // нерешённые элементы — без падения
}

interface SceneModule {
  id: string;                        // = KitchenModule.id / section.id — ключ синхронизации
  transform: { positionMm: Vec3; rotationDeg: Vec3 };
  parts: ScenePart[];                // корпусные детали
  facades: SceneFacade[];            // створки из FacadeGeometry.panels[]
  hardware: SceneHardware[];         // ручки, петли, опоры, ножки
  appliances: SceneAppliance[];      // мойка, техника, вытяжка
  lighting?: SceneLight[];           // подсветка из LightingPlan
  invalid: boolean;                  // из validation → invalidIds
}

interface ScenePart {
  id: string;                        // напр. "wardrobe:part:side-left"
  box: { sizeMm: Vec3 };             // базовый примитив — бокс (см. §5)
  materialRef: MaterialRef;          // { family, finishId, hexFallback }
  source: "wardrobe-geometry" | "kitchen-layout" | "facade-geometry" | "derived";
}
```

**Ключевые решения:**
- **C-1 (нормализация):** вход `FurnitureConfig` (см/мм) конвертируется **в мм один раз** внутри `SceneModelBuilder`; движок и сцена не знают про см.
- **C-2 (координаты):** правая система, **Y вверх**, начало координат — левый нижний передний угол габарита композиции; 2D (Y вниз, см) не меняется — преобразование только в адаптере.
- **C-3 (идемпотентность):** `fingerprint` детерминированно сериализует вход; повторный вызов с тем же конфигом → тот же ключ кеша, пересборка не происходит.
- **C-4 (ключи синхронизации):** `SceneModule.id` = `KitchenModule.id` — единственный ключ для 2D↔3D-выделения (`3D_ENGINE_INTEGRATION_SPECIFICATION.md`).
- **C-5 (деградация):** неразрешимый элемент → `diagnostics[]` + `invalid: true`, а не throw. Только полная нечитаемость конфигурации → отказ 3D-сцены целиком (2D не затрагивается).

---

## 4. Механизм обновления сцены

1. **Вход:** `ConfiguratorStudio` продолжает владеть `config`; 3D получает его пропсом (`viewMode === "3d"`).
2. **Построение:** `useMemo(() => buildSceneModel(config), [fingerprint(config)])` — дёшево: модель — плоские данные, без three-объектов.
3. **Синхронизация со сценой:** diff по `SceneModule.id`:
   - `added` → создать узел;
   - `changed` (изменились размеры/детали) → пересборка **только** геометрии этого модуля (`GeometryCache.invalidate(moduleId)`);
   - `removed` → dispose геометрии/материалов;
   - `selection` → обновление подсветки, геометрия не трогается.
4. **Разделение частот:** камера/выделение — каждый кадр (дёшево); геометрия — только по изменению; материалы — по смене `finishId`.
5. **Отложенная генерация:** тяжёлые операции (сборка буферов, текстуры) — в `requestIdleCallback`/web worker (см. `3D_ENGINE_GEOMETRY_SPECIFICATION.md` §оптимизация); критерий — кадр не блокируется >16 мс `[PROJECT TARGET — уточняется в 3D-08]`.

---

## 5. Материалы, свет, рендер — слои (ссылки на спецификации)

- `C4a Material Engine` — маппинг `MaterialRef {family, finishId, hex}` → PBR-пресет; источники цвета — `src/content/catalog.ts` (`Finish.hex`), PBR-параметры — новые данные (`3D_ENGINE_RENDERING_SPECIFICATION.md`), **не** подменяющие коммерческие справочники.
- `C4b Lighting Engine` — статичная схема комнаты + `LightingPlan` (подсветка верхнего ряда) как эмиссивные полосы; `3D_ENGINE_RENDERING_SPECIFICATION.md`.
- `C4c Rendering Engine` — 3 режима качества (Interactive/Preview/HQ) + адаптация к устройству; та же документация.
- `C4d Interaction Engine` — raycast-выбор, подсветка, орбитальная камера; `3D_ENGINE_INTEGRATION_SPECIFICATION.md`.

**Абстракция рендерера:** сцена и геометрия не знают, какой бэкенд активен. `RendererAdapter` инкапсулирует создание `WebGPURenderer` (авто-fallback WebGL2, `forceWebGL` в тестах), логирование активного бэкенда и режим качества. Замена рендера = замена `RendererAdapter` без изменения C1–C4.

---

## 6. Управление ресурсами и кеширование

| Ресурс | Политика |
|---|---|
| Геометрия модуля | `GeometryCache: Map<fingerprint+moduleId, BufferGeometry>`; LRU по памяти; **обязательный `dispose()`** при удалении/замене (утечки GPU — типичный дефект) |
| Материалы/текстуры | общий пул по `finishId`; ссылочный подсчёт; dispose при unmount сцены |
| Текстуры | ленивая загрузка видимых материалов; KTX2-сжатие при наличии (`3D_ENGINE_RENDERING_SPECIFICATION.md`) |
| Камера/ракурсы | состояние в UI-слое, переживает переключение 2D↔3D в рамках сессии |
| Память GPU | бюджет и мониторинг — задача 3D-08; зафиксировать измерение на приёмочной сцене |

---

## 7. Отключение 3D без влияния на 2D

- Feature flag: `3D_ENABLED` (конфиг/`next.config` env) **или** lazy `next/dynamic`-загрузка чанка только при первом переключении вкладки.
- При выключенном 3D: ни один модуль 2D/расчёта не импортирует 3D-код (проверяется граничным тестом), бандл 2D не содержит three.js (проверка размера бандла в 3D-10).
- Отсутствие WebGL/WebGPU в браузере → вкладка 3D показывает состояние «недоступно», 2D работает.

---

## 8. Синхронизация 2D и 3D

- **Единый вход состояния:** `selectedId`, `invalidIds`, `config` — из `ConfiguratorStudio`; 3D — потребитель.
- **Выбор:** клик в 3D → `onSelect(id)`; клик в 2D → тот же `selectedId` → подсветка в 3D. Оба представления не знают друг о друге напрямую (медиатор — studio-state).
- **Ракурс:** `viewMode: "elevation" | "plan" | "3d"` — расширение существующего union; переключение не сбрасывает `selectedId`.
- Подробности UI — `3D_ENGINE_INTEGRATION_SPECIFICATION.md`.

---

## 9. Заменяемость рендерера и масштабируемость

- Бизнес-контракт (`FurnitureSceneModel`) не зависит от three.js: смена движка → переписать только C2–C5.
- Подсистемы 4.1–4.6 задокументированы как отдельные модули с явными входами/выходами (см. WBS `3D_ENGINE_IMPLEMENTATION_PLAN.md`).
- Новые типы мебели (`dressing` и др.) → новая ветка `SceneModelBuilder`, сцена/рендер не меняются.

---

## 10. Обработка ошибок (сводно)

| Ситуация | Поведение |
|---|---|
| Невалидный элемент конфигурации | `invalid: true` → подсветка в 3D, расчёт не трогается |
| Неразрешимая геометрия модуля | модуль пропускается + `diagnostics[]`; остальные модули строятся |
| Полный отказ построения модели | error-state 3D-панели, 2D и расчёт работают |
| Отказ WebGL/WebGPU | сообщение «3D недоступно», 2D работает |
| Ошибка рендера в кадре | остановка цикла 3D, логирование, UI-состояние; не влияет на React-дерево 2D |

---

## 11. Требования к проверке архитектуры (при реализации)

- Граничный тест: из `src/lib/scene3d/**` нет импортов в `engine.ts`/`pricing.ts`/`validation.ts` и обратно (правила R-1…R-3).
- Тест детерминизма: одинаковый `config` → одинаковый `fingerprint` и идентичная `SceneModel`.
- Тест кеша: изменение ширины одного модуля пересобирает геометрию только этого модуля.
- Тест отключения: флаг выкл. → бандл и поведение 2D идентичны текущим (сравнение с baseline).
