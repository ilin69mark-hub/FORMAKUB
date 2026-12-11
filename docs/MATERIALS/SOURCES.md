# Источники текстур

## CC0 (public domain)

### Пол
- **WoodFloor040** — ambientCG
  - https://ambientcg.com/view?id=WoodFloor040
  - файлы: `public/textures/floor/woodfloor040-{color,normal,roughness}.jpg`; микрофаска — `woodfloor040-color-bevel.jpg` (производная от color/roughness); плитки ЛамПлит `lamplit-<id>-plank-tile.jpg` собраны из фото декора (4 плашки в ряд × 6 рядов по 120×20 см; для 2613/K051/2621 фото повёрнуто на 90°, чтобы волокно шло вдоль плашки) + общие `lamplit-plank-{normal,roughness}.jpg`
  - лицензия: `public/textures/floor/LICENSE.txt`

### Дерево корпуса/фасадов
- **Wood066** — ambientCG
  - https://ambientcg.com/view?id=Wood066
  - файлы: `public/textures/materials/wood066-{color,normal,roughness}.jpg`
  - применяется к декорам `oak`, `walnut`, `ash`; цвет задаётся финишем.

### Камень столешниц
- **Marble012** (светлый) — ambientCG
  - https://ambientcg.com/view?id=Marble012
  - файлы: `public/textures/materials/marble012-*`
  - `calacatta`, `marble`, `light`, `ash`
- **Marble020** (тёплый светлый) — ambientCG
  - https://ambientcg.com/view?id=Marble020
  - файлы: `public/textures/materials/marble020-*`
  - `snow`
- **Marble016** (тёмный) — ambientCG
  - https://ambientcg.com/view?id=Marble016
  - файлы: `public/textures/materials/marble016-*`
  - `graphite`, `basalt`, `dark`

Общая лицензия: **CC0 1.0 Universal**
https://creativecommons.org/publicdomain/zero/1.0/
`public/textures/materials/LICENSE.txt`

## ЛамПлит (Ультрадекор / Kronospan)

Фото образцов ЛДСП с сайта поставщика: https://lamplit.group/vladimir/15-ldsp; берутся `large_default` 1400×1400 (не thumbnail), кроп 1.2% + unsharp.
Для 3025PR, K001PW, K003PW и ЛМДФ K001–K004 — официальные фото UltraDecor (ultradecor.com, product pages `melamine-faced-pb`, `melamine-faced-mdf`, `lhdf`): 1893×2560 → 2048².

- файлы: `public/textures/materials/lamplit-{3025pr,3356pr,3354pr,k003pw,9459pr,k001pw}.jpg`
- нормали/шероховатость — нейтральные `wood066-*` (CC0)
- декоры и карточки: `docs/MATERIALS/LAMPLIT.md`
- плитка фартука: `public/textures/tiles/dkv-*.jpg` — фото товаров «Дом Керамики» (dkv33.ru), полноразмерные изображения карточек, повёрнутые под фактический размер; см. `TILES.md`. Права у магазина/производителей.
- столешницы Ультрадекор: `public/textures/materials/lamplit-ct-*.jpg`; исходники — `large_default` (1400×1400) карточек, не thumbnail; кроп 1.2% + unsharp; repeat 0.4 (2,5 м)
- ламинат Eurohome: `public/textures/floor/lamplit-*.jpg`
- ЛМДФ Ultra M: `public/textures/materials/lamplit-lmdf-*.jpg`
- МДФ ПВХ: палитра дополнена декорами ЛДСП (3025PR, 3356PR, 162PE) и
  цветами Favorit 2.0 (096 UM, 514 UM, 7045 UM, 7166 UG, Макиато,
  Дымчатый Зелёный, Сумеречный Голубой); для 3025PR/3356PR/K001/K003
  используются фото ЛДСП, K002/K004 — ЛМДФ. Источники:
  https://lamplit.group/vladimir/15-ldsp,
  https://lamplit.group/vladimir/136-lmdf-ultra-m,
  https://lamplit.group/vladimir/117-favorit-20-ultradekor,
  https://lamplit.group/vladimir/13-plenka

Это **не CC0**: права у производителя/поставщика. Использование — в рамках
работы с ЛамПлит; публикация/передача — после письменного подтверждения.
Цены ЛамПлит пока не переносились, действуют базовые тарифы ЛДСП.

## HDRI окружения

Студийный HDRI для IBL-отражений: **Poly Haven — studio_small_08** (CC0).
- файл: `public/textures/env/studio_small_08_1k.hdr` (1K, Radiance HDR)
- лицензия: `public/textures/env/LICENSE.txt`, CC0 1.0
- источник: https://polyhaven.com/a/studio_small_08
- используется в `Environment` с PMREM 512/256/128; фон сцены — отдельный градиент.

## Замечания
- Это 1K JPG-производные (albedo/normal/roughness), уменьшенные для веба.
- Для всех фототекстур (шпон, камень, ЛамПлит) цвет материала в 3D белый,
  чтобы фото не тонировалось hex-цветом; sRGB-цвета остаются для однотонных
  декоров и процедурных текстур.
- Для ЛамПлит/ЛМДФ/столешниц без normal-map в 3D строится производная
  Собель-normal 512² из цветной карты (микрорельеф, без чужих нормалей).
