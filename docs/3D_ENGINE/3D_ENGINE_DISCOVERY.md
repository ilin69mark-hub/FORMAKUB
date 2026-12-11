# 3D ENGINE — DISCOVERY

**Статус:** исследование (read-only), Этап 0
**Дата:** 2026-11-25
**Scope:** фактическая архитектура репозитория FORMAKUB, пригодная как основа для проектирования 3D Engine.
**Метод:** целевое чтение исходного кода и манифеста зависимостей; каждый существенный вывод подтверждён ссылкой `файл:строка/функция`. Задачи, исполненные «по названию библиотек», не считаются фактами.

**Обозначения достоверности:**
- `[ФАКТ]` — подтверждено кодом (есть ссылка);
- `[ВЫВОД]` — логическое следствие из фактов;
- `[ASSUMPTION]` — неподтверждённое предположение, требует проверки при реализации.

---

## 1. Стек и инфраструктура `[ФАКТ]`

`package.json`:
- рантайм: `next 16.4.6`, `react 19.3.1`, `react-dom 19.3.1`, `zod ^4.6.7`, `lucide-react` (иконки);
- dev: `typescript ^5.9.3`, `vitest ^4.1.12`, `eslint 9`, `tailwindcss 4`;
- скрипты: `dev`, `build`, `start`, `lint`, `typecheck` (`tsc --noEmit`), `test` (`vitest run`).

**3D-зависимостей нет:** `three`, `@react-three/fiber`, `babylonjs`, WebGL/WebGPU-обёрток в `dependencies`/`devDependencies` отсутствует. Поиск по `src/**` по маске `three|WebGL|webgpu|canvas` совпадений с 3D-библиотеками не дал (единственные совпадения — идентификатор `threeDoorMinWidth` в `src/lib/configurator/sink.ts` и др.).

**Наблюдение D-3D-01:** проект не имеет ни одного 3D/Canvas-представления; вся визуализация — SVG в React. Это упрощает внедрение 3D как изолированной подсистемы (нет старого 3D-кода, который надо сохранять), но означает, что производительность 3D-сцены сейчас ничем не ограничена и не измерена.

---

## 2. Геометрическое ядро (3.1) `[ФАКТ]`

Директория `src/lib/configurator/` — расчётное и геометрическое ядро. Ключевые модули:

| Файл | Содержание | Единицы |
|---|---|---|
| `types.ts` | `KitchenModule` (112–243), `KitchenConfig` (245–286), `WardrobeSection` (288), `WardrobeConfig` (359–392), `FurnitureConfig` (394), `StoredProject` (635–666) | см / мм (см. §5) |
| `geometry.ts` | константы глубин и вылетов: `KITCHEN_BACK_PANEL_THICKNESS_MM = 3`, `KITCHEN_MIN_BODY_DEPTH_MM = 400`, `KITCHEN_MAX_FULL_DEPTH_MM = 580`, `KITCHEN_COUNTERTOP_DEPTH_MM = 600`, `KITCHEN_MIN_COUNTERTOP_OVERHANG_MM = 20`; функции `kitchenMaxBodyDepthMm`, `kitchenFullDepthMm`, `kitchenCountertopOverhangMm`, `kitchenLowerTotalHeightCm` | мм/см |
| `kitchenLayout.ts` | раскладка рядов: `kitchenRowLayout`, `kitchenSideRowLayout`, `upperRowLayout`, `upperSpans`, `clampUpperWidths`, `upperOverlaps`; типы `RowPlacement`, `UpperSpan` | см |
| `facade-geometry.ts` | **структурированное поле фасадов**: `FacadePanel {xCm,yCm,widthCm,heightCm,areaSqm}`, `FacadeGeometry`, `facadeField`, `facadeStack`, `kitchenFacadeField`, `wardrobeFacadeField`, `sinkFacadeArea`; константы зазоров `FACADE_EDGE_GAP_CM = 0.2`, `FACADE_DOOR_GAP_CM = 0.2`, `WARDROBE_DOOR_GAP_CM = 0.55`, `WARDROBE_SIDE_REVEAL_CM = 1.4` и др. | см |
| `wardrobe-geometry.ts` | **структурированная геометрия шкафа**: `wardrobeGeometry(config) → WardrobeGeometry` (119) с `parts: WardrobeGeometryPart[] {id,widthMm,heightMm,depthMm,areaSqm}`, `sections`, `partition`, `antresol`; константы `WARDROBE_BODY_THICKNESS_MM = 16`, `WARDROBE_BACK_THICKNESS_MM = 3`, `WARDROBE_PLINTH_HEIGHT_MM = 80`, `WARDROBE_PLINTH_INSET_MM = 50` | мм |
| `cornerPlan.ts` | геометрия плана и Г-модуля: `kitchenPlanGeometry`, `cornerOutline` (union прямоугольников одним 6-вершинным SVG-путём), `buildKitchenPlan`, `PlanModuleGeometry`, `rotatePlanPoint` | см |
| `sink.ts` | мойка: `SINK_RULES` (пороги, `threeDoorMinWidth = 100`), `snapSinkWidth`, вырезы/зазоры, `threeFacadePartitionGapIndex` | см/мм |
| `facade-geometry.ts` + `handle-placement.ts` | позиционирование ручек (`HandleAnchor`, `HANDLE_EDGE_OFFSET_CM`) | см |
| `appliances.ts` | встроенная техника: `BUILT_IN_OVEN.heightMm`, `HOB_OVEN_*`, `hobOvenFillOf`, `hobOvenHasOven` | мм |
| `supports.ts` | `computeSupports` — расстановка опор/ножек (в т.ч. 6 опор для пенала с холодильником, `fridge`) | см |
| `hardware.ts`, `wardrobe-hinges.ts`, `wardrobe-edge.ts`, `wardrobe-facade-geometry.ts`, `wardrobe-components.ts`, `pannal.ts`, `storage.ts`, `storage-zones.ts` | наполнение шкафа, петли, кромка, секции/антресоли/ящики | мм/см |
| `lighting.ts` | `computeLighting(config) → LightingPlan` (191), тип `LightingComponent` | — |
| `materials.ts` | `FIXED_BODY_MATERIAL_ID = "ldsp"`, `FIXED_BODY_THICKNESS_MM = 16`, `ACTIVE_FACADE_MATERIAL_IDS`, `LEGACY_FACADE_*` | мм |
| `validation.ts`, `engine.ts`, `pricing.ts` | валидация; `calculateKitchenBreakdown` (695), `calculateWardrobeBreakdown` (1047), `calculateBreakdown` (1136) | — |

**Правила позиционирования:** ряды считаются в `kitchenRowLayout`/`upperRowLayout` (смещения `RowPlacement` в см), высотные пояса — в `kitchenLowerTotalHeightCm` и `geometry.ts`; ограничения пересечений — `upperOverlaps`, `clampUpperWidths`; проверка зазоров/пересечений — `validation.ts`.

**Ключевой факт для 3D:** уже существуют **два структурированных источника деталей** — `WardrobeGeometry.parts[]` (корпусные детали шкафа, мм) и `FacadeGeometry.panels[]` (створки с координатами, см). Для кухни эквивалентного «списка деталей» нет — геометрия рисуется непосредственно в SVG-компоненте (см. §4).

---

## 3. Модель конфигуратора (3.2) `[ФАКТ]`

- **Тип мебели:** `FurnitureType = "kitchen" | "wardrobe"` (`types.ts:3`); пресеты `ConfigPreset = "kitchen" | "wardrobe" | "dressing"` (396).
- **Типы модулей кухни:** union `KitchenModuleType` (`types.ts:5–24`); ряды `KitchenModuleRow = "main" | "side"` (25); ориентация плана `KitchenOrientation = 0|90|180|270` (28) — влияет **только** на 2D-план (`KitchenConfig.orientation`, 249–254).
- **Параметры модуля:** `KitchenModule` (112–243) — `width/height/depth/shelves/drawers` (см) + опциональные: `row`, `cornerSide`, `fridge`, `sinkFacades`, `sinkWidth/sinkDepth/sinkPosition/sinkOffset/sinkCutout` (мм), `hobOvenFill/hobOvenOven`, `pannal*`, `storageZones`, `upperFill`, `builtInHood`, `pushToOpen`, `ownSupports`.
- **Глобальные свойства конфигурации:** `KitchenConfig` (245–286): материалы/финиши корпуса и фасадов, `facadeStyle`, `facadeThickness` (мм), столешница + `countertopThickness` (мм), ручки/петли/push-to-open, цоколь (`plinthHeight` 10–15 см, `plinthThickness` мм), подсветка `lighting: KitchenLightingConfig`, опоры `supports: KitchenSupportSettings`, `sidePanels`, `orientation`.
- **Шкаф:** `WardrobeConfig` (359–392): `height` (см), `widthMm`, `fullDepth` (мм), `sections[]`, `partition`, `antresol`, материалы/фасады, `hardware?: WardrobeHardwareRefs`.
- **Сохранение:** `StoredProject` (635–666) — `config`, `schemaVersion?`, `calcVersion?`, `priceVersion?`, `compositionVersionId?`, `rulesSnapshotId?`, `pins?`, `priceHistory?`, `price: PriceBreakdown`, `createdAt/updatedAt`.
- **Изменение состояния:** локальный React-state в `ConfiguratorStudio.tsx` — `useState<FurnitureConfig>` (164), `selectedId` (165), `viewMode: "elevation" | "plan"` (207), `showInterior`, `tile`, `showModuleGrid`. Глобального store (Redux/Zustand/Context для конфигурации) нет.
- **Взаимосвязи компонентов:** расчётные зависимости — `validation.ts` + `ParameterDependency` (админ-слой `src/lib/admin/dependencies.ts`); UI-зависимости — `ConfiguratorStudio.tsx` (автопересчёт фасадов мойки и т.п., строки 420–435).
- **API сохранения:** `src/app/api/projects/route.ts` (создание/список), `src/app/api/projects/[id]/route.ts` (чтение/правка/ревизии), `src/app/api/projects/[id]/recalculate/route.ts`.

---

## 4. Существующая 2D-визуализация (3.3) `[ФАКТ]`

| Компонент | Роль |
|---|---|
| `KitchenScene.tsx` (~2600 строк) | фронтальная проекция кухни; `interface SceneProps` (60–76): `config`, `selectedId`, `onSelect`, `onMove`, `showInterior`, `showDimensions`, `compact`, `invalidIds`, `tile`, `showModuleGrid` |
| `WardrobeScene.tsx` | фронтальная проекция шкафа; строится на `wardrobeGeometry(config)` (56) |
| `KitchenPlan.tsx` | план (вид сверху), включая Г-модуль через `cornerPlan.ts` |
| `SelectionOutline.tsx` | подсветка выделения |
| `ConfiguratorStudio.tsx` | контейнер: вкладки, панели (`KitchenPanel`, `WardrobePanel`), состояние, сохранение |
| `KitchenScene.render.test.ts`, `KitchenPlan.render.test.ts` | снимочные тесты рендера |

**Построение геометрии:** чистый SVG — `<rect>`, `<path>`, `<g>` с ручным расчётом координат внутри компонента (например, `KitchenScene.tsx:464–930`). Единицы viewBox — **см** (масштаб 1:1 к данным конфигурации), ось **Y направлена вниз**, пол обозначен `MIN_FLOOR_Y = 272` (`KitchenScene.tsx:78`), фактический низ сцены `floorY = Math.max(MIN_FLOOR_Y, contentTop + 10)` (291), `viewBox = "0 0 totalWidth + 2·MARGIN, floorY + 52"` (2157), `MARGIN = 60` (79).

**Взаимодействие:** выбор модуля — `interactiveProps(module)` + `onSelect(id)` (878), перемещение — `onMove(id, ±1)`, выделение — `SelectionOutline`, ошибки конфигурации — `invalidIds` (красная подсветка), слои — `showInterior`/`showDimensions`/`showModuleGrid`.

**Обновление:** перерисовка всей SVG-сцены на каждый `setConfig` (React-рендер); мемоизации геометрии на уровне сцены нет `[ВЫВОД]` — при больших кухнях это узкое место 2D, а не 3D.

**Материалы в 2D:** цвет берётся из `finishFor(materials, material, finish, fallback)` по `hex`-опциям (`KitchenScene.tsx:85–93`) из `src/content/catalog.ts` (`BODY_MATERIALS`, `FACADE_MATERIALS`, `COUNTERTOPS`, `MDF_FACADE_FINISHES` — `Finish {id, hex}`). Для 3D это **базовый источник цвета**, но не PBR-параметров `[ВЫВОД]`.

---

## 5. Единицы измерения и системы координат `[ФАКТ/ВЫВОД]`

| Область | Единицы | Источник |
|---|---|---|
| Модули кухни (`width/height/depth`, ряды, позиции) | **см** | `KitchenModule`, `kitchenRowLayout` |
| Толщины/зазоры корпуса, фасадов, цоколя, столешницы | **мм** (часто конвертируются в см) | `geometry.ts`, `facade-geometry.ts` (константы в см) |
| Мойка (`sinkWidth/sinkDepth/sinkOffset/sinkCutout`) | **мм** | `types.ts:164–179` |
| Шкаф: `widthMm`, `fullDepth`, толщины, `WardrobeGeometry.*` | **мм**; `WardrobeConfig.height` — **см** (конвертируется: `heightMm = config.height * 10`, `wardrobe-geometry.ts:121`) | `wardrobe-geometry.ts` |
| 2D-SVG координаты | см, Y вниз, пол `y=272` | `KitchenScene.tsx:78` |

**Наблюдение D-3D-02:** единицы неоднородны (см/мм вперемешку, конверсии разбросаны по коду). Для 3D-движка это главный источник риска расхождений: любой новый слой обязан иметь **одну нормализованную систему координат** и явные конвертеры на границе, без «тихих» умножений на 10.

**Наблюдение D-3D-03:** ось Y в 2D направлена вниз (экранные координаты), 3D-система координат (Y вверх, правая система) должна быть выбрана явно и зафиксирована в `3D_ENGINE_GEOMETRY_SPECIFICATION.md`; преобразование — на границе, один раз.

---

## 6. Архитектура приложения (3.4) `[ФАКТ]`

- **Frontend:** Next.js App Router; страницы — `src/app/page.tsx` (сайт), `src/app/configurator/[type]/page.tsx` (конфигуратор), `src/app/projects/[slug]/page.tsx` (сохранённый проект); компоненты — `src/components/{site,configurator,admin,ui}`.
- **Backend:** Next.js route handlers `src/app/api/**` — `projects`, `leads`, `admin/**` (расчётная админка: `parameters`, `prices`, `rules`, `catalogs`, `modules`, `calculations`, `diagnostics`, `qa` и др.).
- **Общие типы:** `src/lib/configurator/types.ts` импортируется и фронтом, и бэком (единая модель без дублирования) `[ФАКТ]`.
- **Слои бизнес-логики:** `src/lib/configurator/*` — чистые функции (без I/O), `src/lib/admin/*` — сервисы Calculation Admin (Storage Adapter, Managed Rules, прайс), `src/lib/server/*` — хранилище/сессии/аудит.
- **Хранение проектов:** SQLite/JSON через Storage Adapter (`src/lib/server/storage/*`), схемы — `src/lib/configurator/schema.ts`, миграции — `src/lib/server/migrations/index.ts`; `StoredProject` — единственная персистентная модель проекта.
- **Состояние:** локальный React-state (`ConfiguratorStudio.tsx`), без глобального store.
- **Существующие библиотеки визуализации:** только SVG + Tailwind; `lucide-react` — иконки. **3D-библиотек нет** (§1).

---

## 7. Ограничения, которые обязан учитывать 3D Engine `[ВЫВОД]`

1. **Источник истины — конфигуратор и Engine.** `calculateKitchenBreakdown`/`calculateWardrobeBreakdown` (`engine.ts:695/1047`) и golden-тесты (`golden.test.ts`, `golden-engine.test.ts`, `engine-purity.test.ts`) определяют расчётное поведение. 3D не может ни пересчитывать цены/нормы, ни порождать альтернативную геометрию, расходящуюся с `validation.ts`.
2. **Чистота ядра:** `engine-purity.test.ts` охраняет отсутствие I/O в расчётном ядре — 3D-слой нельзя подключать внутрь `src/lib/configurator/engine.ts`.
3. **Несовместимость представлений:** 2D считает в см, 3D — в своих единицах/масштабе; расхождение ⇒ «наложение фасадов» и неверные зазоры.
4. **Нет списка деталей кухни:** в отличие от шкафа (`WardrobeGeometry.parts`), кухонные детали существуют только как SVG-примитивы внутри `KitchenScene.tsx` — для 3D их нужно реконструировать из `KitchenConfig` + `kitchenLayout`/`geometry`/`facade-geometry` (без копирования расчётной логики).
5. **Производительность не измерена:** ни FPS, ни числа объектов/полигонов в проекте не зафиксировано; любые цифры — только проектные, с пометкой `[ASSUMPTION]`.

---

## 8. Наблюдения и риски (не исправляются на этом этапе)

| ID | Наблюдение | Тип |
|---|---|---|
| D-3D-01 | Ни одного 3D/Canvas-представления в проекте; вся визуализация — SVG | факт |
| D-3D-02 | Неоднородные единицы (см/мм), конверсии разбросаны | риск |
| D-3D-03 | Ось Y в 2D — вниз; 3D-система координат не определена | риск |
| D-3D-04 | Геометрия кухни не вынесена в структурированные данные (в отличие от шкафа) | риск |
| D-3D-05 | `KitchenScene.tsx` ~2600 строк, без мемоизации перерисовки | наблюдение (2D) |
| D-3D-06 | В `src/content/catalog.ts` только `hex`-цвета финишей — PBR-параметров (roughness/metalness/normal) нет | пробел данных |
| D-3D-07 | `orientation` влияет только на 2D-план — 3D должен решить, отражать ли её | вопрос проектирования |

---

## 9. Неподтверждённые предположения `[ASSUMPTION]`

- A-3D-01: размеры кухонных модулей в `KitchenModule` — сантиметры (подтверждается отображением в UI и `kitchenRowLayout`, но отдельного комментария единиц в типе нет).
- A-3D-02: материалы/финиши `src/content/catalog.ts` стабильны и доступны на клиенте без запроса к API.
- A-3D-03: `StoredProject.config` всегда валиден по текущей `schema.ts` (легаси-записи читаются через миграции `src/lib/server/migrations/index.ts`).
- A-3D-04: 3D будет собираться в том же Next.js-бандле (SSR-ограничения WebGL не проверялись).

---

## 10. Выходные данные для проектирования 3D

Доступный read-only контракт-источник для 3D Geometry Engine (без изменения существующего кода):

```
FurnitureConfig (types.ts)
  ├─ kitchen:  kitchenRowLayout / upperRowLayout (kitchenLayout.ts)
  │            + geometry.ts (глубины, вылеты)
  │            + facade-geometry.ts → FacadeGeometry.panels[]
  │            + sink.ts (вырезы), appliances.ts (техника), supports.ts (опоры)
  │            + lighting.ts → LightingPlan
  └─ wardrobe: wardrobeGeometry(config) → WardrobeGeometry.parts[] / sections[]
               + wardrobe-facade-geometry.ts, wardrobe-components.ts, hardware.ts
materials/catalog: src/content/catalog.ts → Finish {id, hex}
```

Этот контракт — вход для `3D_ENGINE_GEOMETRY_SPECIFICATION.md` и `3D_ENGINE_INTEGRATION_SPECIFICATION.md`.
