# Плитка для фартука (dkv33.ru)

Источник: «Дом Керамики», https://www.dkv33.ru/ (Владимир).
Плитка — только визуальный слой фартука: в конфигурацию, расчёт и сохранение
проекта не входит. Фото принадлежат магазину/производителям; использование —
в рамках работы с ДКВ, публикация — после письменного подтверждения.

## Коллекции

Размер сверен по карточке товара; формат в конфигураторе фиксируется этим
размером, чтобы плитка не растягивалась.

| ID | Коллекция | Размер | Укладка по умолчанию | Файл | Карточка |
|---|---|---|---|---|---|
| `dkv-katana-white` | Gracia Ceramica Катана белый 01 | 25×60 см | прямая | `dkv-katana-white.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/katana-white-wall-01/ |
| `dkv-katana-grey` | Gracia Ceramica Катана серый 02 | 25×60 см | прямая | `dkv-katana-grey.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/plitka-katana-grey-02-250x600/ |
| `dkv-pinto-beige` | Gracia Ceramica Пинто беж 01 | 25×60 см | прямая | `dkv-pinto-beige.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/pinto-beige-wall-01/ |
| `dkv-ametis-stone` | Estima Ametis TL00 60×120 | 60×120 см | прямая | `dkv-ametis-stone.jpg` | https://www.dkv33.ru/keramogranit/tl00-60x120x9-lappatir.rekt.-(keramicheskij-granit)/ |
| `dkv-formwork-white` | Формворк Вайт WT11FOR00 | 20×60 см | вразбежку | `dkv-formwork-white.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/plitka-formwork-white-200h600-wt11for00-73602/ |
| `dkv-wabi-green` | Ваби-Саби зелёный 01 | 30×90 см | прямая | `dkv-wabi-green.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/plitka-wabi-sabi-green-wall-01-300h900-93079/ |
| `dkv-sharm-onyx` | Italon Шарм Эво Оникс | 25×75 см | прямая | `dkv-sharm-onyx.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/sharm-evo-oniks-product-94/ |
| `dkv-respekt-brown` | Нефрит Респект коричневый | 60×20 см | вразбежку | `dkv-respekt-brown.jpg` | https://www.dkv33.ru/keramicheskaya-plitka/respekt-korichnevyj-00-00-5-17-00-21-851-product-1327/ |
| `dkv-monti-beige` | Gracia Ceramica Монти Беж 01 | 10×20 см | ёлочка | `dkv-monti-beige.jpg` | https://www.dkv33.ru/keramogranit/monti-beige-pg-01-product-12104/ |
| `dkv-monti-blue` | Gracia Ceramica Монти Блю 01 | 10×20 см | ёлочка | `dkv-monti-blue.jpg` | https://www.dkv33.ru/keramogranit/monti-blue-pg-01-product-12105/ |
| `dkv-monza-cream` | Мозаика Монца Крим | лист 30×30 см | прямая | `dkv-monza-cream.jpg` | https://www.dkv33.ru/mozaika/mozaika-monca-krim-300h300/ |
| `dkv-astro-ocean` | Мозаика Астро Оушн | лист 30×30 см | прямая | `dkv-astro-ocean.jpg` | https://www.dkv33.ru/mozaika/mozaika-astro-oushn-300h300-98117/ |

Файлы: `public/textures/tiles/dkv-*.jpg`, `*-normal.jpg`, `*-swatch.jpg`.
Исходники — полноразмерные изображения товара (`/assets/images/products/<id>/<file>.jpg`,
до 1600 px), повёрнутые/обрезанные под фактический размер.

## Как натянута текстура

- В 2D используется текстура **2×2 плитки**; в 3D — **атлас** из 4×4 (для
  мелкой плитки 6×6) разных плиток, собранных из четырёх вариантов с
  отражениями. Каждая плитка получает свою UV-ячейку атласа, repeat = 1,
  поэтому рисунок не повторяется через 1–2 плитки.
- Файлы атласа: `*-atlas.jpg` и `*-atlas-normal.jpg` (например,
  `dkv-katana-white-atlas.jpg`, 1000×2400 = 4×4 плитки 25×60).
- Для крупноформатных 60×120 атлас 2×2, для 30×90 — 3×3.
- Normal map атласа даёт рельеф камня/дерева; у каждой плитки свой фрагмент.
- Геометрия плитки — с микрофаской: база 0,2 см, центр 0,3 см, фаска по
  периметру 0,6 см. Кромка ловит свет, плитка не выглядит плоской.
- Фартук начинается от верхней плоскости столешницы (без зазора).
- Шов — 2% короткой стороны, 0,09–0,35 см; цвет шва задан у коллекции.

## UI

Секция «Фартук (плитка)» → «Коллекция»: только фотоколлекции, без
однотонных цветов. Формат подставляется фактический размер коллекции;
укладка выбирается из физически допустимых для формата. «Вразбежку»
показывается только там, где в фартук помещается больше одного ряда
(например, 10×20, 20×10, 20×30, 60×20); для плитки высотой 60+ см остаётся
один ряд. «Ёлочка» — только у 10×20/20×10. «По диагонали» работает и в 2D,
и в 3D (повёрнутая решётка с обрезкой по фартуку). По умолчанию —
`dkv-katana-white` 25×60, прямая.

## Примеры

- `tile-apron-showcase.jpg` — golden oak + Катана белый 25×60 (диагональ).
- `tile-apron-green.jpg` — golden oak + Ваби-Саби зелёный 30×90.
- В приложении: `/showcase/kitchen-katana.jpg`, `/showcase/kitchen-wabi.jpg`.

## Ограничения

Максимум фото на dkv33.ru — около 1600 px по длинной стороне. Для печати
нужны исходники от магазина/производителя. Цены плитки не переносились.
