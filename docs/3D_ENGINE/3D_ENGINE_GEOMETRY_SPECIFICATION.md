# 3D ENGINE — GEOMETRY SPECIFICATION

**Статус:** спецификация (проект), Этап 0 — без реализации
**Дата:** 2026-11-25
**Источники:** `src/lib/configurator/*` (ссылки указаны); единицы и координаты — по `3D_ENGINE_DISCOVERY.md` §5.

---

## 1. Система координат и единицы 3D

- **Единицы внутри геометрического ядра 3D — только миллиметры.** Конвертация из см (данные кухни) — один раз в `SceneModelBuilder` (архитектура, C-1).
- **Координаты:** правая система, **Y вверх**, Z — глубина (отрицательная — «в комнату»), X — вдоль стены. Начало — левый нижний передний передний угол габарита композиции. 2D (Y вниз, см) не меняется — преобразование только в адаптере.
- Все размеры, указанные ниже как «см», в модели 3D представлены в мм.

---

## 2. Кухонный модуль (KitchenModule)

### 2.1 Корпус (base/нижний ряд)

Расчёт глубин — `geometry.ts`:
- `kitchenFullDepthMm(facadeThicknessMm, ...)` = корпус + фасад + вылет столешницы; лимиты: `KITCHEN_MIN_BODY_DEPTH_MM = 400`, `KITCHEN_MAX_FULL_DEPTH_MM = 580`, `KITCHEN_COUNTERTOP_DEPTH_MM = 600`, `KITCHEN_MIN_COUNTERTOP_OVERHANG_MM = 20`, задняя стенка `KITCHEN_BACK_PANEL_THICKNESS_MM = 3`.
- Высота нижнего пояса: `kitchenLowerTotalHeightCm(config)` (цоколь + корпус + столешница).

**Детали модуля (боксы):**

| id (предлагаемый) | Источник размеров | Примечание |
|---|---|---|
| `side-left` / `side-right` | высота корпуса × глубина корпуса × 16 мм | толщина ЛДСП 16 мм (`FIXED_BODY_THICKNESS_MM`) |
| `bottom` / `top` | внутренняя ширина × глубина × 16 мм | |
| `back` | ширина × высота × 3 мм (`KITCHEN_BACK_PANEL_THICKNESS_MM`) | ХДФ |
| `shelf` × n | `shelves`, уровни из `storageZones`/`storage.ts` | позиции Y — по правилам наполнения |
| `drawer-box` × n | `drawers`, направляющие из `hardware.ts` | виден при `showInterior`; в 3D — опционально (LOD) |
| `plinth` | `plinthHeight` (10–15 см), `plinthThickness`, `plinthMount: "clips"`; отступ `WARDROBE_PLINTH_INSET`-логика кухни — см. `supports.ts` | |
| `supports` | `computeSupports(config)` — расстановка опор/ножек; `fridge: true` → 6 опор; `ownSupports: true` → опоры не нужны (техника стоит на своих ножках) | |
| `countertop` | `KITCHEN_COUNTERTOP_DEPTH_MM = 600`, вылет ≥20 мм, `countertopThickness` | для рядов без столешницы (верхние, пеналы) отсутствует |

### 2.2 Фасады

Источник — **`facade-geometry.ts`** (не пересчитывать!):
- `kitchenFacadeField(...)` → `FacadeGeometry.panels[]: {xCm, yCm, widthCm, heightCm}` — створки с позициями относительно поля модуля.
- Зазоры (константы, см): `FACADE_EDGE_GAP_CM = 0.2`, `FACADE_NEIGHBOR_GAP_CM = 0.1`, `FACADE_DOOR_GAP_CM = 0.2`, `FACADE_OVEN_DOOR_GAP_CM = 0.1`, `FACADE_DRAWER_GAP_CM = 0.2`, сплит-порог `FACADE_SPLIT_WIDTH_CM = 60` (`facadeDoorCount`).
- Толщина фасада — `KitchenConfig.facadeThickness` (мм, фактическая по материалу, CA-T-513); стиль `flat|shaker|handleless` → профиль панели (шаг детализации — §6 LOD).
- Ручки: `handle-placement.ts` (`HandleAnchor`, `HANDLE_EDGE_OFFSET_CM`), типы `bar|knob|profile|none`, `pushToOpen` → ручка не рисуется.

### 2.3 Мойка и вырезы

- `sink.ts`: `SINK_RULES`, `snapSinkWidth`; габариты `sinkWidth/sinkDepth` (мм), `sinkPosition: left|center|right`, `sinkOffset` (мм), `sinkCutout` (монтажный вырез по документации производителя, мм), `sinkPartition`, `sinkStorage[]`.
- Вырез столешницы: прямоугольное отверстие по `sinkCutout` (+ допуски выреза); **технология:** построение геометрии столешницы с отверстием напрямую (four-plane construction), без boolean-CSG (см. §5).
- Зона коммуникаций (`sinkStorage` не заполняет её) — в 3D отображается как пустая секция + опциональная перегородка `sinkPartition`.

### 2.4 Техника и встроенные элементы

`appliances.ts`: `BUILT_IN_OVEN.heightMm`, `HOB_OVEN_VENT_GAP_*`, `hobOvenFillOf/hobOvenHasOven`; типы модулей: «Варочная + духовка» (`hobOvenFill`, `hobOvenOven`), пенал (`pannalOven`, `pannalMicrowave`, `pannalMicrowaveSizeMm: 380|450`, `pannalOvenPosition: low|high`, `pannalLowerFill`, `pannalLowerType`, `pannalOrder[]`), встроенная вытяжка (`builtInHood`: ширина 60 см, корпус короче на 50 мм), ПММ/стиральная (`ownSupports`).
- 3D: техника — **условные боксы-заглушки** с эмиссивной/металлической поверхностью (детальные модели — вне scope v1, см. риски).

### 2.5 Верхний ряд и боковые ряды

- `kitchenRowLayout`/`upperRowLayout`/`upperSpans` → позиции X; `clampUpperWidths`, `upperOverlaps` → конфликтные ширины (элементы с `invalid`).
- Ориентация плана `orientation` (0/90/180/270) — **только 2D-план**; в 3D применяется к «комнатной коробке», а не к модулям (решение — вопрос Q-3D-3 в `3D_ENGINE_RISKS_AND_DECISIONS.md`).
- Подсветка верхнего ряда: `computeLighting` → `LightingPlan`/`LightingComponent` → эмиссивная полоса + точечные источники (§ Lighting).

### 2.6 Угловой Г-модуль

`cornerPlan.ts` (`cornerOutline`, `kitchenPlanGeometry`): union двух прямоугольников → в 3D это **два бокса-корпуса с общим углом**; `cornerSide` — габарит вдоль перпендикулярной стены (см), толщина «рук» — глубина соответствующей стороны. Стык двух корпусов — без фасада на линии стыка (правило 2D сохраняется: фасады по `kitchenFacadeField` для каждой руки).

### 2.7 Зазоры и пересечения (единый источник)

Все зазоры берутся из существующих констант (`facade-geometry.ts`, `geometry.ts`, `sink.ts`); 3D **не вводит новых зазоров**. Пересечения определяются `validation.ts` → `invalidIds` → `SceneModule.invalid`.

---

## 3. Шкаф (WardrobeConfig)

Источник — **`wardrobeGeometry(config)`** (`wardrobe-geometry.ts:119`):

- Размеры: `widthMm`, `heightMm = config.height * 10`, `bodyDepthMm = fullDepth − facadeThickness − backThicknessMm`, `internalWidthMm = widthMm − 2×16`.
- Константы: `WARDROBE_BODY_THICKNESS_MM = 16`, `WARDROBE_BACK_THICKNESS_MM = 3`, `WARDROBE_PLINTH_HEIGHT_MM = 80`, `WARDROBE_PLINTH_INSET_MM = 50`, `WARDROBE_PARTITION_THICKNESS_MM = 16`, `WARDROBE_MIN_SECTION_WIDTH_MM = 300`.
- **Детали корпуса** `parts[]` уже структурированы: `side-left`, `side-right`, `bottom`, `top`, `partition?`, `antresol-divider?`.
- Секции: `wardrobeSectionWidths` → `sections[] {widthMm, innerWidthMm}`; антресоль: `antresol {heightMm, dividerBottomMm, mainHeightMm, innerHeightMm}`.
- Фасады: `wardrobeFacadeField` + константы `WARDROBE_DOOR_GAP_CM = 0.55`, `WARDROBE_SIDE_REVEAL_CM = 1.4`, `WARDROBE_TOP_REVEAL_CM = 1.4`, `WARDROBE_BOTTOM_REVEAL_CM = 1.2`; монтаж `overlay`.
- Наполнение: `wardrobe-components.ts` (полки, ящики `WardrobeDrawerBlock`, `WardrobeAntresol`, штанга `WardrobePulloutRod`), `hardware.ts`/`WardrobeHardwareRefs` (ручки, направляющие `standard|heavy`), `wardrobe-hinges.ts` (полосы петель — по Managed Rules), `wardrobe-edge.ts` (кромка), `supports` шкафа — цоколь `plinthHeightMm=80`, `plinthInsetMm=50`.

> **Наблюдение D-3D-08 (не исправляется):** в `parts` для `side-left/right` и `partition` третьим аргументом (`depthMm`) передаётся `bodyDepthMm`, а не толщина плиты (16 мм) — `wardrobe-geometry.ts:174–182`. Для расчёта площади это неважно (area = width×height), но **3D не должен потреблять `parts[].depthMm` как толщину** без уточнения; позиционирование сторон задаётся в §3.1.

### 3.1 Позиционирование деталей шкафа (правила)

- Боковины: X = 0 и X = widthMm − 16; Y от цоколя до верха; Z — по `bodyDepthMm` (ХДФ за ними, фасад перед корпусом на `facadeThickness`).
- Дно/крыша: между боковинами (`internalWidthMm`), Y = plinthHeightMm (дно) и Y = heightMm − 16 (крыша).
- Перегородка: `partition.positionMm` (от левого внешнего края до осевой линии).
- Фасады: поле секции с reveal-зазорами (константы выше), толщина `facadeThickness`, монтаж overlay — фасад перекрывает корпус.

---

## 4. Общие правила построения

1. **Один примитив — бокс (параллелепипед) с явным `sizeMm` + `transform`.** Сложные профили (штора shaker, фрезеровка) — набор боксов/вырезов, уровень детализации по LOD (§6).
2. **Вырезы** (отверстие мойки, ниша духового шкафа, прорезь вытяжки) — конструируются построением геометрии (сборка граней вокруг отверстия), **не CSG-блендингом** (стабильность, скорость, отсутствие артефактов).
3. **Совпадение с 2D:** каждая деталь 3D должна быть выводима из тех же функций/констант, что и 2D (`facade-geometry`, `kitchenLayout`, `wardrobeGeometry`, `geometry.ts`). Расхождение = дефект, фиксируется сравнительным тестом (2D-координаты vs 3D-проекция).
4. **Детерминизм:** одинаковая конфигурация → идентичные буферы (порядок обхода детерминирован) — основа кеша по `fingerprint`.

---

## 5. Вырезы, отверстия, соединения — технология

- Столешница с вырезом: верхняя плоскость собирается из 4 прямоугольников вокруг отверстия + торцевые стенки отверстия; UV-развёртка — планарная (направление текстуры — см. Rendering).
- Ниша техники: корпус без фасада + внутренние полки; фасады-заглушки по `FacadeGeometry.panels`.
- Соединения ЛДСП: визуально — торцевая кромка (`wardrobe-edge.ts` — источник правила); реалистичные шипы/пазы **не моделируются** (не влияют на восприятие, дороги).

---

## 6. LOD и оптимизация количества объектов

| Уровень | Содержание | Когда |
|---|---|---|
| **LOD0 (Interactive)** | корпусные боксы + фасады + фурнитура-боксы; без внутреннего наполнения (только при «показать интерьер»); тени низкого разрешения | редактирование, вращение |
| **LOD1 (Preview)** | + полки/ящики/наполнение, ручки профиля, стыки, мелкая фурнитура | статичный просмотр |
| **LOD2 (High Quality)** | + шторы shaker, кромки, детали техники, высокоточные тени/отражения | презентация, экспорт изображения |

**Стратегия:**
- **Instancing:** одинаковые детали (опоры, полки, ручки, ящики) — `InstancedMesh` (измерения: instancing даёт ~123k объектов при 60 fps vs 2.5k поштучно — endel 2026; у нас сценарии на порядки меньше, но приём тот же).
- **Batching:** объединение статичных боксов одного модуля в один `BufferGeometry` (merge по материалу).
- **Lazy loading:** генерация модулей за пределами фруструма — отложено; внутреннее наполнение — только по запросу.
- **Кеширование:** `GeometryCache` по `(fingerprint, moduleId)` (архитектура §6).
- **Асинхронная генерация:** сборка буферов крупных композиций — в web worker по чанкам модулей, применение — без блокировки кадра.
- **Память GPU:** обязательный `dispose()`; бюджет фиксируется замером в 3D-08.

**Производительные сценарии** (см. задание §7) и целевые показатели — `3D_ENGINE_RENDERING_SPECIFICATION.md` §6 и план 3D-08; цифры без замера не назначаются.

---

## 7. Обработка некорректной геометрии

- Нулевые/отрицательные размеры → деталь пропускается, `diagnostics[]`, модуль `invalid` (не throw).
- Конфликтующие ширины (`upperOverlaps`, `clampUpperWidths`) → модуль отображается в последней валидной позиции + `invalid` (как в 2D).
- Полумодули/легаси-конфигурации без опциональных полей → дефолты из `defaults.ts` (та же функция, что и в 2D).

---

## 8. Открытые вопросы геометрии (требуют уточнения при реализации)

- G-1: точная толщина/конструкция разделителя антресоли — в коде помечено как **UNKNOWN** (`wardrobe-geometry.ts:153–155`).
- G-2: `parts[].depthMm` для боковин/перегородки (наблюдение D-3D-08) — уточнить источник истины до потребления в 3D.
- G-3: детализация техники (реальные модели vs условные боксы) — решение владельца (Q-3D-4).
- G-4: применимость `orientation` к «комнатной коробке» в 3D (Q-3D-3).
