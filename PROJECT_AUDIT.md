# PROJECT_AUDIT

Record of audit findings with evidence. Only findings proven in this repository are recorded; suspected issues are labelled.

---

## A-2026-12-11d · «Не удалось рассчитать стоимость»: в прайсе не было работ новой техники

- Симптом: панель конфигуратора показывает «Не удалось рассчитать стоимость. Обновите страницу.»; кухня не считается, шкаф считается.
- Причина: релиз 10.12 добавил 4 работы (`v2.work.dishwasherInstall`, `washingMachineInstall`, `fridgeInstall`, `wasteBinInstall`) и 4 типа модулей, но published-версия в SQLite осталась `price-demo-2026-04` (03.12, 238 позиций, без этих работ), а пресетов `kitchen:dishwasher` / `washingMachine` / `underFridge` / `waste` не было. В `v2/kitchen.ts` ставка запрашивалась даже при нулевом количестве, поэтому 422 получала любая кухня.
- Исправление: `workCost()` пропускает запрос при `count = 0`; `PRICING.version` → `demo-2026-05`; `v2.work.bracketInstall` исключён из импорта как осиротевшая позиция (сумма сохраняется из истории); live-publish добавляет все отсутствующие пресеты `KITCHEN_MODULES`. В томе `formakub_app-data` импортировано 9 PriceItem, добавлены 4 пресета, опубликована `price-demo-2026-05` (seq 6, snapshot 247); `price-demo-2026-04` → superseded. Бэкап: `live-backup-20261211T180616.db`.
- Проверка: live preview легаси-кухни `p0000000` — 200 / **223 800 ₽**, дефолтной кухни — 200 / **214 400 ₽**, 4 новых типа — 200 (40 300 / 40 300 / 40 100 / 39 200), шкаф — 125 800 ₽; headless Chrome на `/configurator/kitchen` и `/configurator/wardrobe` текста ошибки не содержит. `vitest` 185 файлов / 1929 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.
- Остаточный риск: Docker-образ не пересобран, поэтому код `workCost` / `demo-2026-05` / исключения импорта ещё не в контейнере; live-расчёт работает на данных. При следующей сборке изменения применятся.

## A-2026-12-11c · Потолок читался серым

- Симптом: потолок комнаты в WebGL серый, нужен белый матовый «как натяжной».
- Причина: потолок — `MeshStandardMaterial` `#f4f1ea`; нижняя грань смотрит вниз и получает земляной цвет `HemisphereLight` `#3a322a`, тёмный низ environment-карты и AgX tone mapping в OutputPass. Освещённость нижней грани низкая, поэтому белый материал выходил серым.
- Исправление: `KitchenRoom` переведён на `MeshBasicMaterial` с HDR-белым `(2.4, 2.36, 2.3)` и `toneMapped:false`: после AgX получается мягкий `#f7f6f2`, без спекуляра, env и теней. Стены/плинтус не тронуты.
- Проверка: WebGL-скриншот `ceiling-hdr.png` (ровный светлый потолок), Docker 3000 после пересборки; полный `vitest` 185 файлов / 1929 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.

## A-2026-12-11b · Ручка ПММ стояла у правого края

- Симптом: у посудомоечной машины ручка фасада справа, а должна быть по центру; высота при этом верная.
- Причина: ПММ — одиночная створка нижнего ряда, общее `lowerDoorAnchor(0, 1)` возвращает `right`. В 2D вдобавок спецветка `isFacadeOnlyAppliance` ставила `rowStart ? "right" : "left"`, вообще не используя общее правило. В 3D та же ветка `lowerDoorAnchor` в `axonometric`.
- Исправление: `dishwasherAnchor()` (`align: "center"`, `edge: "top"`, `insetCm: 4`); в `KitchenScene` и `axonometric` для `module.type === "dishwasher"` ставится `center`. Высота не менялась — `HANDLE_EDGE_OFFSET_CM` 7,6 см. `bar`/`knob` центрируются, `profile` остаётся полнопрофильной канавкой.
- Проверка: `handle-placement.test`; `KitchenScene.render.test` — bar `142.95…156.95`, центр 149.95 при фасаде 120–180; `axonometric.test` — центр ручки = центру корпуса, верх 7,6 см; полный `vitest` 185 файлов / 1929 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; Docker 3000 проверен.

## A-2026-12-11a · Разрыв волокна внутри створки и боковины пенала

- Симптом: верхний фасад пенала и его боковина выглядят как две детали; волокно рвётся по горизонтали/вертикали внутри одной двери и одной боковой панели. Геометрически пенал — один корпус и одна створка (`axonometric.ts`, один `modelBox`; `panelQuad` на всю высоту), значит линия не является стыком модулей.
- Причина: UV фасада/корпуса — мировые (`threeAdapter.ts`, `uvFor`: координата × 0.01), а карты небесшовные. Lamplit тайлился `repeat=0.5` (2 м), процедурные — `repeat=1` (1 м); граница 150/200/100 см попадала внутрь высокой дверцы (220–277 см) и боковины. Дополнительно `texture.center=(0.5,0.5)` при `rotation=0` давал сдвиг на полтайла.
- Исправление: Lamplit и процедурные фасад/корпус/цоколь — тайл `0.36` (≈278 см, больше максимального пенала 277 см); для небесшовных карт `MirroredRepeatWrapping` (цвет, normal/roughness, derived normal), бесшовный ambientCG Wood066 не зеркалится; `center=(0,0)` без поворота, `(0.5,0.5)` только для поворота.
- Проверка: `textureTiling.test`, `materialTextures.test`, `threeAdapter.test` — 54 PASS; полный `vitest` 185 файлов / 1926 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; WebGL 3001 — пенал 220 + СВЧ, Lamplit 3025PR и процедурный декор, шва внутри двери/боковины нет.

## A-2026-12-08d · В пенале не читались зазоры «фасад — техника»

- СВЧ и духовка в пенале — `role="tech"`, а `addFacadeGapStrips` строит полосы только между двумя `role="panel"`, поэтому общий механизм их пропускал. Вместо этого слоты рисовали `gapStrip` цветом `seam` (`#b7b4af`, светлый) на плоскости фронта прибора.
- Верхняя дверца над техникой была короче линии слота на 4 мм (`upperHeight = upperBottom − upperTop − 0.4`), а фронт СВЧ начинается ещё на 2 мм ниже линии — над прибором получалась светлая щель 6 мм, а не 2 мм.
- Исправление: убран лишний отступ 4 мм (низ дверцы — на линии слота, зазор 2 мм); полоса строится по фактическим кромкам соседних створок на плоскости фасада. Новая роль `applianceGap` (`#4a4640`, без освещения) — тёмная, но светлее чёрного фронта техники, иначе не видна на стекле. В 2D те же 2 мм и затемнение `#4a4640`.
- Проверка: `axonometric.test` — 2 полосы по 2 мм, привязаны к кромкам створки и прибора, светлого шва нет; `threeAdapter.test` — материал и геометрия; полный `vitest` 180 файлов / 1866 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; live WebGL — полоса RGB ≈ 74,70,64, Canvas и 2D — линия `#4a4640`.

## A-2026-12-08c · Щели между фасадами были светлыми

- Тёмная подложка `reveal` лежала на корпусе в 19 мм позади лицевой плоскости. В зазоре 2 мм были видны светлые торцы створок (`edge`/`edgeBand` в цвете фасада) и корпус. На экране 2 мм меньше пикселя, поэтому фронты сливались; в Canvas дополнительно рисовалась тонкая обводка панели.
- Первая попытка (исправлена): сплошную подложку подняли к лицевой плоскости, а все торцы затемнили. Это дало чёрную рамку у каждой створки — сверху/снизу верхних шкафов, по внешним торцам ряда и по всей высоте пенала, даже где соседнего фасада нет.
- Итоговое исправление: `addFacadeGapStrips` строит тёмные полосы только по фактическим парам фасадов (общая плоскость, зазор 0,2–4,5 мм, пересечение длин) на 0,1 мм позади лицевой плоскости. `AxFace.gapEdges` помечает интервалы торцов, смотрящих в зазор; `addPrism` затемняет только эти участки. У пенала рядом с базой тёмное идёт лишь на 84,6 см от низа. `edge`/`edgeBand` возвращены в цвет фасада, полная подложка за фасадами стала ролью `body`. Ширина зазора не менялась; накладных полос на лицевых плоскостях нет.
- Проверка: `axonometric.test` — полоса только в стыке 59,9–60,1, у пенала интервал 0–84,6 см, у одиночного верхнего шкафа полос и `gapEdges` нет; `threeAdapter.test` — `reveal` у лицевой плоскости, торцы в зазоре уходят в `reveal`, в `edge`/`edgeBand` их нет; полный `vitest` 180 файлов / 1865 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; live WebGL — стыки тёмные (RGB ≈ 41,36,31), бок пенала выше базы белый, внешних чёрных полос нет.

## A-2026-12-08b · Линия ручек зависела от числа ящиков

- `handleEdgeOffsetCm(config)` возвращал 36 % высоты верхнего фронта блока ящиков. Высота фронта = `(84,6 − 0,2·(n−1)) / n`, поэтому линия менялась: 2 ящика → 15,2 см, 3 → 10,1 см, 4 → 7,6 см. Отступ использовали все модули в 2D и 3D, из-за чего ручки двигались у всей кухни при смене количества ящиков.
- Исправление: линия заморожена по состоянию «4 ящика» — `HANDLE_EDGE_OFFSET_CM = 7.6`; `handleEdgeOffsetCm` удалён. В 2D фронтам стопок передан `anchor {center, top}`; в 3D им проставлен `handleEdge: "top"`, чтобы использовался общий offset, а не `panel.height * 0.36`. Ящик под духовкой в hobOven (`handleEdge` не задан) сохранён как исключение.
- Проверка: `vitest` 180 файлов / 1860 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; live (база + блок ящиков, handle `bar`): y ручки базы и верхнего ящика = `184.8` при 2, 3 и 4 ящиках, дельта 0; 3D без JS-ошибок.

## A-2026-12-08a · Ручки нижнего углового модуля

- Нижний угол 3D строится отдельным блоком, а не через `addModuleFaces`. Его `addHandles` не получал `handleEdgeOffsetCm(config)`, поэтому после перевода обычных модулей на общую линию ручек угол остался на фиксированных 10,1 см. При блоке ящиков на 2 фронта база использует 15,2 см — ручки угла оказываются выше на 5,1 см.
- Дополнительно панель угла строилась с `y=0, height=frame.height`, без обычного 2-мм верхнего/нижнего зазора фасада, что добавляло ещё 2 мм.
- Исправление: в блоке угла вычисляется `cornerHandleOffset` и передаётся в оба `addHandles`; панели угла вставлены на `FACADE_EDGE_GAP_CM` со всех сторон. 2D не менялся — там общий путь уже использует `handleEdgeOffset`.
- Проверка: полный `vitest` 1861 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; live (угол + база + 2 ящика, handle `bar`): 2D-ручки `c=192.4`, `b=192.4`, `d=192.392`, фасады `c/b/d` — `y=177.2`; 3D Canvas без ошибок.

## A-2026-12-07w · Ручка нижнего фасада пенала с техникой

- В appliance-режиме нижняя дверца/ящик пенала попадала в 3D-ветку `tallDoor`, поэтому получала вертикальную ручку. Ящик под духовкой дополнительно ставил скобу на 36 % высоты, а не на линию базы.
- Исправление: нижняя дверца и верхний ящик нижней стопки помечены `handleEdge: "top"`; используется общий `handleEdgeOffsetCm(config)` вместо константы. В 2D те же панели рисуют горизонтальную ручку с `anchor edge=top`.
- Обнаружено сопутствующее расхождение: 3D ставил все ручки на 10,1 см, а 2D при блоке ящиков — на 36 % верхнего фронта (например, 15,2 см для двух ящиков). Теперь 3D получает тот же динамический отступ, поэтому база, блок ящиков и пенал совпадают и между видами, и по линии.
- Нижняя дверца appliance-пенала зеркалится на левую сторону: в 2D и 3D задан `handleAlign: "left"` вместо наследования `pannalHandleAlign`. Верхняя дверца не меняет сторону.
- Обычный пенал без техники не затронут: там остаётся вертикальная ручка.
- Остаточная разница с базой в СВЧ-пенале — 2 мм верхнего зазора базовой створки под столешницей; визуально линия общая.
- Проверка: полный `vitest` 1859 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; live draft (без духовки, СВЧ, пенал первым) — нижняя ручка `64.3–78.3` при фасаде `60.3–119.7`, верхняя `101.75–115.75`, вертикальных нет; 3D Canvas без ошибок.

## A-2026-12-07v · Видимые зазоры техники

- Зазоры 2/5/2 мм уже были геометрически верными, но фронтальные полосы использовали `tech` — тот же тёмный материал, что и стекло приборов. Поэтому между приборами и до ящика зазор визуально отсутствовал; сверху он был виден из-за светлой дверцы.
- Исправление: 3D-полоса зазора стала объёмной (`front` + две боковины) и использует `seam` (светло-серый); 2D рисует явные полосы `#b7b4af` высотой зазора.
- Боковины шва теперь видны с торца, а не только с фронта. Размеры/расчёт не изменились.
- Проверка: live `uc83mgrs` — полосы 0.2 / 0.25+0.25 / 0.2 см; 3D WebGL без ошибок; полный 1853 PASS.

## A-2026-12-07u · Фасад пенала разбит под технику

- Полноразмерная базовая створка пенала строилась на всю высоту, а приборы/ящик/верхняя дверца рисовались поверх. В зазорах между приборами был виден фасад, а не тёмная ниша.
- Исправление: для `pannal.mode === "appliances"` базовая створка не добавляется; в 3D/2D строятся отдельные нижняя и верхняя панели, приборы — своими фронтами. Тёмная подложка `reveal` остаётся за зазорами.
- Верхняя панель теперь полноценная (раньше — только ручка и линия), поэтому удалена отдельная `pannalUpperPanel`-ручка.
- Режимы `fridge` и `plain` не менялись.
- Проверка: тест отсутствия полноразмерной панели; live `uc83mgrs` — панели 25.1/89.4 см вместо 220, 3D без ошибок; полный 1853 PASS, 4 skip.

## A-2026-12-07t · Зазоры техники 2 / 5 / 2 мм

- Раньше один зазор `0.2` применялся симметрично к каждому прибору, поэтому между двумя приборами получалось 4 мм. Теперь зазоры задаются по границам слота.
- `PannalSlot.bottomGapCm/topGapCm`: нижний край 2 мм, между приборами по 2,5 мм (всего 5 мм), верхний край 2 мм. В рендере важно учитывать инверсию локальной оси: `topGap` смещает верхний край (slotY), `bottomGap` ужимает нижний.
- 2D/3D используют одни и те же значения; тёмные полосы в зазорах заполняют те же границы.
- Проверка: pannal.test и axonometric.test; live `uc83mgrs` — 2D-зазор 0.5 см, 3D без ошибок.

## A-2026-12-07s · Лицевая панель техники по внешней ширине

- Встроенная техника: корпус по внутреннему проёму, лицевая панель — по внешней ширине фасада и толщиной фасада; боковина панели доходит до торца корпуса. Ранее панель была у́же модуля на 2,5 мм с каждой стороны, и в эту полосу была видна базовая створка.
- Исправление: внутренний корпус прибора — по внутреннему проёму; лицевая панель — `x=0`, `width=facadeWidth`, толщина `panelThicknessCm`, чуть впереди базовой створки. Выступа за габарит нет; `APPLIANCE_SIDE_OVERLAP_CM` удалён.
- Торцы панели и внутреннего корпуса — роль `tech`, как фронт. Задняя кромка панели на 0,2 мм уже передней: микро-скос убирает копланарность с боковиной корпуса и мерцание.
- 2D: внешние прямоугольники приборов на полную ширину модуля; внутренние элементы (стекло, панель управления) не расширялись.
- Проверка: тест внешней панели 60 см и боковин `tech` на границах панели; live-проект `uc83mgrs` (духовка low + СВЧ), 2D-фронты 60 см, 3D WebGL без ошибок; полный 1853 PASS, 4 skip.

## A-2026-12-07r · Мягкий шов у пенала

- Предыдущий явный шов был на передней плоскости пенала, поэтому выглядел как линия на его фасаде. Пенал глубже верхнего ряда, и полоса оказывалась на 20 см впереди шкафа.
- Исправление: шов теперь на плоскости верхнего шкафа (`upperDepth + panelThickness`), 0,2 см, мягкий `seam`; 2D-линия смещена внутрь шкафа и ослаблена до 0,3 px / 0,24 opacity.
- Шов остаётся только на стороне реального соседства с `tall/oven`, с учётом зеркала. Верхний-верхний стык не меняется.
- Проверка: 3D-тест фиксирует y<55 (плоскость шкафа, не пенала), x 59,9–60,1; live-проект `az2a4y6a` — `x=119.75`, stroke 0.3, opacity 0.24; полный прогон 1853 PASS, 4 skip.

## A-2026-12-07q · Только HD-режим графики

- Пользовательский выбор качества (`HD / Баланс / Быстро`) удалён. 2D Canvas и 3D WebGL теперь всегда используют настройки high; переключатель Canvas/WebGL — это выбор бэкенда, не качества.
- В Canvas: `qualityFactor 1.25`, минимум `1.5`, финальный `quality: "high"`. Внутренний черновой кадр при движении камеры остаётся низкодетальным, чтобы не терять отзывчивость; это не режим.
- В WebGL: DPR 1.25–1.75, antialias, env 512/0.45, shadow 2048, contact 1024, полные интенсивности, GTAO/bloom/SMAA/grade. `performance/balanced` настройки удалены.
- Риск: на слабом GPU HD может быть тяжелее; черновой кадр смягчает взаимодействие. WebGL1 по-прежнему рендерит напрямую без composer.
- Проверка: live :3000 без кнопок качества; Canvas fallback 1.5×, WebGL DPR 1.25; полный 1853 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS.

## A-2026-12-07p · Шов «верхний шкаф — пенал»

- Пенал (`tall/oven`) живёт в нижнем ряду, поэтому `upperRowEnd`/`upperRowStart` не считали его соседом. Верхний шкаф у пенала получал `rowEnd`, `seam` не рисовался; при этом пенал глубже верхнего ряда, и его фасад перекрывал обычный зазор. Отсюда отсутствие чёткой линии на стыке.
- Исправление: `upperTallNeighbors` по координатам определяет полновысотного соседа; 3D учитывает его в `rowStartOf`/`rowEndOf` (включается существующий `seam` и соседний зазор), 2D передаёт флаги в `renderUpperModule`.
- Дополнительно рисуется явный шов: 2D — тёмная линия 0,5 px; 3D — `reveal`-полоса 0,4 см на передней плоскости пенала в высоте верхнего шкафа. Это работает независимо от глубины пенала.
- Ограничение: шов визуальный, размеры/расчёт не меняются. Тест стороны B теперь исключает `reveal` из контроля minY.

## A-2026-12-07o · 2D/3D: общий план угла

- 2D-фасад стороны/основной стены использует `buildWallFacadeConfig` и общие видимые ширины угла; 3D использует сырые `corner`/`wallCorner` размеры. Если `wallCorner.cornerSide` (110) отличается от `corner.cornerSide` (130), верхний ряд стартует на 20 см раньше нижнего — вытяжка уезжает относительно плиты.
- Исправление: `alignCornerPlan` связывает верхний `wallCorner` с нижним `corner` по `width`/`cornerSide`; `patchModule` синхронизирует оба угла. Это меняет независимые размеры верхнего угла — осознанное правило единого плана угла.
- 2D использует общие видимые ширины (min по глубинам), 3D — общий исходный план; абсолютные отступы от угла могут отличаться из-за разной глубины ног, но относительное положение вытяжки/плиты совпадает.
- Регрессия: `scene-alignment.test.ts` 3 PASS; тесты `axonometric` обновлены. Полный прогон 180 файлов / 1851 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS; браузер: 2D сторона B `hob-side`/`hood-side` центры 150 = 150, `wallCorner.cornerSide` после загрузки 130.

## A-2026-12-07n · Верхняя линия верхнего ряда и пенала

- Ступенька была не ошибкой 3D-геометрии, а разной точкой отсчёта: `module.height` пенала — полная высота от пола, `module.height` верхнего шкафа — только высота шкафа. Верх шкафа = `kitchenLowerTotalHeightCm + wallGapAboveCountertop + height`.
- `maxUpperHeight` использовал `MODULES.tall.maxHeight` (277), поэтому верхний ряд мог «перерасти» фактический пенал (например, 250). Это заменено на фактический максимум `tall/oven`.
- Новый ползунок задаёт верхнюю линию от пола; высота шкафа может быть дробной (96,4 см), поэтому линия 250 совпадает точно, без целочисленного округления. Дефолтная конфигурация 220/225,6 теперь явно показывает разницу +5,6 см и кнопку «Выровнять».
- При изменении нижнего ряда/цоколя верхняя линия сохраняется; при уменьшении пенала ниже линии верхний ряд подрезается, при увеличении не тянется.
- Ограничение: если пользователь хочет намеренно верхний ряд выше пенала, новый максимум по фактическому пеналу это запретит; это осознанное правило ровной верхней линии.

## A-2026-12-07m · Цвета корпуса и фасадов по уровням

- Уровни: `floor` (низ, включая угол/технику), `upper` (верх), `tall` (пеналы/`oven`). Материал и толщина фасада общие; различаются только декоры корпуса и фасада.
- Новые декоры необязательны и наследуют глобальные; `normalizeKitchen` снимает неизвестные, скрытые и совпадающие с глобальными значения, поэтому старые проекты и сохранения не ломаются.
- Цена считается по декору каждого модуля: ЛДСП, фасад, кромки 0,4/1/2 и ящики. Если в админке у декоров одна ставка, итог не меняется — это ожидаемо, а не ошибка; тест с разными `materialPrices` подтверждает пересчёт.
- 3D использует отдельные материалы-ключи с суффиксом уровня; 2D-фасад — отдельные градиенты по уровням; 2D-аксонометрия и план — цвет по модулю. Немодульные элементы (столешница, стена, плитка, цоколь) не меняются.
- UI при включённых уровнях скрывает глобальные выборы «Цвет корпуса» и «Покрытие фасада», чтобы не было двух конкурирующих мест настройки. Материал фасада (два активных: ЛДСП и МДФ ПВХ) и толщина остаются общими.
- Ограничение: индивидуальный цвет одного модуля вне уровня не поддерживается (только группы «низ/верх/пеналы»); это соответствует выбранному UI.

## A-2026-12-07l · Мойка в угловом модуле

- Угловой модуль L-образный: свободная часть ноги = длина − толщина второй ноги. Для 90×90 это ~34 см, поэтому стандартная мойка 50 см требует удлинить одну сторону примерно до 110–120 см. Это ограничение выведено в подсказку, а не скрыто.
- Принято решение владельца: автоматически ставить мойку в более длинную свободную ногу, показывать полный набор габаритов/положения, при включении очищать и скрывать полки.
- Вырез и чаша строятся в координатах столешницы; вырез добавляется и в угловую плиту, и в полосу ноги, чтобы не оставалось «моста» между прямоугольниками. Смеситель ставится у стены на выбранной ноге.
- Взаимная блокировка реализована на трёх уровнях: `canAdd("sink")`, disabled-switch в карточке угла и валидация (`sink + cornerSink ≤ 1`). Старые конфигурации без поля `cornerSink` читаются как раньше.
- Расчёт: угловая мойка учитывается в `sinkCount`, поэтому вырез/установка/герметизация и `countertop.cutouts` считаются без отдельных ставок. Для v1 добавлен только `kitchen.sinkCutout` — установка мойки в v1 не тарифицировалась и раньше.
- Ограничение: «полный набор как у модуля мойки» реализован как габариты + положение; фасады/секции хранения под мойкой не дублируются, т.к. у угла своя фасадная модель, а полки по решению очищаются.

## A-2026-12-07k · «Плита + духовка» при духовке в пенале

- Ранее `canAdd("hobOven")` запрещал модуль, если духовка уже выбрана в пенале, а `addModule` не умел создавать hobOven без духовки. В результате сценарий «духовка в пенале + отдельная плита» был невозможен.
- Теперь при духовке в пенале hobOven добавляется как плита (`hobOvenOven: false`, 2 ящика, 0 полок); без духовки в пенале — прежний вариант с духовкой.
- UI-селектор духовки блокируется существующим `pannalWithOven`, текст подсказки остаётся.
- Валидация разделена: любая плита (hob или hobOven) одна; духовка (пенал/oven или hobOven с духовкой) одна. Ранее hobOven без духовки не учитывался в лимите плит, поэтому проходило сочетание с отдельным hob.
- Fallback: `hobOvenAddOverrides` — чистая функция, покрыта тестом вместе с JSON save/load и расчётом.

## A-2026-12-07j · Опоры: вариант B и чистый Geometry QA

- **Решение:** таблица владельца — источник истины. `standard.maxSpanCm` 60 → **72** (4 опоры до 80 см дают 72 см), `heavy.maxSpanCm` 45 → **55** (3 опоры пеналов до 120 см дают 55 см). Расстановка 4/5/6 опор и цена не менялись.
- **QA:** `checkSupports` теперь смотрит на `systemId` модуля и берёт минимум из пользовательского и системного лимита; в QA-layout добавлен `systemId`; suite version `geometry-qa/1.1.0`.
- **Генератор:** `buildPlan` отфильтровывает конфигурации, не проходящие `validateConfig`; invalid-шум (бутылочница в мойке, пары <80 см) больше не попадает в отчёт.
- **Результат:** 3620 конфигураций, **0 ошибок, 0 invalid**, все passed (geometry 1983 / combination 654 / stress 983). До решения B было 779 `SUPPORT_SPAN` + 1385 скрытых heavy-нарушений.
- **Проверки:** `npm test` 176 файлов / 1821 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS. Отчёт: `docs/GEOMETRY_QA_REPORT_2026-12-07.md`.

---

## A-2026-12-07i · Geometry QA: крупный прогон, опоры и пролёты

- **Прогон:** 3656 конфигураций (geometry + combination + stress, deep, 2000 тестов на группу, 1000 случайных, seed 20261207). Результат: 2902 passed / 718 failed / 36 invalid. Все геометрические ошибки — `SUPPORT_SPAN` (779).
- **Причина 1:** `legsPerModule` ставит 4 опоры при ширине ≤80 см, а `maxSpanCm = 60`: для base/drawers/hob/sink 70–80 см фактический пролёт 62–72 см.
- **Причина 2:** у моек 100–115 см опора под перегородкой смещает центральную опору; пролёты 60,1–71,9 см.
- **Причина 3:** QA использует глобальный `config.supports.maxSpanCm` (60) и не учитывает систему модуля; для пеналов/техники heavy-лимит 45 см. Диагностика выявила ещё 1385 нарушений (tall/hobOven, 47,5–55 см), итого 2164.
- **Invalid (36):** 34 конфликта бутылочницы 20/30 см с зоной мойки; 2 пары с общей шириной <80 см. Это QA-генератор/валидация, не падения геометрии.
- **Вывод:** противоречие «таблица владельца 4 опоры до 80 см» vs «maxSpan 60 см» требует решения владельца; от него зависят расстановка опор, цена и тесты. Отчёт: `docs/GEOMETRY_QA_REPORT_2026-12-07.md`.
- **Проверки:** unit `checks.test.ts` PASS; полный прогон 176 файлов / 1818 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.

---

## A-2026-12-07h · Встроенная вытяжка: фиксированные 60 см

- **Причина:** `clampUpperWidths()` подрезал и растягивал верхние модули без учёта того, что встроенная вытяжка имеет фиксированную ширину 60 см. После включения галочки ширина могла измениться, и валидация выдавала ошибку «ширина фиксируется на 60 см».
- **Решение:** в `kitchenLayout.ts` вытяжка стала несжимаемым модулем: `clampUpperWidths` не меняет её ширину, учитывает 60 см при подгонке соседей, переносит в следующий пролёт при нехватке места и не растягивает остатком. `KitchenPanel.patchModule` принудительно ставит 60 см и снимает полки/зоны. `normalizeKitchen` приводит старые проекты к 60.
- **Проверки:** `kitchenLayout.test.ts` +5, `validation.test.ts` +1, `hood-width.test.ts` +2; полный прогон 175 файлов / 1817 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.

---

## A-2026-12-07g · Человеческая CRM и магазин (STORE-1)

- **Причина:** раздел «Проекты» показывал `schema/calc/price/rulesSnapshot/composition/диагностика`, навигация жила только на обзоре, магазина и заказов не было; владелец просил человеческие названия, графики, таблицы, уведомления и управление магазином.
- **Решение:** постоянное боковое меню (Обзор, Заявки, Проекты, Магазин, Цены, Уведомления, Настройки и система); технические разделы — в «Настройках и системе». Дашборд с KPI и SVG-графиками без новых зависимостей. Магазин: товары/заказы/настройки витрины, корзина в localStorage, оформление с созданием заказа и заявки в CRM. Заявки — воронка/таблица. Проекты — человеческие колонки, версии убраны в карточку/инспектор.
- **Решения владельца:** оплата отмечается вручную, доставка согласуется с менеджером, складской учёт не ведётся, корзина нужна.
- **Ограничения:** онлайн-оплаты нет; уведомления о новых заказах пока не в outbox; право магазина — `catalog.write` (следующий шаг — `store.write`); контент витрины ограничен настройками и товарами.
- **Проверка:** `store/service.test.ts` 7 PASS, `api/store/orders/route.test.ts` 3 PASS; полный прогон 174 файла / 1810 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.

---

## A-2026-12-04f · Реструктуризация цен по доменам

- **Причина:** `/admin/materials` был read-only CatalogItem-дампом, hardware/lighting — read-only CatalogSection, production дублировал seed-ставки и вёл в старый общий прайс, а `/admin/prices` смешивал версии, публикацию и все таблицы цен.
- **Решение:** пять вкладок по доменам — «Версии и публикация», «Материалы», «Фурнитура и крепёж», «Освещение», «Работы и правила». Материалы — прежний редактор; hardware/lighting/production — редакторы PriceItem по группам; production оставлен без seed-таблиц, только работы/операции + правила/состав.
- **Проверки:** typecheck/lint PASS; 1761 test PASS; nav smoke 31/31; live materials 27 / hardware 40 / lighting 27 / production 84, 0 empty; Docker health 200.

---

## A-2026-12-04e · Цоколь: цвет корпуса/фасадов, единая ставка не нужна

- **Причина:** v2 считал ЛДСП-цоколь по фасадной ставке, МДФ — по `v2.facade.mdf.16`, а в конфигураторе предлагал «Эмаль матовая»/«Плёнка ПВХ» и отдельный выбор исполнения. Это дублировало цены материалов и не соответствовало цвету корпуса/фасадов.
- **Решение:** ЛДСП-цоколь = `v2.material.ldsp16.<bodyFinish>` + `v2.edge.2.<bodyFinish>`; МДФ ПВХ = `v2.facade.mdf_pvc.16.<facadeFinish>`; пластик без изменений. В конфигураторе выбор исполнения только у пластика; в админке «Цоколь» только 2 строки пластика.
- **Проверки:** typecheck/lint PASS; 1761 test PASS; nav smoke 26/26 (plinth UI: body/facade colors, no enamel); live — Цоколь 2/0 empty, active 154 / archive 123; Docker health 200.

---

## A-2026-12-04d · Материалы: архив отдельной вкладкой

- **Причина:** вкладка «МДФ» и скрытые декоры показывались среди действующих материалов; это засоряло список и путало с актуальной палитрой.
- **Решение:** «МДФ» убран из категорий; все `hidden`/legacy-варианты (включая весь МДФ) собраны во вкладке «Архив». Действующие категории фильтруют `hidden=false`.
- **Проверки:** live — active 157 / archive 123, 0 пустых цен; `npm test` 1760 PASS; typecheck/lint PASS; Docker health 200.

---

## A-2026-12-04c · Цены материалов: варианты по каждому декору

- **Причина (доказано кодом):** цена зависела от материала и толщины, но не от декора: v2 kitchen использовал `v2.material.ldsp16` и `v2.facade.<family>.<mm>` без `finishId`; v1 — `catalog.*.ratePerSqm`. `Finish` не содержал цены.
- **Решение:** `rules.materialPrices[variantKey]` + fallback на базовую ставку; 277 вариантов из content (кромка — 15 LDSP-деколоров × 0,4/1/2 мм); страница `/admin/prices/materials` с 6 категориями; API merge; v1/v2 engine resolution; построчный diff.
- **Проверки:** typecheck/lint PASS; 1760 tests PASS; nav smoke 25/25 (материалы: 5200, save, persist); live 6 категорий — 277 строк, 0 пустых; Docker health 200.
- **Остаток:** в рабочем томе нет draft — страница read-only до создания черновика; plinth/edge v1 — только там, где движок реально читает override.

---

## A-2026-12-04b · Экономика проекта: автозаполнение клиента и сетка формы

- **Причина (доказано кодом):** карточка проекта передавала в форму только `project.customer`, который у проектов из конфигуратора пуст; данные связанной заявки (`lead.customer.name/phone/contact`) не использовались. В сетке формы после «Дата договора» стоял пустой `<div />`, из-за чего «Цена продажи» уезжала в отдельный ряд.
- **Решение:** `resolveProjectCustomer()` (project snapshot → phone заявки → contact заявки); заголовок и форма используют результат. Сетка перестроена в 3 ряда по 2 поля: Клиент/Телефон, Себестоимость/Цена продажи, Номер/Дата договора; комментарий — на всю ширину.
- **Проверки:** typecheck/lint PASS; `npm test` — 1752 PASS; nav smoke — **19/19** (включая prefill и проверку `getBoundingClientRect` выравнивания); Docker health 200.

---

## A-2026-12-04 · Возвраты в админке: жёсткие ссылки → BackLink

- **Причина (доказано кодом):** 10 локальных кнопок возврата были обычными `<Link href="/admin/...">` и игнорировали источник перехода: карточка заявки, инспектор, диагностика правил/проекта, модуль (кухня/шкаф), QA-запуск, 4 подстраницы проекта. Глобальная кнопка и карточка проекта уже использовали историю.
- **Решение:** все локальные возвраты переведены на `BackLink` (`router.back()` + fallback на родительский раздел); для страниц с несколькими входами подпись `← Назад`. Подстраницы проекта сохранили `← Назад в проект`.
- **Проверки:** `npm run typecheck`, `npm run lint` — PASS; `npm test` — 167 файлов / 1750 тестов PASS; `SMOKE_ONLY_NAV=1 npm run smoke:browser` — **17/17** переходов PASS (+ no-price 6/6); Docker `formakub-app` пересобран, `/api/health` = 200.
- **Остаток:** QA-запуск не входит в smoke (в тестовой БД нет прогонов), но использует тот же `BackLink`; проверен статически/сборкой.

---

## A-2026-12-02 · 3D пенал с техникой: ручка и зазоры

- **Причина (доказано кодом):** `axonometric.ts` добавлял базовую створку пенала на всю высоту; `addHandles` центрировал её вертикальную ручку на `frame.origin.z - counterTopZ` (линия столешницы), т.е. внутри слота духовки «верх». Глубина ручки `panelThickness + 0.3` была на 1 мм впереди фронта прибора (`+0.2`). В 2D (`KitchenScene.tsx:1420`) ручка уже подавлялась для `pannal.mode !== "plain"` — расхождение видов.
- **Решение:** в 3D ручки базовых створок пенала с техникой/холодильником не рисуются (отдельные ручки ящика/верхнего шкафа сохранены); `overlay`-панель верхнего шкафа убрана (копланарный дубль → z-fighting); фронт техники — 59,5 см с напуском на торцы боковин; вертикальные зазоры по 2 мм, в зазоре тёмная полоса. `pannalLayout`/цены не менялись.
- **Проверки:** 157 файлов / 1715 тестов PASS, `tsc --noEmit`, `eslint .`, `next build` PASS; `formakub-app-1` пересобран, CDP :3000 — на приборах ручки нет.

## A-2026-11-16b · Composition → Engine integration: фактическая граница (design only)

- **Доказано кодом:** Engine composition не читает (`grep` по `engine.ts` → 0; `engine-purity.test.ts` запрещает `@/lib/admin`/`@/lib/server`); `CalculationInputs` замкнут whitelist'ом (`contract.ts:890–901`) → composition **не может** стать входом Engine без правки контракта ADR-06.
- **Доказано:** `quantityRef` и `condition` `CompositionLine` валидируются (`composition.ts:838–880`) и **никогда не исполняются** — исполняющего модуля в `src/` нет (grep: schema/seed/UI/editor только). Composition участвует исключительно как preflight-гейт (`data-resolver.ts:1360–1415`).
- **Доказано данными:** `data/projects.json` — 200 проектов: 0 с `rulesSnapshotId`, 0 с `compositionVersionId`, 200 с `priceVersion` → все legacy; файл `composition-versions.json` отсутствует (composition-слой инертен до публикации).
- **Следствие для дизайна:** влияние composition на количества/суммы невозможно без изменения Engine/контракта (запрещено); рекомендован вариант B — `composition-resolver` (server-слой) + read-only трасса в Inspector, totals остаются от Engine.
- **Статус:** design-only, `docs/CALCULATION_ADMIN/COMPOSITION_ENGINE_INTEGRATION_DESIGN.md`; открытые вопросы владельца В-1…В-7.

---

## A-2026-11-16 · Composition remediation (Q1–Q8, CM-A01–CM-A35)

- Remediation: **35 FIXED, 0 PARTIAL, 0 NOT REPRODUCED/BLOCKED/NOT FIXED**.
- Q1–Q8 implemented; ADR-08 added; Engine/formulas/Geometry/Legacy/CalculationBreakdown unchanged; NEW-N3 not used.
- Tests: targeted composition 28 PASS; full 119 files / 1235 PASS; typecheck/lint/build PASS.
- Residual: OIDC E2E completed (33/36; all Composition checks pass; 2 unrelated public configurator checks fail, 1 editor marker false-negative); component-level trace/Engine composition remains out of scope.

---

## A-2026-11-13 · Stage 10 / Block 2 — Composition Management audit

**Scope:** managed composition implementation. No formulas/Engine/Legacy/geometry, RulesSnapshot/ADR-07, production seed/DB/gate changes.

### A27 — Composition is a real managed data layer, not a UI table
- `CompositionVersion` collection, schema, draft/update/publish/delete, audit, journal/recovery, API and UI are implemented; published is immutable and `expectedVersion` is enforced.
- **Status: CLOSED.**

### A28 — Composition does not duplicate tariff or norm sources
- Lines reference `CatalogItem`/`PriceItem`/`ManagedRule`; no amount, formula or quantity value is duplicated. Fixed quantity is restricted to `owner_confirmed`.
- **Status: CLOSED (by schema + publication validation).**

### A29 — Project pin is optional and explicit
- `StoredProject.compositionVersionId` is optional; `schemaVersion` not bumped; transition is a separate operation with `expectedUpdatedAt` and audit; no automatic recalculation or price change.
- **Status: CLOSED.**

### A30 — DataResolver preflight is real but not an Engine BOM
- Pinned published composition is resolved and validated (coverage + tariffs in PriceSnapshot). Engine formulas and amounts remain unchanged.
- Component-level trace is **not** implemented; `CalculationBreakdown` is unchanged.
- **Status: PARTIAL — integration is a gate, not quantity/trace integration. Remaining change requires ADR.**

### A31 — Seed is deterministic and does not fabricate data
- Seed derives only from `MODULE_COMPOSITION`; no CatalogItem kinds invented; unsupported structural lines are skipped; repeated import is idempotent; source=preliminary; no publication.
- **Status: CLOSED.**

### A32 — Published composition is not deletable; referenced version protected
- Delete only allowed for draft; published/superseded blocked; project reference check implemented.
- **Status: CLOSED.**

---


## A-2026-11-13 · Stage 10 / Block 1 — Calculation Admin catalogs & inspector audit

**Scope:** implementation of read-only admin sections. No formulas, engine, price values, version schema, production config or production DB changed; no new API; no publication flag enabled.

### A19 — Catalog/model sources are not duplicated
- Elements come from `CatalogItem`; ranges from `ModulePreset`; prices from `PriceItem`/`PricingVersion`; norms from `ManagedRule`/`RulesSnapshot`.
- `catalog-model.ts` is a read-model only: no calculations, no writes, no second storage.
- **Status: CLOSED (verified by tests and code review).**

### A20 — Missing prices are shown as data problems, not 0 ₽
- `catalogPriceLinkIssues` flags `priceRefs` not resolving to `PriceItem` and the prices board reports used rates missing from the published snapshot.
- UI renders «нет в версии» / problem blocks; no fallback to zero.
- **Status: CLOSED.**

### A21 — Inspector does not fabricate tracing
- Stored `PriceBreakdown` contains only `label`/`detail`/`amount`; no line id, `priceItemId` or component quantity.
- Inspector marks every line `traceable=false` and states the gap. Applied rules are shown only as static `assigns` relations from diagnostics.
- **Status: CLOSED for available data; FULL COMPONENT TRACE = OPEN (requires contract change/ADR).**

### A22 — Preliminary is not presented as confirmed
- Data Sources separates `preliminary` from `confirmed`; diagnostics counts preliminary catalog items/rules separately.
- **Status: CLOSED.**

### A23 — Read-only pages do not weaken access controls
- New pages are server components inside the existing `/admin` layout (session required); no mutation handlers were added.
- Existing RBAC/same-origin/CSRF/rate-limit and production gates untouched.
- **Status: CLOSED.**

### A24 — Wardrobe remains a configuration, not a fake module system
- `WARDROBE_MODEL` documents sections/fillers; no `ModulePreset` for wardrobe was created.
- **Status: CLOSED.**

### A25 — Remaining traceability gap is explicit, not hidden
- `PriceBreakdown` stores only label/detail/amount. The Inspector reports `traceable=false` for every line and states why.
- Full component-level trace requires a contract change and a separate decision; it is registered as `CA-A-IMP-01` in `PROJECT_BACKLOG.md`.
- **Status: OPEN (architectural, not a regression).**

### A26 — No production data or gates touched
- New pages are read-only; no new API; no migration; no production seed/publish; `FORMAKUB_RULES_PUBLICATION_ENABLED` not changed.
- **Status: CLOSED (verified by diff scope).**

---

## A-2026-11-12 · Stage 9 / Block 1 — Calculation audit & test coverage baseline

**Scope:** diagnostic only. No production code, formula, geometry, tariff, version constant, storage structure or UI changed; no Git operations; no dependencies installed; no existing test removed or rewritten.

### A1 — Coverage metrics are not obtainable in this block
- `@vitest/coverage-v8`, `istanbul-lib-coverage`, `c8`, `nyc` are all absent (`require.resolve` → `MODULE_NOT_FOUND`); `package.json` has no coverage script; `vitest.config.mts` has no coverage config.
- Installing a provider is forbidden by the block constraints → **Statements / Branches / Functions / Lines = н/д**.
- Substituted with explicitly-labelled static proxies: direct reference 78/126 (61.9 %), transitive reachability 117/126 (92.9 %), no-coverage 9/126.

### A2 — CRITICAL test gap: Engine complexity cap untested
- `engine.ts:812` `Math.min(rule.complexityMax, 1 + extra × complexityPerExtraModule)`.
- Mutant M3 (cap removed) → **948/948 tests passed (SURVIVED)**.
- Largest golden kitchen = 9 modules, where `1 + 6×0.02 = 1.12` equals the cap, so `min()` is a no-op there.
- `KITCHEN_LIMITS.maxModules = 25` → a valid 25-module kitchen would compute `1.44` instead of `1.12` (+28 % on the subtotal) if the cap regressed.
- **Status: OPEN — test gap only; production behaviour is correct today.**

### A3 — CRITICAL test gap: promo `minSubtotal` gate untested
- `engine.ts:194` / `pricing.ts:218` `if (subtotal < definition.minSubtotal)`.
- Mutant M12 (gate disabled) → **948/948 passed (SURVIVED)**.
- No fixture has `subtotal < minSubtotal` for any of `DEMO10` (120 000), `WARDROBE7` (70 000), `DEMO5000` (90 000).
- **Status: OPEN — test gap only.**

### A4 — HIGH test gap: Engine duplicates of supports/lighting
- `engine.ts` contains private `supportPlanned` and `lightingPlanned`; tests exercise `supports.ts` / `lighting.ts` only.
- Mutant M17 (leg-count upper clamp removed, `supports.ts`) and M18 (run splitting disabled, `engine.ts`) both **SURVIVED**.
- **Status: OPEN — test gap only.**

### A5 — HIGH test gap: Engine `fail()` guards untested for price data
- `snapshotMap` duplicate `PriceItem`, `price` missing `PriceItem`, `priceRef` missing role, `signed` duplicate adjustment, `rules` invalid rounding all throw.
- `golden-engine.test.ts:139–153` asserts throws only for **sink parameters**.
- **Status: OPEN — test gap only.**

### A6 — HIGH test gap: validation rule coverage
- `validation.ts` has **66** `error()/warning()` sites; `validation.test.ts` has **18** tests / **27** assertions; no rule↔test mapping exists.
- **Status: OPEN.**

### A7 — Confirmed dead commercial rules (no effect on any calculation)
`PRICING.wardrobe.bodyFactor` (carried into `PricingVersion.rules` but never applied), `kitchen.countertopDepthAllowance`, `kitchen.underCabinetLightPerMeter`, `kitchen.sinkPartition`, `kitchen.plinthPerMeter`, `LED_PSU_MARGIN_LOW`.
- **Status: INFORMATIONAL — changing these values changes nothing.** Not fixed (no commercial change permitted in this block).

### A8 — Golden expected values are Engine snapshots (audit U-1)
- `golden.expected.ts` documents itself as an Engine capture; `golden.test.ts` verifies arithmetic *consistency*, which cannot detect a systematic error present at capture time.
- Independent oracles do exist for: facade geometry, kitchen depth ranges, lower-row height, promo formula (partial), section-width sum invariant.
- **Status: OPEN — needs an independent derivation sheet (carried over as P2 from `CALCULATION_CORRECTNESS_AUDIT`).**

### A9 — Scene ↔ geometry parity partially unchecked
- `KitchenScene` is rendered in one test and only three total-height labels are asserted; `WardrobeScene` is never rendered.
- Price and scenes do share the same geometry modules, so price↔scene divergence is structurally unlikely — the residual risk is a scene-local regression.
- **Status: OPEN (MEDIUM).**

### A10 — Test hygiene: `regen-golden-tmp.test.ts`
- Zero assertions; writes `${TMPDIR}/new-golden.json` on every `vitest run`.
- **Not removed** (deleting existing tests is forbidden in this block).
- **Status: OPEN (LOW) — convert to an explicit script in a later block.**

### A11 — Mutation testing capability
- No mutation framework installed; installing one is forbidden.
- A bounded manual harness (22 mutants, full-suite run, SHA-256 restore verification) was executed outside the repository: **17 killed / 5 survived (77.3 %)**, **22/22 `restored-OK`**, zero mutant residue confirmed by a repository-wide pattern sweep.
- **Status: CLOSED for this block.**

---

## Verification record — Stage 9 / Block 1

| Check | Result |
|---|---|
| `npx vitest run` (before experiments) | 94 files / 948 tests PASS |
| `npx vitest run` (after all experiments) | 94 files / 948 tests PASS |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| Mutant restoration (SHA-256) | 22/22 `restored-OK` |
| Mutant residue sweep across `src/` | 0 matches for all 15 residue patterns |
| `scripts/` directory | unchanged (no files added) |
| Production code changed by this block | **none** |

---

## A-2026-11-12 · Stage 9 / Block 2 — Single Source of Truth audit

**Scope:** diagnostic only. Production code, formulas, Store/Admin/API, storage schemas, versions and UI unchanged; no Git operations; no dependencies installed; no existing test removed or rewritten; no fixes applied. Full report: `docs/CALCULATION_VERIFICATION/SINGLE_SOURCE_OF_TRUTH_AUDIT.md`.

### A12 — HIGH: proven commercial divergence between legacy and Engine (LED with zero strip length)
- Parity probe (temporary harness, outside the repo): 53 configs → 48 equal / **5 mismatch** / 0 Engine errors; all 5 are valid kitchens **without an upper row** (`underCabinetLighting: true`).
- `lighting.ts:245` — all LED components (incl. PSU and control) are inside `if (lengthM > 0)` → cost 0 at zero length. `engine.ts:628–637` adds `psuAmount + controlAmount` **unconditionally** → 950 + 780 = **1730 ₽** at zero length.
- Observed: total 118 000 (legacy) vs 119 700 (Engine); with `DEMO10` the percent discount diverges too (148 900 vs 150 500).
- Runtime = Engine only; no test pins either behaviour for this config class.
- **Status: OPEN — `REQUIRES_DOMAIN_CONFIRMATION` (which semantics is commercially correct); not fixed in this block.**

### A13 — HIGH: two complete parallel calculation branches, legacy retained as test oracle
- `pricing.ts` (content-sourced, production-consumers: none except 3 geometry helpers in `validation.ts`) vs `engine.ts` (snapshot-sourced, all 13 production price paths).
- **22 test files** use `calculatePrice/calculateKitchenPrice` as their expected-value oracle; golden fixtures are a snapshot of one of the paths (U-1), so golden equality covers only 8 scenarios.
- Confirmed negative result: **no second production pricing path** (all consumers: Store/MiniConfigurator/Hero/LeadForm → `/api/calculation-inputs`, save, recalculate ×2, leads, admin worker, publish-recalc → `data-resolver → calculateBreakdown`).
- Duplicated fragments between branches: `applyPromo`/`calculatePromo`, `roundMoney` (different step sources), `safe`, `area`, `kitchenRowPositions`, `kitchenModuleFacadeArea`, `bodyCost`+`depthFactor`, `complexityFactor`, `minOrder`.
- **Status: OPEN — consolidation is CA-T-306E territory; requires owner decisions (§7 of the SSOT report).**

### A14 — MEDIUM: display-layer commercial copies not synced with published versions
- `PromotionsSection` renders `content/PROMOS`; Engine validates `snapshot.promos` → after the first Admin promo edit the site can advertise codes/conditions the Engine will not apply.
- `KitchenPanel` shows `content/KITCHEN_MODULES.basePrice`; `SharedPanels` shows content material/handle/countertop/plinth rates; Engine charges from resolved `PriceItem`s.
- `SINK_RULES` ↔ `parameter-registry engine.sink.*` and `PRICING.rounding/minOrder` ↔ `priceSnapshot.rules` are parallel parameter sources; the first pair is **test-guarded** (`sink.test.ts:1331–1339`, `engine-purity.test.ts`), the second diverges only after a rules-changing publish.
- **Status: OPEN — `REQUIRES_DOMAIN_CONFIRMATION` for promo/rate display source (§7.2–7.3).**

### A15 — LOW: registry and schema duplications without result impact
- `FORMULA_REGISTRY`/`dependency-map`/`formulas.test` still declare `pricing.ts` as the home of `calculatePrice`/`calculateKitchenPrice` while runtime is `engine.ts`.
- `configurator/schema.ts` duplicates numeric limits inline (e.g. wardrobe height 100–320) that `validation.ts` re-checks from `content` limits (180–270); layered validation prevents a result divergence.
- Legacy `promo.reason` text uses `formatRub(...)`, Engine appends raw `₽` — user-visible only if legacy were rendered (it is not).
- **Status: OPEN (LOW).**

### Block 2 registry totals
**CRITICAL 0 / HIGH 5 (D-1…D-5) / MEDIUM 4 (D-6…D-9) / LOW 3 (D-10, D-11, A15)** — see §4/§5 of the SSOT report. Justified historical copies explicitly excluded: `StoredProject.price`, `priceHistory[]`, per-request `PriceSnapshot`, published-version history.

---

## Verification record — Stage 9 / Block 2

| Check | Result |
|---|---|
| `npx vitest run` | 94 files / 948 tests **PASS** |
| `npm run typecheck` | **PASS** |
| `npm run lint` | **PASS** |
| Temp parity harness in repository | **none** (created for the probe, moved to `$TMPDIR/stage9/`) |
| Production code changed by this block | **none** (git status contains only the pre-existing changes recorded in Block 1) |

---

## A16 — LED: UI и ядро не выполняют подтверждённые правила (Stage 9 / Block 3)

| ID | Finding | Layer | Evidence | Priority | Status |
|---|---|---|---|---|---|
| A16-1 | Переключатель подсветки не блокируется при отсутствии верхних модулей (R1) | UI | исправлено в Block 4: `disabled` + подсказка, LED-органы скрыты; тест обычный | HIGH | **исправлено (Block 4)** |
| A16-2 | Engine начисляет PSU + контроллер при нулевой длине ленты (R2 / D1), +1730 ₽ | ядро | исправлено в Block 4: `lightingPlanned` возвращает нулевой комплект при `lengthM = 0`; тест обычный | HIGH | **исправлено (Block 4)** |
| A16-3 | Удаление последнего верхнего модуля не гасит подсветку (R6) | ядро/нормализация | исправлено в Block 4: `normalizeKitchen` гасит опцию без верхних модулей; тест обычный + новый тест R7 | MEDIUM | **исправлено (Block 4)** |
| A16-4 | Legacy-помощники тарифов молча возвращали 0 / 1 для неизвестных id (TG-H4) | legacy | исправлено в Block 4 для **неизвестных** id (контролируемая ошибка, 6 тестов); **остановлено** для исторических материалов `glass/veneer/solid` (нет `ratePerSqm`, поведение 0 ₽ сохранено) — см. A17-2 | MEDIUM | **исправлено частично (Block 4); по историческим материалам решение получено (Block 6, A17-2) — поведение 0 ₽ в content-источнике сохранено, внедрение тарифов не разрешено** |
| A16-5 | Ограничение `maxBySpacing` в `supportPlanned` недостижимо с опубликованными параметрами (`minLegSpacingCm = 8`) — defensive-ветка | ядро | параметрический тест Block 3 | LOW | зафиксировано |

### Verification record — Stage 9 / Block 3 (2026-09-12)
- `npx vitest run`: **97 files / 986 passed + 3 expected fail + 1 todo = 990** (baseline Block 2: 94 files / 948 PASS) — без потерь.
- `npm run typecheck`: PASS; `npm run lint`: PASS (0 errors, 0 warnings).
- Production-код не изменялся; новые файлы — только тесты и документация.

---

## A17 — Исправления Block 4: правило столешницы и контракт тарифов (2026-09-12)

| ID | Finding | Layer | Evidence | Priority | Status |
|---|---|---|---|---|---|
| A17-1 | Столешница не учитывала наружную ширину самостоятельной напольной бутылочки (audit U-2 / TG-C3): недоплата 0.15–0.3 м × тариф на каждый такой модуль; обе ветви (`pricing.ts` и `engine.ts`) считали одинаково неверно | ядро + legacy | исправлено в Block 4; тесты `countertop-bottle.test.ts`; golden-expected обновлён с проверенной арифметикой | **CRITICAL** | **исправлено (Block 4)** |
| A17-2 | Исторические материалы фасада (`veneer`/`glass`/`solid`) входят в схему и читаются в старых проектах, но `ratePerSqm` не имеют → legacy-расчёт даёт 0 ₽ за фасады. Пример риска: `getProject` проекта с `facadeMaterial:"glass"` успешен, `calculateKitchenPrice` вернёт `Фасады = 0`. Замена на ошибку сломает ценообразование таких проектов, поэтому не выполнялась | legacy / данные | `LEGACY_FACADE_MATERIALS` без `ratePerSqm`; тест «отложено (A16-4)» фиксирует текущее поведение | MEDIUM | **RESOLVED — OWNER CONFIRMED (Block 6):** тарифы 11 800/14 400/18 600 ₽/м² подтверждены как исторические; старые проекты read-only, пересчёт запрещён. **Q-A17-2.3 закрыт в Block 7A.2:** legacy-расчёт возвращает контролируемую ошибку вместо 0 ₽ |
| A17-3 | `KITCHEN_LIMITS.minCountertopMeters = 0.8` объявлен, но нигде не читается (`dependency-map.ts: NOT_USED`) — минимальная длина столешницы не применяется | legacy/core | проверено в Block 4; правило «готовая/изготавливаемая столешницa» в модели отсутствует | LOW | **RESOLVED — OWNER CONFIRMED (Block 6):** не применяется, не вводить минимальную оплачиваемую длину, не удалять без отдельного согласования |
| A17-4 | Golden-expected изменён как следствие подтверждённого правила (не «ради PASS»): `kitchen-promo-complexity` +1 900 ₽ опции / +2 100 ₽ итог; `kitchen-min-order` +2 850 ₽ опции, итог без изменений (пол minOrder) | тесты | дельты точно равны `ширина × тариф`, каталог §8 | — | проверено |

### Verification record — Stage 9 / Block 4 (2026-09-12)
- `npx vitest run`: **98 files / 1009 passed** (baseline Block 3: 97 / 990 = 986 passed + 3 expected fail + 1 todo). Потерь нет, удалённых тестов нет, тесты Block 3 (TG-C1/C2/H1/H2/H3) и закрытый TG-C3 остаются зелёными.
- `npm run typecheck`: PASS; `npm run lint`: PASS (0 problems).
- Изменённые production-файлы (только в объёме R1/R2/R6/TG-C3/A16-4): `src/lib/configurator/engine.ts`, `src/lib/configurator/defaults.ts`, `src/components/configurator/SharedPanels.tsx`, `src/lib/configurator/pricing.ts`.
- Изменённые тестовые файлы: `led-domain.test.ts` (3 `it.fails` → `it`, +R7), `validation-rule-gaps.test.ts` (только блок TG-H4, 3 → 6 тестов), `engine-rule-gaps.test.ts` (**только блок TG-C3**: `it.todo` → 2 теста после ответа владельца, + импорт/комментарий; TG-C1/C2/H1/H2 не тронуты), новый `countertop-bottle.test.ts`, `golden.expected.ts` (дельты A17-4).
- Предсуществующие незакоммиченные изменения пользователя не затрагивались; Git-операции, установка зависимостей, production DB и миграции не использовались.

---

## A18 — Проверка согласованности по подтверждённым решениям (Stage 9 / Block 6, 2026-09-12)

| # | Проверка | Результат | Доказательства |
|---|---|---|---|
| 1 | Старые проекты read-only | **СОГЛАСОВАНО** | `projects.ts:269` (`saveProject` → 422 до расчёта на 303), `projects.ts:433` (`recalculateProject` → 422 до resolve 462/расчёта 482), `getProject` (`projects.ts:775`) не вызывает расчёт вообще; записи идут только через `saveProject`/`recalculateProject`/`applyProjectPriceHistory` |
| 2 | Исторический PriceSnapshot сохраняется | **СОГЛАСОВАНО** | оба расчётных сайта (`projects.ts:320`, `projects.ts:482`) находятся **после** guard-ов; `applyProjectPriceHistory` проверяет legacy дважды (`projects.ts:595`, `:652`); при блокировке не создаётся ни конфиг, ни цена, ни запись истории (`CA-516_…:154–160`) |
| 3 | Нет обхода запрета перерасчёта | **СОГЛАСОВАНО** | оба API (`/api/projects/[id]/recalculate`, `/api/admin/projects/[id]/recalculate`) → `recalculateProject`; `worker.ts:438` → `recalculateProject`; `/api/calculation-inputs` с `operation=recalculate` → `resolveCalculationInputs` → `data-resolver.ts:1077` `ENGINE_CONTRACT_LEGACY_FACADE_MATERIAL`; `calculatePriceFromInputs` вызывается только из `projects.ts` (320, 482) и `calculation-inputs/route.ts:121` |
| 4 | Исторические тарифы не становятся действующими тарифами новых проектов | **СОГЛАСОВАНО — пробел A18-1 закрыт в Block 7A** | `bootstrap.ts:347–352` создаёт только `FACADE_MATERIALS`; UI показывает только `FACADE_MATERIALS` (`SharedPanels.tsx:131`) + предупреждение (`:169`); `saveProject` → 422. Пробел (устранён): guard стоял только на `recalculate`. Теперь `resolveCalculationInputs` отклоняет исторический материал при **любой** операции, а `createLead` отклоняет лид до расчёта; `validation.ts:867` остаётся **warning** намеренно — `getProject` использует `validateConfig` при чтении, и повышение severity заблокировало бы просмотр старых проектов |
| 5 | `minCountertopMeters = 0.8` нигде не применяется | **СОГЛАСОВАНО** | во всём `src` ровно 2 упоминания: объявление `content/catalog.ts:541` и запись `dependency-map.ts:405` (`NOT_USED`); в тестах — 0; в `parameter-registry.ts` (опубликованные параметры) отсутствует |

### A18-1 — барьер legacy-фасадов вне путей пересчёта (исправлено в Block 7A)

- **Файлы/участки:** `src/lib/server/data-resolver.ts:1074–1090` (guard только при `operation === "recalculate"`), `src/app/api/calculation-inputs/route.ts:93–117` (`create`/`preview` без проверки материала), `src/lib/server/leads.ts:38–52` (`validateConfig` → warning, `isConfigValid` = нет ошибок → расчёт выполняется), `src/lib/configurator/validation.ts:867` (warning, не error).
- **Фактическое поведение:** запрос `operation: "create"` с `facadeMaterial: "glass"` (или лид с таким конфигом) проходит валидацию и, если legacy `CatalogItem` присутствует в storage со статусом `active` (задокументировано `CA-516_LEGACY_CATALOG_AND_RECALC_DECISIONS.md:87–99`; **в storage не проверялось** — production DB не читалась), получает цену по опубликованному историческому `PriceItem` (11 800 / 14 400 / 18 600 ₽/м²). На свежей установке legacy `CatalogItem` не создаётся (`bootstrap.ts:347–352`) → расчёт падает fail-closed (`ENGINE_CONTRACT_MISSING_INPUT`).
- **Риск:** получение коммерческой цены с историческим тарифом **вне старого проекта**. Буквально два запрета подтверждённого решения (новые проекты — 422; автоматический пересчёт — запрещён) **не нарушены**, но политика «исторические тарифы — только для старых проектов» соблюдается не полностью.
- **Исправление (Block 7A, разрешение владельца):** единый контракт вынесен в `src/lib/configurator/materials.ts` — `LEGACY_FACADE_BLOCK_MESSAGE` + `legacyFacadeBlockIssue()`; сообщение одинаково во всех точках отказа.
  1. `src/lib/server/data-resolver.ts` — guard распространён со `recalculate` на **все** операции (`create`/`preview`/`recalculate`): отказ до сборки входов, поэтому исторический `PriceItem` не читается и материал не подменяется.
  2. `src/lib/server/leads.ts` — исторический материал → `{ok:false, issues:[error]}` **до** расчёта, лид не записывается; HTTP `/api/leads` возвращает 422.
  3. `src/lib/server/projects.ts` — 4 существующих guard-а (`saveProject`, `recalculateProject`, `applyProjectPriceHistory` ×2) переведены на общий текст; коды ошибок не менялись.
  4. `validation.ts` **не менялся** — `warning` сохранён, чтобы `getProject` (строка 843) не помечал старые проекты `unsupported`.
- **Защищённые входные точки:** `POST /api/calculation-inputs` (create/preview/recalculate), `POST /api/projects` → `saveProject`, `POST /api/projects/[id]/recalculate` и `POST /api/admin/projects/[id]/recalculate` → `recalculateProject`, worker пересчёта → `recalculateProject`, `POST /api/leads` → `createLead`, `applyProjectPriceHistory`, а также `calculatePriceFromInputs` — последний шлюз перед Engine (защита от прямого вызова сервиса с вручную собраным `CalculationRequest`).
- **Тесты:** `src/lib/server/legacy-facade-guard.test.ts` — 18 тестов по всем 10 пунктам приёмки.

### Verification record — Stage 9 / Block 6 (2026-09-12)
- Изменены **только документы**: `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK5.md`, `FORMULA_AND_ALGORITHM_CATALOG.md`, `TEST_COVERAGE_AUDIT.md`, `PROJECT_BACKLOG.md`, `PROJECT_PROGRESS.md`, `PROJECT_AUDIT.md`. Production-код, тесты и `golden.expected.ts` **не изменялись**.
- `npx vitest run`: **98 файлов / 1009 тестов PASS**; `npm run typecheck`: PASS; `npm run lint`: PASS — без изменений относительно Block 5.
- Подтверждённые результаты предыдущих блоков не переписывались: изменялись только статусы A17-2/A17-3/A16-4 и добавлены §1.6/§3.8 решения.

### Verification record — Stage 9 / Block 7A (2026-09-12)

- **Изменённые production-файлы (4):** `src/lib/configurator/materials.ts` (контракт), `src/lib/server/data-resolver.ts` (guard для всех операций), `src/lib/server/leads.ts` (отказ до расчёта), `src/lib/server/projects.ts` (общий текст 4 guard-ов; поведение и коды не менялись). `validation.ts`, UI, схемы, миграции, `golden.expected.ts` — **не изменялись**.
- **Изменённые тесты:** только **добавлен** `src/lib/server/legacy-facade-guard.test.ts` (18 тестов). Существующие тесты не удалялись и не переписывались.
- **Защищённые входные точки (8):** `/api/calculation-inputs` (create/preview/recalculate), `/api/projects` → `saveProject`, `/api/projects/[id]/recalculate`, `/api/admin/projects/[id]/recalculate`, worker → `recalculateProject`, `/api/leads` → `createLead`, `applyProjectPriceHistory`, `calculatePriceFromInputs` (прямой вызов с вручную собраным request).
- **Результаты:** `npx vitest run` → **99 файлов / 1027 тестов PASS** (база Block 6: 98 / 1009 → +1 файл, +18 тестов); `npm run typecheck` → PASS; `npm run lint` → PASS.
- **Read-only сценарии подтверждены тестами:** чтение старого проекта `status=ok` с сохранённой ценой и `priceRecalculated=false`; содержимое `projects.json` побайтово (JSON-снимок) не меняется после чтения, `saveProject` и `recalculateProject`; запреты возвращают 422 (`CONFIG_INVALID`, `LEGACY_FACADE_MATERIAL`).
- **Оставшиеся неизвестные/ограничения:** обходов через перечисленные 8 точек не обнаружено (включая прямой вызов `calculatePriceFromInputs`). Не проверялось и вне scope: поведение при обращении к Engine напрямую (`calculateBreakdown`) с вручную собранными входами — в production этот вызов доступен только внутри `calculatePriceFromInputs`; прямой импорт из приложения отсутствует (проверено grep по `src` без тестов).

---

## A19 — Q-A17-2.3: legacy pricing fail-closed (Stage 9 / Block 7A.2, 2026-09-12)

**Правило владельца:** если legacy-расчёт встречает материал без действующего тарифа — не возвращать 0 ₽, не подставлять исторический тариф, не пропускать расчёт фасадов, а возвращать контролируемую ошибку с идентификатором материала.

### Фактическое использование Legacy pricing (проверено импортами + вызовами + реэкспортами, не grep одного файла)

| Проверка | Результат |
|---|---|
| Импорты `@/lib/configurator/pricing` / `./pricing` вне тестов | **ровно один**: `src/lib/configurator/validation.ts` → `kitchenTotalWidth`, `kitchenFloorModules`, `kitchenUpperModules` (геометрические helper, тарифы не читаются) |
| Вызовы `calculateKitchenPrice` / `calculateWardrobePrice` / `calculatePrice` вне тестов | **нет ни одного** (все вхождения — `*.test.ts`) |
| Реэкспорт (`export *`), динамические `import()`/`require()` модуля pricing | **не обнаружены** |
| `src/lib/admin/pricing.ts` (импортируется как `./pricing`) | **другой модуль** — управление версиями прайса (`validateDraftVersion`, `getPublishedVersion`), к legacy-расчёту не относится |
| Runtime-путь Engine | `engine.ts` модуль pricing **не импортирует** (только комментарии); проверка закреплена `engine-purity.test` → изменение на Engine **не расширено** |
| Тесты, вызывающие legacy-расчёт с историческим материалом | **1** — `validation-rule-gaps.test.ts` (прежнее ожидание «Фасады = 0»); обновлён на ожидание ошибки |
| Прочие вызовы legacy-расчёта в тестах | конфиги только с действующими материалами (`ldsp`/`mdf`/`mdf_pvc`) → поведение не изменилось |

**Вывод:** production-вызовов legacy-расчёта не существует; контракт функции защищён, runtime-путь Engine и тарифы/справочники не менялись.

### Изменение
- `src/lib/configurator/pricing.ts` — `facadeRate`: материал вне `FACADE_MATERIALS`, но известный в `LEGACY_FACADE_MATERIALS` → **`missingActiveTariff`**: `Legacy pricing: нет действующего тарифа для facadeMaterial "<id>"; расчёт фасадов невозможен`. Неизвестный id → прежняя ошибка `неизвестный facadeMaterial "<id>"`. `handle: "none"` (реальная ставка 0 в каталоге) и все действующие материалы — без изменений.

### Тесты (4 новых)
1. `veneer` → контролируемая ошибка с id; 2. `glass` → то же; 3. `solid` → то же (плюс проверка, что схема по-прежнему принимает их для чтения); 4. действующие материалы `ldsp`/`mdf`/`mdf_pvc` → прежние ненулевые результаты. Отдельно: чтение старого проекта не зависит от legacy pricing (`legacy-facade-guard.test.ts`) — проект читается, цена из снимка, `PriceSnapshot` не меняется.

### Verification record — Stage 9 / Block 7A.2 (2026-09-12)
- **Изменённые production-файлы (1):** `src/lib/configurator/pricing.ts` (только `facadeRate` + два локальных helper-сообщения). Engine, A18-1-контракт, `validation.ts`, UI, тарифы, справочники, API-коды, миграции — **не изменялись**.
- **Изменённые тесты (2):** `validation-rule-gaps.test.ts` (TG-H4: тест «отложено» заменён на fail-closed для 3 материалов + позитивный контроль действующих), `legacy-facade-guard.test.ts` (+1 тест независимости чтения). Существующие тесты не удалялись.
- **Результаты:** `npx vitest run` → **99 файлов / 1031 тестов PASS** (база Block 7A: 1027 → +4); `npm run typecheck` → PASS; `npm run lint` → PASS.
- **`golden.expected.ts` не изменялся** (все golden-конфиги используют действующие материалы).
- **Осталось открытым:** Q-A17-2.4 (read-only инвентаризация проектов со ссылками на исторические материалы) — не блокирует.

---

## A20 — Commercial rules verification (Stage 9 / Block 7, 2026-09-12)

| ID | Finding | Evidence | Priority | Status |
|---|---|---|---|---|
| A20-1 | TG-M1: ветка `type:"fixed"` промокода и все 5 ворот F-PR-19/F-PR-20 подтверждены на Engine-пути; денежных расхождений не найдено | `promo-rules-matrix.test.ts` (11) | — | **закрыто** |
| A20-2 | TG-M7: 5 мёртвых правил §4 инертны для Engine; `bodyFactor` присутствует в `rules` (контракт F-CT-01), но Engine его не читает | `dead-commercial-rules.test.ts` (17), включая контроль чувствительности | LOW | **закрыто** |
| A20-3 | Уточнение: `PRICING.wardrobe.plinthPerMeter` — живой тариф (legacy + `PriceItem "wardrobe.plinthPerMeter"`); мёртвым является только `PRICING.kitchen.plinthPerMeter` | `pricing.ts:674`, `engine.ts:972` | LOW | задокументировано (не расхождение) |
| A20-4 | Wardrobe golden независимо подтверждён (ручная цепочка + вторая реализация); расхождений с `golden.expected.ts` нет | `wardrobe-golden-verification.test.ts` (6) | — | **закрыто** |

### Verification record — Stage 9 / Block 7 (2026-09-12)
- **Изменённые файлы:** только 3 новых теста (`promo-rules-matrix.test.ts`, `dead-commercial-rules.test.ts`, `wardrobe-golden-verification.test.ts`) и 5 документов. **Production-код и `golden.expected.ts` не изменялись** (проверено `find -mmin`).
- **Результаты:** `npx vitest run` → **102 файла / 1065 тестов PASS** (база Block 7A.2: 99 / 1031 → +3 файла, +34 теста); `npm run typecheck` → PASS; `npm run lint` → PASS.
- Все новые expected выведены из опубликованных правил (`PRICING`, `PROMOS`, snapshot-тарифы) и/или второй независимой реализации; snapshot-замены точным assertion не использовались; существующие проверки не ослаблялись.
- **Неизвестные вне scope:** U-3/U-4/U-5, D-5/D-6, Q-A17-2.4.

---

## A21 — Owner decision preparation: U-3/U-4/U-5/D-5/D-6 (Stage 9 / Block 8, 2026-11-13)

**Тип:** диагностика/документация. Production-код, тесты и `golden.expected.ts` не изменялись.

| № | Вопрос | Что подтверждено (Block 8) | Статус |
|---|---|---|---|
| A21-1 | U-3 — расход корпуса шкафа | Текущая формула: `Σ площадь деталей (боковины/дно/крышка/перегородка/антресоль) × тариф`; `bodyFactor 1.15` инертен; ХДФ/полки/цоколь не входят. Probe: валидная 2-секция оплачивает перегородку **+7 251 ₽**. Утверждения аудитов 2026-11-10 («×1.15, перегородка бесплатна, 1×120 ≡ 2×60») не воспроизводятся → помечены устаревшими; причина расхождения UNKNOWN (без Git-истории) | **OPEN / READY FOR DECISION** |
| A21-2 | U-4 — расход корпуса кухни | `preset.basePrice + фронтальная площадь × тариф × max(0.5, глубина/60)` (`engine.ts:741–743`, `pricing.ts:346–347`); панельный раскрой не утверждён; конфликт семантики `basePrice` (включает ли материал) — REGISTER §5 | **OPEN / READY FOR DECISION** |
| A21-3 | U-5 — область коэффициента сложности | `factor` умножает `(base+body+fronts+fittings+options)`, т.е. столешницу/опоры/цоколь/LED; probe: вклад ≈ 7 500 ₽ (13 модулей) / ≈ 8 700 ₽ (golden promo-complexity); шкаф вне действия (`factor = 1`) | **OPEN / READY FOR DECISION** |
| A21-4 | D-5 — источник промокодов сайта | Сайт: `content:PROMOS` (`PromotionsSection.tsx:6,56`); Engine: `snapshot.promos` (`engine.ts:154`); равенство — следствие посева; редактирование промокода в Admin (`admin/pricing.ts:289–316`) создаёт расхождение (R-3, HIGH) | **OPEN / READY FOR DECISION** |
| A21-5 | D-6 — источник подсказок ставок UI | 6 точек подсказок из `content/*` (SharedPanels:140, 256, 362–363, 441, 507–508; KitchenPanel:311); итоговые цены — из snapshot через `/api/calculation-inputs` (корректны); после правки ставки в Admin подсказка устаревает (R-4, MEDIUM) | **OPEN / READY FOR DECISION** |

### Verification record — Stage 9 / Block 8 (2026-11-13)
- **Изменённые файлы (4):** `docs/CALCULATION_VERIFICATION/OWNER_DECISIONS_STAGE9_BLOCK8.md` (создан), `PROJECT_BACKLOG.md`, `PROJECT_PROGRESS.md`, `PROJECT_AUDIT.md`. **Production-код, тесты, `golden.expected.ts`, тарифы, UI, API не изменялись** (проверено `find -newermt`: после 2026-11-13 00:00 в `src/` и `docs/` создан только новый документ).
- **Временный инструмент:** `src/lib/configurator/block8-probe.test.ts` — создан для проверки U-3/U-5, выполнен (все probe прошли), **удалён**; остаточных файлов нет (`ls` → No such file; `git status` не показывает файл).
- **Полный набор тестов не запускался** — production-код и тесты не изменялись (по условию блока). Probe-прогоны: 4/4 и 2/2 PASS во время выполнения.
- **Ограничения соблюдены:** формулы/тарифы не менялись; миграции и production DB не затрагивались; Git-операции не выполнялись (кроме read-only `git status`/`find`); Block 7, A18-1, Q-A17-2.3 не открывались; Q-A17-2.4 не входит в блок; закрытые вопросы (A17-2/A17-3/A17-4) не пересматривались.
- **Оставшиеся ограничения:** решения владельца по пяти вопросам не получены; причина расхождения аудитов 2026-11-10 с текущим кодом по U-3 не установлена (Git-история не использовалась).

### Verification record — Stage 10 / Block 4 · E1 (2026-11-16)

- **Изменённые файлы (4):** `src/lib/server/data-resolver.ts` (извлечение `resolveCompositionPreflight`, handoff `compositionPreflight`, разделение block/warning), `src/lib/server/composition-resolver.ts` (новый), `src/lib/server/composition-resolver.test.ts` (новый), `src/lib/admin/composition-data-resolver.test.ts` (+3 теста). Документ `COMPOSITION_ENGINE_INTEGRATION_DESIGN.md` — rev.4, создан на предыдущем проходе, на E1 не изменялся.
- **Не изменялись (проверено `find -newermt "-40 minutes"`):** `engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, геометрия, Legacy Pricing, ADR-06/07/08, API-маршруты, Zod-схемы, `schemaVersion`, admin-модель Composition.
- **Фактические результаты:** `npx tsc --noEmit` → PASS; `npx eslint <4 файла>` → PASS; `npx vitest run` → **120 файлов / 1250 тестов PASS**; `git diff --check` → без новых замечаний (1 предупреждение `projects.test.ts:1045` предсуществует и файл не изменялся).
- **Границы E1 соблюдены:** legacy без pin → `compositionPreflight` отсутствует, расчёт проходит (В-1); `CalculationInputs`/`CalculationRequest` не содержат composition-полей; trace-резолвер не импортирует Engine и не пишет в `CalculationBreakdown`; нулевых подстановок нет (все отсутствия → `null` + issue); `managed_rule`/`code` не исполняются; неисполняемое optional-условие → `excluded`, не unconditional.
- **Открытые риски E1:** (а) `resolveCompositionTrace` **нигде не вызывается** — подключение к расчёту отложено до E2/E4 (в `projects.ts` E1 не вносил изменений); (б) drift-предупреждения собираются, но не отображаются (Inspector — E2); (в) матрица единиц §22.3 и whitelist §13.1 — предложения rev.4, решения владельца О-1/О-2 не получены; (г) для вычисления `priceAmount` вызывающая сторона обязана передать `priceItems` (единица в `PriceSnapshot` отсутствует — R-03).

### Verification record — Stage 10 / Block 4 · E2 (2026-11-16)

- **Изменённые файлы (8):** `src/lib/configurator/schema.ts`, `src/app/api/projects/route.ts`, `src/app/api/calculation-inputs/route.ts`, `src/lib/server/projects.ts`, `src/lib/admin/calculation-inspector.ts`, `src/app/admin/calculations/[projectId]/page.tsx`, `src/app/api/calculation-inputs/route.test.ts`, `src/app/api/projects/route.test.ts`.
- **Не изменялись (проверено `find -newermt "-70 minutes"`):** `engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, `geometry.ts`, `admin/composition.ts`, `admin/composition-schema.ts`, ADR-06/07/08.
- **Фактические результаты:** `npx tsc --noEmit` → PASS; `npx eslint <8 файлов>` → PASS; `npx vitest run` → **120 файлов / 1259 тестов PASS**; `git diff --check` → без новых замечаний (1 предсуществующее `projects.test.ts:1045`).
- **Архитектурные инварианты:** Engine — единственный источник итогов (тест: `price.total` с pin и без pin совпадает); trace не пишет в `CalculationBreakdown`/`PriceBreakdown` и не сохраняется (E4); legacy-проект без pin → `compositionTrace.status="absent"`, ответ API без поля; неисполняемые условия и `code`/`managed_rule`-количества → block трассировки, не расчёта; нулевых подстановок нет.
- **Найденный и исправленный дефект интеграции:** `findCreateReplay` считал fingerprint без `compositionVersionId`, тогда как `saveProject` — с ним; при добавлении pin в API повторный запрос с тем же `Idempotency-Key` получал ложный 409. Теперь оба места используют один fingerprint (тест: replay 200, конфликт при другом pin 409).
- **Остаточные ограничения:** (а) trace в Inspector вычисляется **live** при каждом открытии — сохранение в историю относится к E4, поэтому инвариант «trace не пересчитывается при чтении истории» пока неприменим; (б) блокирующие диагностики trace не блокируют расчёт (следствие E2-инварианта «trace не изменяет результат Engine») — при E4 это потребует явного решения владельца; (в) сопоставление CompositionLine → CalculationLineId не подтверждено (О-1), в UI помечено как таковое.

### Verification record — Stage 10 / Block 4 · E4 (2026-11-16)

- **Изменённые файлы (7):** `src/lib/configurator/types.ts`, `src/lib/configurator/schema.ts`, `src/lib/server/composition-resolver.ts`, `src/lib/server/projects.ts`, `src/lib/admin/calculation-inspector.ts`, `src/app/admin/calculations/[projectId]/page.tsx`, `src/lib/admin/composition-trace-history.test.ts` (новый).
- **Не изменялись (проверено `find -newermt "-30 minutes"`):** `engine.ts`, `pricing.ts`, `contract.ts`, `display-adapter.ts`, `golden.expected.ts`, `geometry.ts`, `admin/composition.ts`, `admin/composition-schema.ts`, ADR-06/07/08. `SUPPORTED_SCHEMA_VERSION` = 2 и `BUILD_CALC_VERSION` не менялись.
- **Фактические результаты:** `npx tsc --noEmit` → PASS; `npx eslint <7 файлов>` → PASS; `npx vitest run` → **121 файл / 1271 тест PASS**; `git diff --check` → без новых замечаний (1 предсуществующее `projects.test.ts:1045`).
- **Ключевой инвариант доказан тестом:** после удаления текущей CompositionVersion сохранённый исторический trace читается без изменений — это исключает live-пересчёт при открытии истории. Аналогично проверены мутации PriceItem (единица → `RUB_PER_SQM`) и RulesSnapshot: исторические значения не меняются.
- **Атомарность:** trace пишется только внутри того же `updateCollection`-callback, что и `ProjectPriceHistory`; при отказе (preflight 422 / CAS 409) история и trace не появляются частично.
- **Остаточные ограничения:** (а) `CompositionTraceView.trace = null` для `blocked` (построчных данных в снимке нет — только диагностика); (б) Inspector по-прежнему читает текущую CompositionVersion для карточки «Версии и закрепления» — это отображение метаданных, не пересчёт trace; (в) лимит размера снимка не вводился (О-4 — после измерений); (г) `applyProjectPriceHistory` (без production-вызовов) trace не заполняет.

#### E4-fix (2026-11-16)

- **Дефект:** исторические записи с Composition pin и без `compositionTrace` пересчитывались live при открытии Inspector — противоречило требованию «не пересчитывать исторический trace».
- **Исправление:** `getInspectorProject` читает только `latestHistory.compositionTrace`; при его отсутствии возвращает `status:"absent"` / `source:"none"` без вызова `resolveCompositionTrace` и без обращения к текущим Composition/RulesSnapshot/PriceItem. Live-путь вынесен в экспортируемую `computeLiveCompositionTraceView` (`source:"live"`).
- **Проверки:** +4 теста в `composition-trace-history.test.ts`; актуализирован кейс «неизвестный pin» в `api/projects/route.test.ts` (историческое чтение не резолвит pin). Итог: 121 файл / 1275 тестов PASS, tsc/eslint PASS.
- **Не изменялись:** Engine, Pricing, CalculationBreakdown, модель Composition, сохранение `ProjectPriceHistory`, `schemaVersion`, исторические записи, семантика block/warning.

### Verification record — Project Lifecycle (2026-11-17)

- **Спецификация:** ADR Rev.3 (APPROVED, OQ-1…OQ-9) + Implementation Plan Rev.4. Модель D сохранена: новых коллекций, таблиц, миграций, полей `source` и массива `revisions[]` нет.
- **Изменённые файлы (9):** `src/lib/configurator/types.ts`, `src/lib/configurator/schema.ts`, `src/lib/server/project-revisions.ts` (новый), `src/lib/server/projects.ts`, `src/app/api/projects/route.ts`, `src/app/api/projects/[id]/route.ts`, `src/app/api/leads/route.ts`, `src/lib/server/leads.ts`, `src/components/configurator/ConfiguratorStudio.tsx`, `src/components/configurator/LeadModal.tsx`, `src/components/site/LeadForm.tsx` (11 с UI).
- **Тесты (новые/расширенные):** `src/lib/server/project-revisions.test.ts` (15), `src/app/api/projects/[id]/route.test.ts` (14), `src/lib/server/project-lifecycle.integration.test.ts` (4), `src/lib/server/leads-project.integration.test.ts` (+5), `src/lib/server/projects.test.ts`, `src/app/api/projects/route.test.ts`, `src/app/api/projects/[id]/recalculate/route.test.ts`, `src/lib/admin/composition-trace-history.test.ts`.
- **Фактические результаты:** `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npx vitest run` → **127 файлов / 1338 тестов PASS**; `npm run build` PASS (повтор после security-проверки Next.js).
- **Ключевые инварианты доказаны тестами:** ревизия и обновление проекта — один `updateCollection`; `revisionNumber` назначается внутри updater; synthetic id не меняется от `price_event`/replay/`updatedAt` и меняется от конфигурации; `null` в `expectedRevisionId` → 409; legacy → первая физическая ревизия №1; заявка хранит переданную ревизию; ошибки PATCH не раскрывают данные проекта.
- **Браузерная проверка:** CDP на изолированной копии SQLite (`VACUUM INTO`), create → rev1 → edit → rev2 → no-op → заявка с `revisionId` → внешний конфликт → 409 и перезагрузка версии. Production-данные не затрагивались.
- **Отклонения:** `POST` аддитивно возвращает `revisionId`/`revisionNumber`; `reason` ревизии = `"create"` (тип задаёт `kind`); [Исправлено после аудита] PATCH использует существующий composition pin (проверка покрытия + trace), pin не подменяется; `superseded` pin → 422 (OQ-10); устаревшие ожидания recalc-тестов приведены к утверждённому no-op.


### Remediation record — Post-audit (2026-11-17)

- **F-01/F-03/F-16:** `saveProjectRevision` резолвит **существующий** pin проекта (`compositionVersionId`), сохраняет его в событии и trace; CAS `COMPOSITION_PIN_CHANGED`; `superseded`/непокрытая конфигурация → 422 без записи. Тесты: `composition-trace-history.test.ts` (3 новых, реальный resolver). Pin/rules проекта не меняются, исторические snapshots байт-идентичны. Политика superseded — **OQ-10**, rules pin — **OQ-11**.
- **F-02:** порядок «валидация → нормализация → fingerprint»; `mdf/18` → 422; валидная конфигурация не изменяется. Тесты: API + unit.
- **F-04:** семантика `requestFingerprint` config_revision задокументирована; replay/конфликт покрыты.
- **F-05:** документация исправлена (in-process lock; `BEGIN IMMEDIATE` — только запись); fault-тест «исключение в updater не пишет проект»; многопроцессный режим — ограничение.
- **F-06:** добавлены тесты composition pin/superseded/покрытие, replay/конфликт, facadeThickness, no-op, fault injection.
- **F-07/F-08:** no-op не меняет `updatedAt`/историю (тест); сравнение строк только по `amount` — зафиксированное ограничение (OQ-12) + characterization-тест.
- **F-09…F-15:** удалён мёртвый `isSyntheticRevisionId`; исправлен `source` в плане; POST-ответ без изменений; rate-limit до парсинга; безопасные ошибки server-state; `operationId` только в заголовке; replay возвращает текущее состояние.
- **Проверки:** `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npx vitest run` — 127 файлов / 1362 теста PASS; `npm run build` PASS (повтор после security-проверки Next.js).
- **Browser (CDP, disposable SQLite copy):** create → rev1; edit → rev2 (тот же projectId, 210100 → 189100 ₽); no-op; заявка с revisionId = rev2; внешний PATCH → rev3; локальное сохранение → 409 → «Загрузить актуальную версию» → rev3.
- **API live-check:** параллельные PATCH → `[200, 409]`; legacy synthetic → физическая ревизия №1; replay → без новой ревизии; чужой fingerprint с тем же ключом → 409; `operationId` в теле → 422; `revisions[]` отсутствует.
- **Не изменялись:** ADR (кроме ранее синхронизированного §10.2), Engine/Pricing/golden, storage, production data.


### Final acceptance record — OQ-10/OQ-11/OQ-12 (2026-11-17)

- **OQ-10 (APPROVED, CLOSED):** fail-closed для superseded pin. Тест `composition-trace-history.test.ts`: PATCH → 422 `COMPOSITION_VERSION_INVALID` (`inputs.composition`), проект байт-идентичен до/после; рядом публикуется новый published-состав — автоматического переприкрепления нет; API-ошибка безопасна (404 без деталей).
- **OQ-11 (APPROVED, CLOSED):** pin `rulesSnapshotId` проекта не меняется; trace ревизии фиксирует фактически использованный снимок (`rules-test-fixture-2`), исторический trace неизменен. Новых сущностей нет.
- **OQ-12 (CLOSED):** `ProjectPriceHistory.lineIds` (additive, из существующего `CalculationLine.id`); `commercialBreakdownEquals` сравнивает `id → amount` при наличии id у обеих сторон, иначе — суммы. Публичный `PriceLine`/GET/golden не менялись. Тесты: 7 unit + 3 integration (lineIds в событии, разные id при равных суммах → `price_event`, legacy → no-op).
- **Проверки:** `npx tsc --noEmit` PASS; `npx eslint .` PASS; `npx vitest run` — 127 файлов / 1362 теста PASS; `npm run build` PASS; production data не изменялись.

### UI: плитка фартука (2026-11-18)
- **Объём:** только визуальный слой 2D-схемы кухни. Схема конфигурации, Engine, формулы, цены, API, БД, сохранение проектов не изменялись.
- **Геометрия:** фартук = `counterTopY − wallBottomY` (56 см, `KITCHEN_LIMITS.wallGapAboveCountertop`), ширина — суммарная ширина кухни; рисунок в масштабе 1 ед. = 1 см, слой позади модулей.
- **Проверка покрытия:** unit-тест растеризует ячейку паттерна (шаг 0,25 см, inset 0) и требует ровно одно покрытие на точку для прямой, вразбежку и ёлочки → решётка ёлочки (векторы (3,1)/(−1,1), пары в (0,0), (3,1), (2,2), (1,3)) корректна.
- **Ограничение:** ёлочка недоступна для 20×30/10×10/5×5/2×2 (стороны не 1:2); для 60×120 доступна.
- **Проверки:** 129 файлов / 1383 теста PASS; `tsc`, `eslint`, `build` PASS; браузер — кухня (форматы, укладки, цвета, масштаб) и шкаф (секции нет, ошибок нет).

### UI: разрез мойки и коммуникации (2026-11-18)
- Изменён только слой рендера `KitchenScene.tsx` (режим «Наполнение»): чаша мойки в разрезе (визуальная глубина 20 см, наклон стенок, слив) и красноватый пунктирный контур объёма коммуникаций под чашей.
- Данные берутся из существующего `sinkLayout` (comms-секции), новых полей/сущностей/схем нет; Engine, цены, сохранение не затрагивались.
- Проверки: контур не рисуется при выключенном наполнении, при включении — ровно один; подпись «Коммуникации» внутри контура; 129 файлов / 1383 теста PASS; `tsc`, `eslint`, `build` PASS.

### UI: правило «2 опоры» (2026-11-18)
- Объём: `sink.ts` (геометрия секций/перегородок), `validation.ts` (fail-closed ошибка), `KitchenPanel.tsx` (тексты/блокировка), тесты. Схема конфигурации, Engine-формулы, API, БД не изменялись; новых полей/сущностей нет.
- Авто-перегородки выводятся из `sinkStorage` (полки/ящики) в `sinkLayout`; без наполнения их нет — «рисовать не надо» выполнено через `sectionCuts`.
- Конфликт (перегородке не хватает места) → `supportConflict` → `sinkPartitionConflicts` → блокировка UI + ошибка валидации + нормализация снимает наполнение.
- Влияние на расчёт: перегородки отдельно не тарифицируются; измениться может только число опор (support positions) при появлении реальной перегородки — это следствие фактической геометрии, не изменение формул.
- Проверки: 129 файлов / 1386 тестов PASS; `tsc`, `eslint`, `build` PASS; браузерный сценарий владельца подтверждён (перегородка появляется/исчезает вместе с полками).

### UI: зона коммуникаций не растягивается бутылочницей (2026-11-18)
- **Доказано кодом (до правки):** `KitchenScene` считал чашу и контур по `min…max` всех comms-секций. `applyBottleCut` помечает остаток секции за границей бутылочницы как comms (`deadRanges`, `sink.ts`), поэтому при бутылочнице в секции 2 span выходил за монтажную зону мойки — нижняя часть (чаша/контур/подпись) растягивалась.
- **Исправление:** `SinkLayout.zoneLeftCm/zoneRightCm` — монтажная зона мойки, клампнутая по боковинам; сцена рисует чашу, контур и подпись по ней. Секции/`deadRanges` не менялись: остаток по-прежнему не редактируется.
- Объём: `sink.ts` (аддитивные поля layout), `KitchenScene.tsx` (рендер), `sink.test.ts` (2 кейса). Схема, Engine, pricing, API, БД не затронуты.
- Проверки: прогон тестов / `tsc` / `eslint` / `build` **не выполнен** — в сессии недоступен запуск команд; статическая сверка типов и путей выполнена.

### Geometry QA Module (2026-11-18)
- **Объём:** новый серверный QA-модуль `src/lib/qa/*`, admin-маршруты `/admin/qa[/id]`, API `/api/admin/qa*`, раздел навигации. Калькулятор, схемы конфигурации, Engine, pricing, Composition Management, публичные API не изменялись; существующий storage-слой переиспользован.
- **Единый источник геометрии:** QA не дублирует формулы — layout строится на `kitchenFacadeField`, `facadeStack`, `sinkLayout`, `sinkGeometry`, `computeSupports`, `kitchenLowerTotalHeightCm`, `kitchenCountertopOverhangMm`, `SINK_RULES`, `KITCHEN_MODULES`, `KITCHEN_LIMITS`. Позиционирование модулей в ряду повторяет последовательную сумму ширин KitchenScene (единственная не перенесённая в helper часть — MARGIN сцены 8 см, в QA координаты относительные, на проверки не влияет).
- **Классификация:** ERROR — подтверждённое нарушение; WARNING — подозрительный случай (смешанные глубины, отсутствие опор при технике); INVALID_CONFIGURATION — конфигурация не проходит `validateConfig` (проверки геометрии для неё не считаются ложными ошибками); SKIPPED — нет драйвера visual. Касание граней и конструктивные наложения (фасад на корпус, цоколь под корпусом, столешница над корпусом) исключены из пересечений допуском 0.001 см и явными правилами.
- **Риски/ограничения:** (1) visual-группа по умолчанию SKIPPED без Playwright/CDP — проверено live через Chrome CDP на dev-сервере (5/5 PASS); (2) runner in-process и однопроцессный (ADR-01 single instance) — после жёсткого завершения процесса запуск помечается `interrupted` по stale heartbeat; (3) хранение ограничено 20 запусками / 300 результатами на запуск, артефакты удаляются вместе с удалёнными запусками; (4) admin-мутации расходуют общий rate-limit (6/10 мин) — это существующая защита, для QA отражено в 429.
- **Проверки:** `vitest` 130 файлов / 1401 тест PASS; `tsc --noEmit` PASS; `eslint .` PASS; `next build` PASS; Docker rebuild + health 200; браузерный E2E (Chrome CDP) пройден; live full-run 845 тестов (99.8% pass, 0 ERROR/WARNING, 2 INVALID — реальные невалидные stress-конфигурации, 5/5 visual PASS).

### Аудит 2026-11-20: визуальные правила конфигуратора и отмена геометрии фасада
- **Объём изменений (UI/2D, без изменения схемы данных):**
  - фон 2D-сцены `#CDD3D9` вместо тёплого бежевого градиента (контраст материалов: минимум 1.16 против 1.02);
  - корпус модулей — в цвет корпуса (новый градиент `-body`), задняя стенка ХДФ — всегда белая, внутренние боковины — цвет корпуса, подпись зоны коммуникаций тёмная;
  - цоколь — одна непрерывная полоса на весь нижний ряд;
  - ручки по правилу: горизонтально у кромки, отступ 4 см; линия ручки = линия верхнего фронта «Блока ящиков» (`handleEdgeOffsetCm`, 3 ящика → 10,1 см), верхний ряд — зеркально снизу, чередование по позиции; пенал — вертикально 4 см от левого края по центру столешницы;
  - врезной профиль — по кромке открывания (у фронтов ящиков — верхняя кромка);
  - геометрия фасада отменена: наценки ×1.16/×1.08 убраны из `pricing.ts`/`engine.ts`, блок «Геометрия фасада» и рамка шейкера удалены, `facadeStyle` нормализуется к `flat`; админ-справочник сохранён с множителем 1.
- **Формулы и golden:** стоимость фасадов = площадь × ставка материала; golden перегенерированы (kitchen-premium −16 %, гардероб −8 %). Engine и legacy-расчёт согласованы.
- **Данные:** схема и API не расширялись; `facadeStyle` сохранён для совместимости, старые черновики/проекты открываются как «Ровный» (цена пересчитывается вниз — согласовано владельцем).
- **Проверки:** `tsc` PASS, `eslint .` PASS, `vitest` 1427 тестов PASS; Docker rebuild; CDP production — вкладки 32/32, ручки/цоколь 17/17, профиль 7/7, наполнение 4/4, подрезка верхнего ряда 9/9, отсутствие блока стилей 6/6, старые черновики → flat 4/4.
- **Остаточные ограничения:** гардероб визуально не переведён на белые задние стенки (правило запрашивалось только для кухни); справочник стилей в админке остаётся историческим и ни на что не влияет.

### Аудит 2026-11-20: модуль «Варочная + духовой шкаф» (`hobOven`)
- **Бизнес-требование:** стандартная секция 600 мм с варочной панелью в столешнице и встроенным духовым шкафом 595×595×550; в цену входит только мебельная работа (вырез, ниша, усиление) и мебельные части корпуса/фасада — техника не тарифицируется.
- **Решение по геометрии:** фронт сверху вниз — вентзазор 30 мм (20–40), стекло духовки 595 мм, усиленный горизонт 16 мм, мебельная створка снизу (при H 85 см — 22,5 см). Ниша: ширина 568 мм (600 − 2×16) при корпусе духовки 560 мм; панель 595 мм перекрывает торцы боковин; ХДФ в нише не ставится. Задний зазор корпуса 558 − 550 = 8 мм — следствие принятого ранее правила «корпус + ХДФ 3 + фасад ≤ 580 мм» (global-константы не менялись).
- **Почему отдельный тип:** `hob` не имеет ниши/усиления/вентзазора и настраивается по ширине; флаг внутри `hob` смешал бы два разных состава. Отдельный `hobOven` + перекрёстные лимиты исключают двойную варочную/духовку.
- **Fail-closed:** новая позиция `kitchen.ovenReinforcement` и пресет `kitchen.module.hobOven.basePrice` требуют новой опубликованной PricingVersion; закреплённый состав должен содержать строки `hobOven` (`COMPOSITION_MODULE_COVERAGE`). Старые проекты не затрагиваются, история не переписывается.
- **Почему цена корректна:** `optionsCost(hobOven) − optionsCost(base) = hobCutout + ovenNiches + ovenReinforcement` (проверено тестом), корпус отличается только `basePrice` пресета, площадь фасада считается по фактическому полю без зоны техники. Ни одна строка breakdown не содержит стоимости прибора.
- **Остаточные ограничения/наблюдения:** (1) глубина ряда при наличии `hobOven` ограничена снизу 55 см — на всю нижнюю линию (общая глубина ряда, существующее правило); (2) фиксированные сценарии QA-группы `combination` (`c-sink` 90 см на standard-опорах) дают ERROR «пролёт > 60 см» — дефект существовал до этой задачи и не связан с `hobOven`, зафиксирован для отдельного решения; (3) визуальная проверка выполнения — server-render 2D-сцены в тесте (CDP/Docker в сессии не запускались).
- **Проверки:** `tsc` PASS, `eslint .` PASS, `vitest` 133 файла / 1442 теста PASS, `next build` PASS.

### Выпуск данных 2026-11-20 (после внедрения `hobOven`)
- **Причина:** production работал на образе и опубликованной `price-demo-2026-01` (snapshot 95), в которой нет ставок нового модуля — конфигуратор не мог посчитать `hobOven`.
- **Изменение контента:** `PRICING.version` → `demo-2026-02`; в `LEGACY_IMPORT_EXCLUDED_IDS` добавлены снятые CFG-12 материалы (2 столешницы, 2 цоколя), иначе импорт падал на 4 конфликтах «нет источника суммы» — суммы этих позиций берутся из опубликованного снимка (существующий механизм `legacySnapshotAmount`).
- **Миграция данных:** добавлены 2 PriceItem и ModulePreset `hobOven`; `importPriceItems` создал черновик `price-demo-2026-02` (97 = 95 + 2), `publishPricingVersion` опубликовал (seq 3), `price-demo-2026-01` → superseded. Старые проекты и история не переписаны; удаление/перезапись данных не выполнялись.
- **Проверки:** live API `POST /api/calculation-inputs` (create, `hobOven` 60 + тумба 40) → ok, `priceVersion=price-demo-2026-02`, basePrice 11 600 / вырез 2 800 / ниша 2 200 / усиление 1 800; home 200; `tsc`/`eslint` PASS; `vitest` 1442 PASS.
- **Ограничение:** состав (`composition-versions.json`) в production отсутствует — preflight состава для create не используется; при появлении закреплённого состава потребуется новая версия со строками `hobOven`.

### Правка 2026-11-20: фронт под духовкой и название модуля
- **Что изменилось:** модуль называется «Варочная + духовка»; фронт под техникой — выдвижной ящик (по умолчанию) или глухой неподвижный фасад. У модуля нет распашных створок и петель: раньше на 22-см фронт начислялась петля и ручка створки, что не соответствовало конструкции.
- **Почему:** фронт 22 см под духовкой — это ящик либо декоративная панель; петли/створка вводят в заблуждение и завышают цену. Ручка на схеме должна подчиняться правилу «Блока ящиков».
- **Цена:** фронт всегда в площади фасада; `drawer` добавляет `kitchen.drawerSlide`, при `hinge = soft` — `kitchen.drawerSoftClose`, при `handle ≠ none` — стоимость ручки; `blank` — без фурнитуры. `blank` визуально без ручки.
- **Совместимость:** поле additive-optional; записи без `hobOvenFill` читаются как `drawer`, миграция данных не требуется. Схема конфигурации расширена (`hobOvenFill`), старые проекты валидны.
- **Проверки:** `tsc` PASS, `eslint .` PASS, `vitest` 1446 PASS; образ пересобран, контейнер перезапущен; live API принимает оба варианта, бандлы содержат новый код.

### Аудит 2026-11-25: Г-образный угловой модуль кухни (2D-схема «План»)
- **Требование:** единый Г-образный корпус между двумя перпендикулярными стенами, вид сверху; честный L-вариант (выбор владельца вместо визуального MVP); 4 ориентации (0/90/180/270), настраиваемые габариты по обеим стенам, без наложений/разрывов/двойных контуров, выделение и интерактив всего модуля, без регрессий прямых модулей.
- **Решение по геометрии:** контур угла — объединение рук `[0,A]×[0,tm]` и `[0,ts]×[0,B]` одним замкнутым 6-вершинным SVG-путём; общая угловая площадка попадает в контур ровно один раз (площадь проверена формулой shoelace в тесте), линия стыка — внутренний хорд, фасад — одна створка на основной ноге. Поворот — один transform вокруг внешнего угла стен; раскладка ног не зависит от ориентации.
- **Почему отдельный режим «План»:** фронтальная проекция (единственная схема до задачи) не может показать L-форму — по построению 1 ед. SVG = 1 см, X = ширина ряда. План — новая additive-проекция; переключатель в шапке, автопри наличии угла.
- **Совместимость:** новые поля strict-схемы только additive-optional (`row`, `cornerSide`, `orientation`), старые проекты читаются без миграции; `row` очищается без угла; габариты зажимаются в лимиты каталога. Расчёт стоимости, API, хранение, геометрия прямых модулей не менялись.
- **Админ-импорт (обоснование):** добавление типов в `KITCHEN_MODULES` ломало контрактные счётчики CA-T-208 (91 PriceItem / 88 snapshot / 9 пресетов). Решение — фильтр по данным `basePrice > 0` в `buildImportSpec`/`buildModulePresets` (не список типов): углы с неподтверждённой ставкой не создают ставок 0 ₽ и не проходят в preflight; при подтверждении тарифа пресет включится автоматически. Счётчики и ожидания тестов не подгонялись.
- **Остаточные ограничения/наблюдения:** (1) тариф углового модуля не подтверждён — `basePrice = 0`, модуль бесплатен до решения владельца; (2) дефолтные габариты 90×90 и «фасад = одна створка на основной ноге» — вопрос владельцу; (3) визуальная проверка — server-render 2D-схем в тестах (браузерный CDP/Docker в сессии не запускались); (4) QA-генератор строит только прямые ряды — углы покрыты отдельными тестами плана.
- **Проверки:** `tsc` PASS, `eslint .` PASS, `vitest` 142 файла / 1507 тестов PASS, `next build` PASS.

### Ревизия 2026-11-25: тарификация Г-образного угла (CA-T-208)
- **Требование владельца:** угловой модуль должен рассчитываться так же, как остальные; вторая нога (`cornerSide`) отдельно не тарифицируется.
- **Что было:** `basePrice = 0` и исключение из импорта → engine падал на `нет ModulePreset "kitchen:corner"` (угол блокировал расчёт, а не «стоил 0»).
- **Что изменено:** `corner` 8 200 ₽, `wallCorner` 6 800 ₽ (аналоги base/wall); ставки и пресеты проходят в реестр; угол включён в длину столешницы (иначе паритет с base не сходился на 8 550 ₽ — дефект найден тестом); углы добавлены в composition-типы/группы.
- **Ревизия контракта CA-T-208:** 91 PriceItem / 88 snapshot / 9 пресетов → **93 / 90 / 11** (состав расширен на 2 угловых типа). Оракулы обновлены осознанно; формулы и алгоритм ценообразования не менялись, `cornerSide` в цену не входит.
- **Остаточное предусловие:** production нужна новая опубликованная PricingVersion с угловыми ставками; до публикации конфигурация с углом остаётся fail-closed (это ожидаемое состояние, не дефект кода).
- **Проверки:** `tsc` PASS, `eslint .` PASS, `vitest` 143 файла / 1512 тестов PASS, `next build` PASS.

### Выпуск данных 2026-11-25 (угловые ставки)
- **Причина:** после тарификации углов локальное хранилище не содержало ставок/пресетов углов — preview оставался fail-closed.
- **Изменение:** `PRICING.version` → `demo-2026-03`; импорт добавил 2 PriceItem (corner 8 200, wallCorner 6 800) без конфликтов; опубликована `price-demo-2026-03` (seq 4, snapshot 99 = 90 used + 9 legacy), `price-demo-2026-02` → superseded. Пресеты углов (2) добавлены разовой миграцией по `buildBootstrapPlan` (admin API не создаёт пресеты; bootstrap refuses при наличии published).
- **Безопасность:** перед операцией снят SQLite-backup; удалённый production не затрагивался; старые проекты, закреплённые за прежними версиями, не мигрировали.
- **Проверка:** live POST `/api/calculation-inputs` (preview с углом) → 200, total 90 000 ₽, ставка угла в снимке 8 200 ₽; временные скрипты удалены; `tsc`/`eslint`/`vitest`/`next build` — см. итоговый прогон.

### Аудит 2026-11-25: аксонометрическая схема угловой кухни
- **Требование:** видеть обе стороны Г-образной кухни одновременно на одной мебельной схеме, без 3D-движка; прямая кухня — без изменений.
- **Архитектура:** одна локальная модель (X вдоль основной стены, Y вдоль перпендикулярной, Z вверх, угол — origin) и одна линейная проекция; все элементы (корпуса, фасады, панели, столешница, цоколь, опоры, размеры, hit-области) выводятся из неё. Независимого масштабирования сторон нет.
- **Геометрия:** угловой модуль — union двух ног (общая часть один раз), столешница — L-плита без наложения; ноги начинаются ровно за габаритом угла; painter's algorithm с детерминированным порядком.
- **Интерактивность:** SVG hit-testing по фактическим полигонам, выделение угла целым L-контуром, перемещение вдоль ноги; никакой параллельной системы управления конфигурацией.
- **Ограничения:** наполнение (короба/полки) и рисунок плитки/чаши мойки в аксонометрии не детализированы; расчёт, API, хранение, админка, геометрия прямых модулей не менялись.
- **Проверки:** `tsc` PASS, `eslint .` PASS, vitest 145 файлов / 1534 теста PASS, `next build` PASS, браузерная проверка (Chrome headless) угловой и прямой кухни.

### Точечный аудит 2026-11-25: глубины рядов и угловые модули
- **Правило:** глубина унифицируется внутри ряда; верхний и нижний ряды независимы. Угловые модули следуют глубине своего ряда.
- **Дефект 1:** `normalizeKitchenDepth` брала глубину `modules[0]`; угловой модуль, стоящий первым (или добавленный/переставленный), переопределял глубину всего ряда. Исправлено: anchor — первый обычный модуль ряда; UI (`depthRange`, `addModule`) использует тот же якорь.
- **Дефект 2:** аксонометрия строила `wallCorner` по глубине нижнего ряда (`mainFloorDepth`/`sideFloorDepth`). Исправлено: отдельные `mainUpperDepth`/`sideUpperDepth` из верхних модулей; нижний угол по-прежнему по нижнему ряду.
- **Проверки:** `depth-coupling.test.ts` (6) — независимость верх/низ, порядок в массиве, глубина верхнего угла в аксонометрии и плане; полный прогон 146 файлов / 1540 тестов PASS; tsc/eslint/build PASS; визуальная проверка «Угол» на демо-проекте.
- **Не менялись:** расчёт, API, хранение, типы модулей, геометрия прямых модулей.

### Аудит 2026-11-25: вид «на уровне глаз» (перспектива)
- **Требование:** показывать угловую кухню не сверху, а от первого лица на уровне человеческих глаз.
- **Реализация:** перспективная камера (165 см, азимут 10–80°, FOV 55°) над той же единой моделью X/Y/Z; все элементы (корпуса, фасады, столешница, цоколь, опоры, hit-области, выделение) проецируются одной функцией с перспективным делением. Ориентация 0/90/180/270 применяется к камере и точкам согласованно.
- **Совместимость:** параллельная аксонометрия сохранена режимом «Сверху»; «Фасад» и «План» без изменений; прямая кухня — прежняя фронтальная схема. Параметры вида — локальное состояние, не конфиг/API.
- **Ограничения:** перспективные искажения (дальняя сторона меньше) — свойство проекции, не дефект; размерные линии экранные и вынесены за габарит; наполнение/плитка/чаши по-прежнему не детализированы.
- **Проверки:** tsc PASS, eslint PASS, 146 файлов / 1550 тестов PASS, next build PASS; визуальная проверка в браузере (демо-проект): обе стороны, верхние/нижние модули, ручки, столешница, переключатель «Глаза/Сверху».

### Аудит 2026-11-25: сторона угла и вид «на уровне глаз»
- **Причина «зеркала»:** камера стоит снаружи угла, поэтому основная стена уходит влево. Решено свойством кухни, а не зеркалом экрана.
- **Модель:** additive-поле `handedness` (`right` по умолчанию) на угловых модулях; одно значение на нижний/верхний угол, приоритет нижнего; поле снимается с обычных модулей. Схема strict-обновлена, миграция не требуется.
- **Геометрия:** план — зеркалирование в −Y (`mirrorPlanY`); аксонометрия/перспектива — зеркалирование до поворота ориентации с переносом камеры, hit-области и выделение строятся из той же проекции. Расчёт/API/хранение не менялись.
- **UI:** сегмент «Правый/Левый угол» в панели угла; настройка высоты камеры удалена (фиксировано 165 см), остался «Ракурс».
- **Проверки:** 147 файлов / 1561 тест PASS; tsc/eslint/build PASS; скриншоты: правый угол (9kxcw6gm) и левый угол (du4xc5wy) — ответвление на противоположной стороне, оба ряда и верхние модули корректны.

### Уточнение 2026-11-25: удалён вид «Сверху»
- Из пользовательского интерфейса удалён переключатель «Глаза/Сверху» и режим параллельной аксонометрии сверху. «Угол» = только перспектива на уровне глаз (165 см) с регулятором ракурса (азимут 10–80°).
- `KitchenAxonometric` принудительно строит перспективу; `angleDeg`-проп удалён. «Фасад»/«План» не менялись; расчёт/API/хранение не затронуты.
- Проверки: tsc/eslint PASS, 147 файлов / 1561 тест PASS, next build PASS; визуальная проверка в браузере (в шапке нет «Сверху»).

### Аудит 2026-11-25: фасад по стене и удаление параллельной проекции
- **Дефект:** в режиме «Фасад» угловой модуль рисовался как прямогонный на всю ширину A (B), хотя на одной стене видна только его половина от внутреннего угла.
- **Решение:** слой `wallFacade` вычисляет видимые ширины по глубинам рядов (`A − ts`, `B − tm`) и отдаёт фасаду конфигурацию одной стены (угол-половина + модули этой ноги, оба ряда). Прямая кухня возвращается без изменений; исходная конфигурация не мутируется.
- **UI:** стрелка у стороны угла переключает стены; при скрытом выбранном модуле выбор переходит на угол. Кнопки перемещения у угла скрыты.
- **Удаление параллельной проекции:** из `axonometric.ts` удалены параллельный базис и все связанные экспорты/ветки; осталась только перспектива на уровне глаз (165 см, азимут 10–80°). Тесты переведены на перспективу.
- **Проверки:** 148 файлов / 1568 тестов PASS; tsc/eslint/build PASS; CDP: «Фасад» — стена A 34+60+60+60 (214 см), после стрелки — стена B 34+50 (105 см, верхний ряд 55+50); без NaN и обрезаний.

### Отмена «правого/левого угла» (2026-11-25)
- **Обнаружено:** зеркалирование всей модели для `left` помещало основную ногу за основную стену (`y = −depth`); в фиксированной комнате такая геометрия невозможна. Поэтому «правый/левый» как свойство модели некорректно, а фасады (1D-развёртки) от него не зависели.
- **Решение:** свойство удалено из UI и геометрии; `handedness` оставлен в схеме только для чтения старых проектов (игнорируется, снимается нормализацией). Стороны смотрятся через «Стена A/B» в режиме «Фасад»; ориентации 0/90/180/270 сохранены.
- **Проверки:** tsc/eslint/build PASS, 147 файлов / 1560 тестов PASS; SSR: стена A и B показывают свои модули и половины угла (34.2/84.2 на несимметричном угле); visual: панель без «Стороны угла».

### Аудит 2026-11-25: зеркальный вид вместо «правого/левого угла»
- **Причина:** физическая зеркальная L-геометрия в фиксированной комнате невозможна; свойство `handedness` удалено. Вместо него добавлен **режим отображения** «Отразить» (угол слева/справа), не меняющий модель.
- **План:** отражает X после ориентации; стены, размеры, hit и выделение согласованы; подписи нормализованы по углу (не вверх ногами).
- **Угол:** отражает экранный X камеры; все полигоны/хит/размеры из одной проекции.
- **Фасад:** зеркалит раскладку ряда (порядок и позиции), угол на правом краю; цоколь/столешница/опоры/перемещение учитывают зеркало; стрелка стены — со стороны угла.
- **Ограничение:** внутренние детали модулей не отражаются (только расположение); это осознанный компромисс для читаемости, геометрия проекта не меняется.
- **Проверки:** tsc/eslint/build PASS, 148 файлов / 1564 теста PASS; CDP-скриншоты «Фасад», «План», «Угол» в зеркале.

### Аудит 2026-11-25: чипы, DnD, тёмная тема, план
- **Чипы:** раньше шли в порядке массива; теперь — в порядке 2D-раскладки (угол → основная нога → ответвление), зеркало разворачивает порядок. Перестановка реализована в `kitchenMove` и ограничена одной зоной/ногой; порядок массива по-прежнему определяет схему.
- **Тёмная тема:** переключатель в шапке, `html.dark`, системная тема + localStorage, без вспышки (inline script). Переопределены токены, панели, чипы, сцена; подписи/размеры на тёмной сцене читаемы.
- **План:** зеркальный вид проверен в обе стороны (точки/стены/размеры), текст размеров не переворачивается и сдвинут от линии на 4 ед.
- **Проверки:** tsc/eslint/build PASS, 149 файлов / 1568 тестов PASS; CDP-скриншоты (тёмная тема, план слева/справа, зеркальные чипы).

### Уточнения 2026-11-25: drag-слот, плоская тема, разметка
- **DnD:** добавлен визуальный слот под перетаскиваемый чип (`before/after` по курсору), порядок меняется в `reorderKitchenModule`, схема перерисовывается; перестановка ограничена зоной/ногой.
- **Тема:** убраны градиенты тёмного фона — стандартный `#121212`, панели `#1a1a1a`, сцена `#1c1c1c`.
- **Разметка высот:** сторона выбирается противоположно углу/чипу (угол слева → справа; угол справа → слева), текст повёрнут, пересечений с чипом нет.
- Проверки: tsc/eslint/build PASS, 149 файлов / 1569 тестов PASS; CDP-скриншоты и смена порядка чипов.

### Уточнения 2026-11-26: drag, контраст, согласование плана и угла
- **DnD:** причины «странного» поведения — слот менял геометрию под курсором и расчёт индекса возвращался на первом чипе ряда. Исправлено: контейнерный расчёт по замороженным rect, один слот на зону, цель только из той же ноги, корректная вставка до/после. Проверено CDP.
- **Тема:** убраны градиенты (стандартный `#121212`), усилен контраст размерных подписей/линий на тёмной сцене.
- **Разметка высот:** сторона противоположна чипу угла; пересечений нет.
- **План vs Угол:** перспектива по умолчанию зеркалится, чтобы основная нога была справа, как в плане и фасаде A; «Отразить» согласованно меняет обе стороны.
- Проверки: tsc/eslint/build PASS, 149 файлов / 1569 тестов PASS; CDP-скриншоты.

### Уточнение 2026-11-26: drag на pointer-events
- HTML5 DnD заменён на pointer-events: надёжный drop после перерисовки слота, поддержка мыши и тача, порог 6 px отделяет клик от перетаскивания, клик без движения сохраняет выбор.
- Проверено реальными событиями CDP: слот появляется, при отпускании чип встаёт в разрыв, схема перерисовывается.

### Уточнение 2026-11-26: точность drop-позиции
- **Причина ошибки «через две ячейки падает в первую»:** прежний `chipInsertIndex` возвращал индекс на первом чипе ряда, а drop использовал последний pointermove.
- **Исправление:** выбор ближайшего чипа по расстоянию до центра с учётом переноса строк; сторона вставки — по курсору относительно центра; пересчёт цели на pointerup по координатам отпускания.
- **Проверки:** CDP реальные mouse-события (перетаскивание через 2 чипа), tsc/eslint/build, 149 файлов / 1569 тестов PASS.

### Уточнение 2026-11-26: drag «в предыдущую»
- **Причина:** список чипов смешивает основную ногу и ответвление; цели ограничивались своей ногой, поэтому бросок через чипы ответвления выбирал предыдущий разрешённый модуль.
- **Решение:** разрешён перенос между стенами с изменением `row`; угол не перетаскивается. Drop выполняется в показанный разрыв (WYSIWYG), а не по координатам pointerup.
- **Проверки:** CDP (2 ячейки вправо/влево, перенос на другую стену), tsc/eslint/build, 149 файлов / 1571 тест PASS.

### Тёмная тема: источник градиента (2026-11-26)
- **Причина:** декоративные radial-gradient свечения (Hero, Footer, MiniConfigurator, Promotions, Projects) и шумовой слой `body::before`, а не базовая тема.
- **Решение:** в `html.dark` скрыты `[aria-hidden][style*="radial-gradient"]`, отключён шумовой слой, `html`/`body` — `#121212`. Фон стал ровным.
- **Проверки:** скриншоты главной и конфигуратора; tsc/eslint/build PASS, 149 файлов / 1571 тест PASS.

### Аудит 2026-11-26: отображение ползунков
- **Дефект:** трек `input.range` был `rgba(22,19,16,0.15)` (2px) — в тёмной теме сливался с фоном, были видны только риски/pins.
- **Решение:** трек 3px, контрастный в обеих темах (`rgba(22,19,16,0.22)` / `rgba(255,255,255,0.24)`), добавлен `::-moz-range-track`. Проверены все ползунки калькулятора и мини-конфигуратора.
- **Проверки:** скриншоты тёмной/светлой темы, build PASS, 149 файлов / 1571 тест PASS.

### Аудит 2026-11-26: высоты в виде «Угол»
- **Проблема:** одна общая высота (wallTop + 6) пересекалась с пеналами и не давала привычных значений нижнего/верхнего ряда.
- **Решение:** три отдельные высоты — низ до столешницы, пенал, верх от пола; линии вынесены за projected bbox, подписи разнесены по высоте; длина/ширина сохранены.
- **Проверки:** тесты геометрии (18 в axonometric.test.ts), скриншот, tsc/eslint/build, 149 файлов / 1571 тест PASS.

### Аудит 2026-11-26: паритет вида «Угол» с «Фасадом»
- **Проверено:** палитра/градиенты, корпуса и боковины, фасады и панели, ручки, столешница (мойка/варочная/смеситель), цоколь, опоры, техника пенала/холодильника, вытяжка, бутылочница, подсветка, сетка модулей, выделение/ошибки, размеры.
- **Исправлено:** градиенты приведены к фасаду; добавлены вырез/чаша/смеситель мойки и панель варочной; вырезы рисуются поверх (painter-sort их скрывал); цоколь стал непрерывным (2 полосы вместо сегментов); ручки расставлены по правилам (низ/верх/ящики/пенал/бутылочница); добавлены ниши техники, линия холодильника, зона вытяжки, рама бутылочницы; «Сетка модулей» работает.
- **Остаточные ограничения:** рисунок плитки фартука не рисуется (только цвет); «Показать наполнение» в «Угле» скрыто (реализовано в фасаде/плане); детализация чаши/техники/холодильника схематичная.
- **Проверки:** 149 файлов / 1573 теста PASS; tsc/eslint/build PASS; скриншоты rich-конфигурации (`g3pc99rk`) в «Угле» и «Фасаде».

### Аудит 2026-11-26: камера «Угла»
- **Сохранение:** `cameraStore` хранит вид и зеркало в localStorage (`formakub-camera`), читает при старте, пишет при изменении; значения нормализуются (clamp).
- **Dev-режим:** `?devcamera=1` (или env) показывает панель «Камера (dev)»; ПКМ-орбита, СКМ/Shift+ПКМ-пан, колесо-зум; слайдеры азимута/наклона/дистанции/крена/FOV; сброс к дефолту.
- **Проекция:** добавлены `elevationDeg`, `distanceScale`, `rollDeg`, `panX/panY`; наклон/дистанция меняют положение камеры, крен/пан — экранное преобразование; сортировка по глубине и hit-области согласованы.
- **Проверки:** CDP (панель, слайдеры, колесо, ПКМ, reload), tsc/eslint/build, 149 файлов / 1575 тестов PASS.

### Уточнение 2026-11-26: доступ к dev-камере
- **Проблема:** панель включалась только `?devcamera=1`, кнопки не было — пользователь её не видел.
- **Решение:** добавлена видимая кнопка «Камера» в шапке вида «Угол» (иконка, aria-pressed), открывающая панель; URL/env оставлены для авто-открытия. Настройки камеры сохраняются в localStorage.
- **Проверки:** CDP (кнопка+панель), tsc/eslint/build, 149 файлов / 1575 тестов PASS.

### Уточнение 2026-11-26: свободная dev-камера
- **Добавлено:** свободное перемещение цели по всем осям X/Y/Z (клавиши WASD/QE, слайдеры и сохранение), орбита ЛКМ по фону/ПКМ, пан СКМ/Shift, зум колесом, стрелки — орбита.
- **Проверки:** CDP (target W/D/E, ЛКМ-орбита, persistence), tsc/eslint/build, 149 файлов / 1575 тестов PASS.

### Уточнение 2026-11-26: dev-камера отдельно от пользовательской
- **Задача:** свободный 3D-вид только в режиме разработки; «Ракурс» не должен блокировать поворот; выход из режима возвращает пользовательские настройки вида.
- **Решение:** `devView` — отдельное локальное состояние; в dev-режиме скрыты «Ракурс»/«Отразить», разрешены полный азимут 0–360°, отрицательный наклон, больший диапазон дистанции/FOV; WASD/QE и слайдеры двигают цель по X/Y/Z. Пользовательский `cameraStore` в dev не изменяется.
- **Проверки:** CDP: dev-слайдеры (300°/−30°), store неизменен, после выхода восстановлен пользовательский viewBox; tsc/eslint/build PASS, 149 файлов / 1576 тестов PASS.

### Аудит 2026-11-26: пропадания и просвечивание в «Угле»
- **Причины:** сортировка по центроиду одной большой грани (столешница/стена) и отсутствие culling невидимых боковин; при вращении дальняя боковина/стена перекрывала фасад.
- **Решение:** back-face culling боковин/верхов/торцов; задние панели при невидимом фасаде; тайлинг столешницы (20 см) и стен/фартука (24 см); стена, за которую ушла камера, скрывается.
- **Проверки:** скриншоты 40/120/220°, tsc/eslint/build, 149 файлов / 1576 тестов PASS.

### Корректировка 2026-11-26: тайлинг убран
- **Проблема:** дробление столешницы/стен на тайлы дало видимые швы и «квадратную» картинку — хуже исходной.
- **Решение:** тайлинг отменён (одна грань столешницы, одна плоскость стены/фартука); оставлены back-face culling, задние панели и скрытие стены за камерой — они устраняют просвечивание без швов.
- **Проверки:** CDP 40/120/220°, tsc/eslint/build, 149 файлов / 1576 тестов PASS.


### Аудит 2026-11-26: причина «пропадающих» элементов и финальное решение
- **Первопричина:** painter's algorithm сортировал целые грани по центроиду. На больших плоскостях (столешница, стены, боковины) и при взаимных перекрытиях порядок был неверным; тайлинг дал швы, culling без z-buffer — дыры. Линейная интерполяция z в экране добавляла диагональные артефакты.
- **Решение:** программный z-buffer (canvas) с обратной глубиной `1/z`, обводками и градиентами; закрытые корпуса (задняя панель/дно/низ столешницы); скрытие стены за камерой; LED-свечение. SVG сохранён для hit-областей, размеров и выделения.
- **Камера:** пользовательский store санитизируется (никаких dev-полей); dev-камера — полный облёт 0–360° и наклон −85…85°, пользовательская — 10–80°. Перемещение X/Y/Z, дистанция, FOV и крен свободны.
- **Облёт:** корпуса закрыты задними панелями и дном, поэтому сзади видны цельные задние плоскости, а не пустоты. Подсветка рисуется только при видимом фасаде и с учётом глубины — на задних панелях не появляется.
- **Проверки:** CDP-скриншоты 40°, dev 120/220/300/359°, наклоны −60/20/80°, клик по модулю и кнопки перемещения, «Отразить», dev-вход/выход, старый localStorage; tsc/eslint/build PASS, 151 файл / 1584 теста PASS.


### Аудит 2026-11-26: почему мышь перестала работать
- **Причина:** canvas z-buffer был абсолютно позиционированным элементом и по правилам отрисовки оказывался выше обычного SVG. Он получал все pointer/wheel события, а SVG-обработчики орбиты/пана/зума и hit-полигоны оставались снизу.
- **Исправление:** canvas `pointer-events-none`; SVG `relative z-10` и прозрачный `<rect>` на весь viewBox для фоновых событий. Пан теперь применяется к `viewBox` (иначе авто-фит компенсирует сдвиг); колесо меняет отдельный `zoom` кадра, не перспективную дистанцию.
- **Проверки:** реальные Input.dispatchMouseEvent: ЛКМ-орбита, Shift+ЛКМ-пан (hit-прямоугольник модуля смещается), колесо ±, клик по модулю; tsc/eslint/build PASS, 151 файл / 1584 теста PASS.


### Аудит 2026-11-26: свободная dev-камера без панели
- **Проблема:** камера была look-at-орбитой вокруг цели, а viewBox автоматически подгонял всю сцену — поэтому приблизиться к детали было нельзя, а вращение всегда шло вокруг центра.
- **Решение:** свободная камера (позиция + yaw/pitch), старт из пользовательского вида; в dev используется зафиксированный пользовательский кадр, без авто-фита. WASD/QE/мышь/колесо двигают и вращают камеру без привязки к точке; дистанция не ограничена.
- **UI:** панель dev-камеры удалена; единственная кнопка «Сброс» в шапке выходит из dev и восстанавливает пользовательский вид. Store пользователя не затрагивается.
- **Выбор:** клик по модулю выбирает; drag с модуля (порог 4 px) вращает камеру и подавляет клик; ПКМ/СКМ вращают в любом месте.
- **Проверки:** CDP-вход совпадает с пользовательским кадром; look/колесо/WASD/QE/стрелки; 8 щелчков колеса 106→193 px; клик/драг по модулю; «Сброс» возвращает 106×127; tsc/eslint/build PASS, 151 файл / 1586 тестов PASS.


### Аудит 2026-11-26: рамка, коллизии и раскладка мыши
- **Кадр:** viewBox подгоняется под aspect контейнера (ResizeObserver + useSyncExternalStore) с сохранением центра — исчезли чёрные боковые поля. В dev кадр фиксируется по пользовательскому виду, поэтому камера может подойти к детали без перецентровки.
- **Коллизии:** из модулей/столешниц строятся 3D-боксы; стены — плоскости x=0/y=0 до wallTop (с зазором 2.5 см, чтобы не проходить и сквозь фартук), пол — z=0. Движение дробится на шаги 1.5 см, при блокировке — скольжение по осям. Сквозь корпуса/стены/фартук/пол пройти нельзя; над стеной и за её торцом — можно.
- **Мышь:** ЛКМ — обзор; ПКМ/СКМ — перемещение (screen-right + мировая Z); простой клик ЛКМ по модулю — выбор; drag с модуля — обзор. Колесо — вперёд/назад.
- **Проверки:** CDP (вход/кадр, ЛКМ, ПКМ, колесо до упора, клик/драг, сброс), tsc/eslint/build PASS, 152 файла / 1591 тест PASS.

### Аудит 2026-11-26: качество изображения и границы архитектуры
- **Фактическое состояние:** в проекте нет Three.js/R3F; «3D» — собственный SVG + canvas z-buffer. Поэтому требования о PBR/HDRI/GI/SSAO/Blender в исходном виде не могут быть выполнены без отдельного рендерера и архитектурного решения.
- **Сделано внутри границ:** высокое разрешение (CSS × DPR, HD до 4 Мп), три режима качества, draft-проход, нормальное освещение/спек/environment, процедурные материалы, highlight-only ACES, контактные тени-наложения, плитка фартука из существующего tile-конфига.
- **Производительность:** HD 4 Мп (DPR2): финал 215–360 мс, draft 26–66 мс; Balanced 276 мс; Performance 65 мс. Draw calls не применимы; рендер CPU.
- **Обновление 2026-12-08:** освещение WebGL переведено на «домашнюю» схему — потолочная `rectAreaLight`-панель вместо точечного источника, симметричные fill по углам и spot только для теней; разброс яркости фасадов в дефолтной кухне 6,5 % (база под столешницей темнее верха). Истинного GI по-прежнему нет — это приближение площадным светом.
- **Остаточный разрыв:** истинные PBR/HDRI, GI/SSAO, экранные отражения, shadow maps/PCF, пол/презентационный режим, поворот diagonal-плитки, Cycles/Blender. Для фотореализма нужен отдельный Three.js/R3F или серверный Cycles-пайплайн и одобрение расширения архитектуры.
- **Проверки:** tsc/eslint/build PASS, 152 файла / 1594 теста PASS; CDP HD/Баланс/Быстро, tile/shadows, камера/выбор/сброс.

### Аудит 2026-11-26: Phase 2 WebGL
- **Архитектура:** Three.js/R3F не заменяет конфигуратор и не дублирует бизнес-логику. `threeAdapter` вызывает существующий `buildAxonometricScene` с `fullGeometry`, получает 3D-вершины/роли/ID и строит группы материалов; конфигурация остаётся единственным источником истины.
- **Геометрия:** корпуса/фасады/столешницы/цоколь/плитка/ручки/техника из существующей модели; панели/ручки/техника/мойка/варочная/плитка/цоколь экструдируются в тонкие призмы; пол/стены/фартук — окружение. Толщины корпусных деталей и внутренние полки не детализированы до 16-мм панелей; мойка/смеситель/стекло упрощены.
- **Материалы/свет:** MeshStandard/Physical, процедурные color/bump/roughness-текстуры, Environment Lightformer/PMREM, directional key/fill, ambient/hemisphere, PCF shadow 2048/1024/512, ACES/sRGB. Нет SSAO/GTAO/SSR, полноценного HDRI-ассета и contact-shadow AO.
- **Интерактивность:** raycast-hit-боксы по ID модуля, выделение тоном/Edges, selectedId синхронизирован в обе стороны; OrbitControls и «Сброс ракурса»; при config/tile изменениях камера не сбрасывается (кроме переключения движка).
- **Fallback:** WebGL-компонент динамический (`ssr:false`); при отсутствии WebGL/ошибке автоматически включается существующий Canvas; старый рендерер не удалён.
- **Производительность:** WebGL-сцена ~4.7k треугольников, ~98 draw calls в high (включая hit-боксы/тени); headless Chrome на SwiftShader даёт ~1 FPS и не показателен для реального GPU. Canvas CPU-режим имеет отдельные замеры (HD 4 Мп: 215–360 мс, draft 26–66 мс).
- **Проверки:** CDP WebGL/Canvas, выбор из 3D и списка, сброс, качество, fallback без WebGL; tsc/eslint/build PASS, 153 файла / 1599 тестов PASS.
- **Остаточный разрыв:** фотореализм не заявлен; нет SSAO/SSR/HDRI/Cycles/presentation mode/3 light scenarios; часть геометрии и материалов упрощена; tile diagonal без поворота; FPS на реальном GPU не измерен.

### Аудит 2026-11-26: Phase 2.1
- **Угловой модуль:** две L-коробки давали по две совпадающие горизонтальные грани (верх/низ) — z-fighting и «набор прямоугольников». Исправлено в `threeAdapter`: для `corner`/`wallCorner` эти грани отбрасываются, вместо них строится один L-полигон сверху и снизу; 3D-координаты — из `modelPoints`, 2D-проекция как геометрия не используется.
- **Ракурсы:** общие `viewPresets.ts` — 2D (SVG), Сверху (SVG), 3D Слева −34°/Основной −16°/Справа 0°. Фронт-левый сектор даёт угол слева, как в 2D/Сверху; сцена при входе в WebGL не зеркалится, зеркало — только по явному «Отразить». WebGL-камера адаптируется к габаритам (перенос/масштаб) без смены типа ракурса; при материалах/качестве не сбрасывается. «Сброс ракурса» возвращает Основной.
- **Материалы:** ACES заменён на AgX; добавлен clearcoat фасадам. Графит стал читаемым, белый не пересвечен; проверены white matte, walnut, PVC gloss, quartz, metal.
- **Ограничения:** правый ракурс перекрыт пеналом; stone/gloss на дистанции слабо различимы; 2D/Сверху — существующие SVG; прямая кухня — тест адаптера; нет presentation/3 light scenarios/Cycles/фотореализма; headless FPS не показателен.
- **Проверки:** CDP 5 ракурсов + corner upper/lower/counter + material matrix + reset + width adaptation + no-WebGL fallback; tsc/eslint/build PASS, 154 файла / 1602 теста PASS.

### Аудит 2026-11-27: 3D WebGL ↔ 2D/Сверху
- **Найдено:** WebGL-вид был горизонтально зеркалён относительно SVG-видов «2D» и «Сверху»: угловой модуль и ответвление на противоположной стороне. Canvas-аксонометрия была корректна, поэтому дефект проявлялся только в WebGL (он включён по умолчанию).
- **Причина:** канонический план — левая система (X вправо, Y вниз); поворот в правый мир three.js (`canonicalToWorld`) сам по себе даёт зеркальное изображение. Прежняя логика «Отразить» зеркалила только группу, не камеру.
- **Исправление:** единый слой `threeView.ts`; при `mirror=false` зеркалятся и сцена, и камера (точное отражение), при `mirror=true` — исходная ориентация. Свет key/fill синхронизирован со стороной. Бизнес-логика, геометрия адаптера, API и хранение не изменялись.
- **Проверки:** CDP-скриншоты 2D/Сверху/3D (Основной/Слева/Справа/Отразить), выбор модуля в WebGL; `npm test` 155/1605 PASS, tsc/eslint/build PASS.
- **Остаточное:** 2D/Сверху — SVG; зеркало меняет направление текстуры дерева; фотореализм/HDRI/Cycles не заявлены.

### Аудит 2026-11-27: терминология сторон A/B
- **Проблема:** в «Стороне кухни» названия «Основная/Ответвление» не совпадали с «Стеной A/B» в фасаде и читались как разные сущности; у выбранного угла переключатель стороны был no-op (геометрия угла не зависит от `row`).
- **Решение:** карточки «Сторона A/Сторона B», поля угла «Габарит вдоль стены A/B»; для угла селектор скрыт. Внутренние `main/side`, расчёт, API и хранение не изменены.
- **Проверки:** CDP (A/B, перенос модуля на B, добавление нового модуля, панель угла), tsc/eslint PASS.

### Аудит 2026-11-27: направление фасада стены B
- **Найдено:** 2D-фасад стены B строился в том же направлении, что и стена A (угол слева, модули вправо). Физически при левом угле стена B смотрит навстречу A: угол должен быть справа, модули — справа налево. Кнопка «Стена A/B» и размеры также оставались на стороне A.
- **Исправление:** правило `facadeMirrorFor(wall, mirror)` (`side → !mirror`), применено к `KitchenScene` и позиции кнопки; title/aria — A/B. Геометрия, расчёт и хранение не изменялись.
- **Проверки:** CDP A/B и «Отразить» (A: угол слева/справа; B: зеркально), размеры и кнопка на стороне угла; `wallFacade.test.ts` +2; 155/1607 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: добавление, drag и чипы сторон A/B; план; чистка ракурсов
- **Добавление:** раньше новый модуль всегда попадал на A, даже если открыта стена B. Теперь `addRowForWall` ставит `row: side` при активной B и наличии угла в зоне; иначе A. Это соответствует «добавил на стене — там и появился».
- **Чипы:** порядок теперь физический, слева направо: при левом угле B (от угла влево) → угол → A; при правом — A → угол → B. Для развёрнутой стороны before/after инвертируется, иначе drag вставал бы зеркально.
- **Drag на угол:** раньше бросок на чип угла менял только позицию в массиве, оставляя `row` прежним, поэтому модуль не появлялся на B. Теперь бросок на угол означает «вплотную к углу на выбранной стороне»; проверено CDP.
- **План:** добавлена толщина стен и подписи модулей; цвет подписей задан inline, потому что CSS перекрывал SVG `fill`. Подписи нижнего ряда уведены от стены, чтобы верхний ряд их не закрывал.
- **Чистка:** три ракурса 3D удалены как рудимент; остался один ракурс + «Сброс ракурса»; `viewPresets` заменён на `viewModes`.
- **Проверки:** CDP, tsc/eslint/build PASS, 154/1610 тестов PASS.

### Аудит 2026-11-27: подсказка над схемой
- **Найдено:** подсказка «Нажмите на модуль…» использовала `text-ink/40` поверх сцены. В светлой теме на чёрном WebGL-фоне тёмный текст был невидим; в тёмной теме 40 % opacity делали его слишком бледным.
- **Исправление:** постоянная контрастная плашка (тёмный фон, светлый текст, рамка, blur) во всех режимах; HelpHint-поповеры и размеры Canvas 3D не затронуты.
- **Проверки:** CDP 2D/Сверху/3D × тёмная/светлая тема; tsc/eslint/build PASS, 154/1610 тестов PASS. Попутно таймаут `composition-bench` 5→30 с (бенчмарк под параллельной нагрузкой; отдельно ~3 с).

### Аудит 2026-11-27: подсказки и опоры 3D
- **Подсказки:** верхняя подсказка была невидима на чёрном WebGL-фоне в светлой теме (тёмный `text-ink/40`), «?»-поповер в тёмной теме — светлый текст на светлом фоне. Верхняя стала контрастной плашкой; поповер — на токенах `bg-cream`/`text-ink`.
- **Опоры:** при `plinth=false` `plinthCm=0` использовался как низ корпуса → модули на полу, хотя `kitchenLowerTotalHeightCm` всегда включает зону опор. Добавлен `baseGapCm`; 3D-опоры строятся из `computeSupports` с теми же позициями, что 2D/спецификация (front/back пары + одиночные), в Canvas и WebGL. Количество = `legs`.
- **Проверки:** CDP WebGL/Canvas с выключенным цоколем; +3 теста `axonometric.test.ts`; 154/1613 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: ножки при включённом цоколе
- **Найдено:** 3D-опоры генерировались только при `plinth=false`, хотя цоколь — передняя планка и не отменяет ножки; сбоку их не было видно.
- **Исправление:** блок опор в `axonometric.ts` выполняется всегда; количество/позиции — из `computeSupports`; цоколь остаётся 2 передними планками. Canvas и WebGL получают ножки.
- **Проверки:** CDP WebGL/Canvas с цоколем on/off; тест «с включённым цоколем опоры рисуются»; 154/1613 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: бытовая техника в 3D
- **Сделано:** процедурные объёмные детали для мойки (борт/слив/смеситель), варочной (4 конфорки, сенсорная полоса), духовки (стекло/рамка/ручка/дисплей/вентиляция), СВЧ, холодильника (панели/шов/ручки/дисплей) и встроенной вытяжки (рамка/фильтр/LED).
- **Архитектура:** детали строятся в существующем `buildAxonometricScene` и попадают в оба рендерера (Canvas и WebGL adapter); новых бизнес-сущностей и дублирования расчёта нет. Добавлены только роли/материалы `appliance` и `hobRing`.
- **Ограничения:** без CAD/GLB; чаша мойки не прорезает столешницу (верхний вырез); мелкие детали на дистанции частично теряются.
- **Проверки:** CDP WebGL/Canvas, тесты +3 (154/1615), tsc/eslint/build PASS.

### Аудит 2026-11-27: глубина техники и отсутствие артефактов
- **Мойка:** устранена причина «плоской» чаши — верхняя и нижняя плоскости столешницы и верх корпуса перекрывали углубление. Теперь вырез сквозной (4 полосы сверху и снизу), верх корпуса под мойкой пропущен, чаша 18 см видна в глубину; отдельный тёмный материал `sinkInner`.
- **Варочная:** плоская наклейка заменена тонкой объёмной панелью; конфорки/полоса/индикаторы вынесены выше.
- **Фасады:** техника вынесена вперёд на 1,4 см (`panelBox`), ручки — на 1,55 см; дисплеи/рамки на 1,55 см. Это убирает «утопание» и coplanar z-fighting.
- **Проверки:** CDP WebGL/Canvas (мойка в разрезе, конфорки, духовка, вытяжка); 154/1615 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: встроенный холодильник
- **Проблема:** встроенный холодильник рисовался как отдельный стальной прибор с двумя ручками и дисплеем поверх фасада пенала.
- **Решение:** удалены панель/ручки/дисплей/линия в 2D и 3D; в закрытом виде — обычный фасад пенала. Разрез «Показать наполнение» сохранён.
- **Проверки:** тест на отсутствие appliance/tech/led/hob у `fridge`-модуля; tsc/eslint PASS, полный прогон.

### Аудит 2026-11-27: вытяжка в нижней части шкафа
- **Проблема:** у встроенной вытяжки был только передний 5-см фартук; снизу просматривалось дно шкафа.
- **Решение:** для `builtInHood` дно шкафа не рисуется; добавлен корпус вытяжки на всю ширину/глубину нижней части, снизу — фильтр-решётка и LED; фронт вынесен на 1,4 см.
- **Проверки:** тест нижних граней, CDP Canvas/WebGL, 154/1615 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: ящики — деление фасадов и ручки
- **Найдено:** 3D использовал `facadeField` для всех модулей, поэтому `drawers`/`hobOven` без духовки/нижние ящики пенала имели один высокий фронт вместо стопки; ручки были одна на весь модуль. Дополнительно фасад пенала дважды терял высоту цоколя.
- **Исправлено:** `facadeStack` для всех ящиковых фронтов; ручки на каждый фронт (горизонтально, сверху по центру); blank-фронты без ручек; дверные фронты — с дверной ручкой. Панели вынесены на 0,12 см, ручки на 0,3 см.
- **Проверки:** CDP 2D/3D демо с 3 ящиками, тесты (drawers/hobOven/blank/shelves/pannal/sink), 154/1621 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: ручки ящиков в пенале
- **Найдено:** 3D `addHandles` проверял `isTall` раньше `kind === "drawer"`, поэтому ящик под духовкой в пенале получал вертикальную ручку пенала (центр у столешницы) вместо ящичной. Дополнительно 3D не учитывал `profile` и push-to-open.
- **Исправлено:** порядок веток (drawer → tall); `bar`-ящик 36%, `profile`-ящик — верхняя канавка, `profile`-пенал — вертикальная канавка; `none`/push-to-open без ручки. 2D и 3D теперь совпадают.
- **Проверки:** CDP (пенал с низкой духовкой), демо 3 ящика, тесты (+2), 154/1623 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: типы ручек
- **Найдено:** 3D рисовал все ручки одинаковыми скобами; `isTall` перехватывал ящик под духовкой; push-to-open/`none` не учитывались; 2D profile у пенала был горизонтальным.
- **Исправлено:** bar/profile/knob/none; створки 10,1/4 см; ящики 36%/канавка/кнопка; пенал вертикально; бутылочница по центру; порядок drawer→tall; 2D profile tall вертикальный.
- **Проверки:** CDP + тесты (+2), 154/1623 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: hobOven без духовки
- **Найдено:** 3D вычитал зону духовки (59,5 + 3 см) даже при `hobOvenOven=false`, поэтому ящики занимали только нижнюю полосу, а полки выглядели отдельным низким фасадом. 2D уже использовал тип `hob` и полное поле.
- **Исправление:** в 3D для `hobOven` без духовки тип фасадного поля — `hob`; ящики/дверь занимают всё поле под столешницей.
- **Проверки:** CDP проекта с hobOven без духовки (ящики/полки), тесты высоты поля, 154/1623 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: соответствие 2D / «Сверху» / 3D
- **Охват:** ряды/угол/стороны/зеркало, фасады всех типов, ящики, мойка (секции/бутылочница), пенал (техника/нижние ящики/холодильник), hobOven, верхний ряд, ручки (bar/profile/knob/none/push-to-open), техника, цоколь/ножки.
- **Найдено/исправлено:** hobOven без духовки — полное поле вместо зоны духовки; 3D-стопки ящиков; панель бутылочницы без ручки; стороны/кромки ручек створок и пенала; тип ручек и push-to-open; ящик под духовкой в пенале.
- **Остаточное:** «Сверху» — схема без техники/ручек; процедурные 3D-модели; мелкие детали на дистанции.
- **Проверки:** CDP + тесты, 154/1623 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: верхний ряд и мойка-бутылочница
- **Найдено 4 ошибки:** (1) широкий верхний шкаф — обе ручки в одну сторону; (2) верхний модуль на B с разрывом 20 см от угла (использовался нижний cornerSide); (3) план рисовал верхний шкаф над пеналом, 3D — по свободному пролёту; (4) бутылочница мойки без ручки в 2D/3D.
- **Исправлено:** 2-створчатый upper — `lowerDoorAnchor`; `upperCornerSide` для верхней стороны B; план использует `upperRowLayout`; бутылочница — ручка center в 2D/3D.
- **Проверки:** тесты на 4 сценария, 154/1627 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: зазор ящик — пенал
- **Проверка:** 2D: drawer right 59,9, tall left 60,1 → 0,2 см. 3D: те же грани → 0,2 см. Расхождения в числах нет.
- **Причина визуальной разницы:** перспектива, тень/контраст в стыке и толщина линий; геометрия идентична.
- **Тест:** `tallLeft − drawerRight = 0,2`; 154/1628 PASS.

### Аудит 2026-11-27: полный цикл, сторона B
- **Охват:** 2D-фасад, «Сверху», 3D; ряды/угол/зеркало, фасады, ящики, мойка/бутылочница, пенал/техника, hobOven, верхний ряд, ручки, техника, цоколь/опоры.
- **Найдено:** при пенале на стороне B верхний шкаф в 3D/плане оказывался над/за пеналом (использовалась последовательная `kitchenSideRowLayout`). 2D уже был корректен.
- **Исправлено:** `upperSideRowLayout` со свободными пролётами B; 3D/план/подсветка/тень.
- **Зазор ящик–пенал:** 2D и 3D — 0,2 см; визуальная разница — перспектива/тень.
- **Проверки:** 154/1631 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: видимость зазоров 3D
- **Проблема:** при значениях 0,2 см шов не читался в лоб, потому что за панелями была светлая базовая плоскость того же цвета.
- **Решение:** базовая плоскость — тёмный `reveal`; фаска 0,35 см вокруг панелей. Геометрия и зазоры не изменены.
- **Проверки:** WebGL/Canvas, тест reveal-граней, 154/1631 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: материалы и пол
- **Сделано:** пол-ламинат (4 декора, 3 укладки), CC0 PBR-текстура, UI, хранение/миграция; цена не затронута.
- **Остальные материалы:** цвета sRGB + процедурные текстуры; точные фабричные текстуры требуют исходников (swatch/hex/артикул/лицензия).
- **Ограничение:** пол отображается в 3D WebGL; Canvas-фолбэк и «Сверху» остаются схематичными; в расчёт пол не входит.
- **Проверки:** CDP, 155/1636 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: материалы из открытых источников
- **Скачано:** CC0 ambientCG Wood066, Marble012/020/016, WoodFloor040; 1K PBR-наборы, лицензии.
- **Подключение:** дерево для корпуса/фасадов oak/walnut/ash; камень для столешниц по финишу; пол-ламинат; fallback — процедурные текстуры.
- **Проверки:** 155/1637 PASS, tsc/eslint/build PASS; CDP пола; карты в `public/textures/*`.

### Аудит 2026-11-27: верхняя створка пенала
- **Найдено:** в 3D отсутствовала отдельная верхняя створка над духовкой/СВЧ, поэтому не было ручки; 2D её рисовал.
- **Исправлено:** overlay-створка верхнего шкафа с ручкой у нижней кромки; сторона — `pannalHandleAlign`; базовая tall-створка тоже следует этому правилу.
- **Проверки:** тест ≥3 ручки, 155/1638 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: подсветка верхнего угла
- **Найдено:** расчёт учитывал только основную ширину угла, сторону B — нет; 3D пропускал `wallCorner` в LED.
- **Исправлено:** две видимые кромки угла в расчёте, верхний ряд B, LED-грани в 3D; 2D уже был корректен.
- **Проверки:** тест длины, LED-грани, CDP, 155/1640 PASS, tsc/eslint/build PASS.

### Аудит 2026-11-27: подсветка — реалистичность и варианты
- **Найдено:** подсветка отображалась только тонкой полосой; не было светового пятна на фартуке, изменения температуры/мощности/рассеивателя почти не читались.
- **Исправлено:** пятно на фартуке (WebGL — аддитивная геометрия с градиентом, Canvas 3D — overlay, 2D — градиент), яркость/цвет/мягкость из `ledVisual`, усиленные point-light; хотспоты для прозрачного рассеивателя.
- **Проверки:** CDP-сравнение вариантов (цвет, мощность, рассеиватель), 0 ошибок консоли, 156/1648 PASS, tsc/eslint/build PASS.
- **Попутно:** валидный SVG-path в `SelectionOutline`.

### Аудит 2026-11-27: 2D-ряды и цоколь
- **Найдено:** разные видимые ширины угла у нижнего и верхнего рядов сдвигали верхний ряд относительно пенала; цоколь стоял заподлицо с фронтами.
- **Исправлено:** единый видимый угол для обеих зон в фасаде; притопленный цоколь с задней плоскостью на ножках; общие константы толщины/отступа.
- **Проверки:** тесты стен A/B, геометрии цоколя, CDP 2D/WebGL, 156/1653 PASS, tsc/eslint/build PASS.

- **Попутно:** устранена гонка в QA-тестах (waitRun ждёт снятия activeRuns после терминального статуса) — полный прогон стабилен.
- **Цоколь в углу:** планки сведены до общих передних плоскостей, щель устранена; тест на стык, полный прогон 1653 PASS.

### Аудит 2026-11-27: профили подсветки
- **Найдено:** все три профиля рисовались на фронте с минимальными отличиями; рассеиватель менял визуал; мощность влияла слабо.
- **Исправлено:** профили на середине глубины/в углу стены, пятно на столешнице и разная засветка фартука, линейная интенсивность; рассеиватель оставлен только в цене.
- **Проверки:** сравнение clear/frosted (0 пикселей), low/high мощность, 2D A/B пенала, 156/1655 PASS, tsc/eslint/build, 0 ошибок консоли.

### Аудит 2026-11-28: плавность и артефакты плитки
- **Найдено:** смена цвета мгновенно заменяла материалы (визуальный «моргающий» скачок); плитка фартука экструдировалась в стену/шов и давала z-fighting при движении камеры.
- **Исправлено:** 260-мс tween цвета материалов, кэш текстур, мемоизированный Environment, стабильные настройки Canvas; плоская плитка без экструзии, анизотропия 16.
- **Проверки:** screencast (плавный переход), повороты/зум (чистая плитка), 0 ошибок консоли, 156/1656 PASS, tsc/eslint/build PASS.
- **Плитка, повторный разбор:** остаточные артефакты — shadow acne на фартуке, спекуляр от bump и наложения «завёрнутых» плиток. Тени на фартуке отключены, bump 0.04, roughness 0.45, зазоры увеличены, грани дедуплицированы. Проверено в движении/зуме — чисто.

### Аудит 2026-11-28: верхний шкаф и пенал в 2D
- **Найдено:** новый верхний модуль добавлялся шириной 60 и оставлял щель до пенала; при нехватке места мог перескочить за пенал.
- **Исправлено:** `upperRoomCm` + заполнение ширины до пенала при добавлении; блокировка добавления при остатке меньше минимальной ширины; единый расчёт для A/B.
- **Проверки:** CDP (80 см вплотную; disabled при 20 см), 156/1662 PASS, tsc/eslint/build, 0 ошибок консоли.
- **Верхний шкаф у пенала, добивка:** нормализация при загрузке/изменении — подрезка вплотную и растяжение маленького остатка; добавление заполняет пролёт, при нехватке места блокируется. qggadez4: 60→80, вплотную.
- **Переполнение верхнего ряда:** причина чёрного разрыва — модуль не влезал и уходил за пенал. Теперь при влезании на минимальных ширинах предыдущие поджимаются, последний остаётся у пенала; 2D клампит фасад. 5 модулей — без разрыва.

### Аудит 2026-11-28: текстуры ЛамПлит
- **Сделано:** 10 декоров ЛДСП из каталога ЛамПлит; 6 фото-текстур (1024², кроп), 4 sRGB; интеграция в корпус/фасад, swatch-превью, PBR в 3D.
- **Права:** фото принадлежат поставщику; использование в рамках работы, публикация после подтверждения. Цены не переносились.
- **Проверки:** WebGL 3025PR/3354PR, панель, 156/1666 PASS, tsc/eslint/build, 0 ошибок консоли.

### Аудит 2026-11-28: цвета и новые материалы
- **Сняты:** LDSP milk/sand/walnut/graphite, Венге Цаво, Орех Экко, старые light/dark столешниц и орех/графит пола — через `hidden` + нормализацию. В МДФ сохранены «Тёплый белый/Песок», скрыт «Графит».
- **Текстуры:** flat-field + отказ от чужих normal/roughness + repeat 200/400 см; пол — WoodFloor040 repeat 6 + микрофаска — равномернее и без двойного зерна/швов.
- **Добавлены:** 4 декора столешниц Ультрадекор и 6 декоров ламината Eurohome; выбор в панели, PBR в 3D.
- **Проверки:** WebGL/панели, 157/1670 PASS, tsc/eslint/build, 0 ошибок консоли.
- **МДФ ЛамПлит:** палитра ЛМДФ Ultra M (13) в материале «МДФ», фототекстуры Дуб Крафт; 162PE восстановлен. 157/1670 PASS.
- **Пол:** вместо двух повторяющихся плашек собран тайл 4×6 (480×120 см, 24 плашки 120×20 см) на каждый декор; фото 2613/K051/2621 повёрнуты на 90° по волокну. Цвет и рисунок меняются вместе. Проверено WebGL (2613/2976/K051/7876).
- **Фаска пола:** смягчена до 2 px тёмного шва + 1 px светлого, `normalScale 1.5`; пол выглядит естественнее. «Дуб светлый»/«Дуб натуральный» удалены с миграцией на 2613/7876. 157/1670 PASS.
- **Столешницы ЛамПлит:** 1400×1400 (`large_default`) + unsharp/контраст, repeat 0.4 (2,5 м) вместо 0.25; текстуры читаются вблизи, 4 декора проверены в WebGL. 157/1671 PASS.
- **ЛДСП/МДФ ЛамПлит:** 1024² заменены на 1400×1400 из `large_default` + контраст/unsharp; repeat 0.5 (7 px/см). Кромки/фасады читаются вблизи; 6 ЛДСП + 4 ЛМДФ, проверено WebGL. 157/1671 PASS.
- **Максимум качества ЛамПлит:** официальные UltraDecor 1893×2560 → 2048² для 3025PR/K001PW/K003PW и ЛМДФ K001–K004; столешницы 2600 (2560×1280, нейтрализован каст, repeat 0.4/0.8), C509 (2048²), 3025 (поворот 90°). 2710 — предел 1400×1400. 157/1671 PASS.
- **Фасады:** «МДФ» скрыт из выбора, но сохранён в каталоге (`hidden`) для переиспользования; действующие — ЛДСП и МДФ ПВХ. Удалены Тёплый белый/Песок/Олива/Терракота с миграцией; дефолт — МДФ ПВХ + 0101SM. 157/1672 PASS.
- **Плитка фартука:** 5 фотоколлекций dkv33.ru с проверенными размерами (25×60, 60×120, 20×60, 60×20); формат фиксируется, текстура 2×2 плитки, repeat от размера. 2D/3D проверены, дефолт — Катана 25×60. 157/1674 PASS.
- **Плитка:** только 8 фотоколлекций без «своего цвета»; укладка выбирается, формат фиксирован размером; фартук стыкуется со столешницей; микрофаска 1 мм + normal maps. 157/1674 PASS.
- **Плитка:** 12 коллекций; 3D-диагональ через повёрнутую решётку с клиппингом, ёлочка на 10×20, мозаика 30×30; «вразбежку» только при 2+ рядах. 157/1674 PASS.
- **Плитка:** 3D-атласы 4×4/6×6/3×3 с UV на плитку убрали повтор 1–2 плиток; normal-атлас; все укладки получают свой фрагмент. 157/1674 PASS.

### Аудит 2026-11-30: качество 3D-картинки (WebGL)
- **Найдено:** 3D жил на плоском окружении из трёх Lightformer'ов (металл/кварц отражали чёрный куб), жёсткие тени, не было AO/bloom/SMAA, `mapUrl`-ветка теряла clearcoat, фототекстуры тонировались hex-цветом, LED-свет был в «метровых» канделах при сантиметровом мире (пересвет), `Edges` не рисовал толщину.
- **Сделано:** HDRI Poly Haven CC0 + PMREM; баланс key/fill/rim; PCF radius 3 + ContactShadows; EffectComposer (GTAO HD + UnrealBloom + OutputPass AgX + SMAA); MeshPhysicalMaterial с clearcoat/anisotropy, корректное стекло/варочная панель; белая база фототекстур; Собель-normal 512² для ЛамПлит; нормаль плитки из каталога; 3D-стена +160 см, пол +2200 см, дизеринг фона, near/far от радиуса; `Outlines` вместо `Edges`.
- **Проверки:** CDP-скриншоты HD/Баланс/Быстро и тёмного декора; клик по 3D выбрал пенал; 0 ошибок консоли; 157 файлов / 1680 тестов PASS, tsc/eslint/build PASS; 60.1 FPS при 1440×1000 @ dpr 1.75. Честного RT в реальном времени нет — используется IBL + GTAO (screen-space трассировка AO) + мягкие тени; это осознанный выбор ради 60 FPS в WebGL.

### Аудит 2026-11-30: перегрев глянца, плитка и зазоры
- **Причина «зеркала» и тёмных прямоугольников:** roughness-map мрамора (среднее 0.048–0.114) умножался на базовую 0.18 → эффективная roughness 0.01–0.02; столешница отражала тёмные зоны HDRI. Убраны roughness-map мрамора, для остальных карт roughness=1 (абсолютная). Вторая причина ореолов — GTAO radius 9/thickness 2.5 и counter castShadow; уменьшено/отключено.
- **Причина «тёмной/светлой плитки»:** моя регрессия — включил tile `receiveShadow`; плюс clearcoat 0.32 при roughness 0.22. Возвращён `receiveShadow=false`, clearcoat 0.06, roughness ≥0.34.
- **Глянец панелей:** МДФ ПВХ clearcoat 0.4/roughness 0.28 заменены на 0.14/0.42, specular 0.6; env 0.78→0.45; bloom 0.16→0.07/threshold 2.6. Белые панели больше не «слепят».
- **Зазоры:** reveal 0.35→0.6 см, offset 0.18/0.24; на dpr 1.75+ видны сплошными линиями.
- **Сочность:** мягкий grade saturation 1.06/contrast 1.04/vignette 0.12 после OutputPass; стена темнее фасадов.
- **Проверки:** CDP белый + wood, dpr 2 close-up, 0 ошибок консоли; 157/1681 PASS, tsc/eslint/build PASS; 60 FPS. Прод-сервер на :3000 перезапущен на новой сборке.

### Аудит 2026-11-30: зазоры фасадов
- **Причина:** reveal-полосы находились за передней плоскостью двери (front двери +0.24, полосы +0.18), поэтому были видны только 1 px кромки — отсюда пунктир и «исчезновение».
- **Решение:** тёмная backing-плоскость за фасадами (+0.04); полосы шва вынесены вперёд (+0.30/+0.32), ширина 0.35 см; `MeshBasicMaterial`, без cast/receive shadow; high dpr min 1.25.
- **Проверки:** dpr 1.25 и dpr 2 — двери/ящики/пенал сплошные, backing только в щелях; 2D не сломан; 157/1681 PASS, tsc/eslint/build PASS, 60 FPS; прод на :3000 перезапущен.

### Аудит 2026-11-30: угол и мягкие зазоры
- **Причина:** угловой модуль — отдельная ветка, без общего reveal; полные facade-квады светлые, панели без шва. Угол оставался белым.
- **Решение:** тёмная подложка угла +0.04, панели +0.06, reveal-полосы 0.3 см на обе панели; цвет шва #4a443d, ширина 0.3 см (мягче).
- **Проверки:** угловая кухня обе ноги, dpr 1.25/2, 2D; 157/1681 PASS, tsc/eslint/build PASS, 60 FPS; прод :3000 перезапущен.

### Аудит 2026-11-30: толщина фасадов и кромка
- **Найдено:** двери/ящики в 3D — плоские `panelQuad`; толщина 1.9 см была только в `extrusionFor` (hardcode), кромка/боковины не имели своего материала; столешница считалась как корпус + 2 см, а не полная глубина 58 + 20 мм.
- **Сделано:** `extrusionFor` берёт `facadeThickness` (стекло 6 мм); боковины — `edge`-материал, 1 мм кромка по периметру; столешница = корпус + фасад + ХДФ + 20 мм; пенал/духовка — полная глубина; selection-боксы удлинены.
- **Проверки:** белый/wood, база/верх/пенал/угол, dpr 1.25/2; 157/1683 PASS, tsc/eslint/build PASS, 60.2 FPS; прод :3000 перезапущен.

### Аудит 2026-11-30: палитры ЛДСП и МДФ
- **Найдено:** у фасадов ЛДСП не было «Светлого дуба» (только у корпуса); в МДФ не было 162PE/3025PR/3356PR; K001/K003 использовали фото ЛМДФ, а не ЛДСП.
- **Сделано:** oak добавлен в фасады ЛДСП; в МДФ/МДФ ПВХ — 162PE, 112PE, 3025PR (фото ЛДСП), 3356PR (фото ЛДСП), oak (Wood066); K001/K003 переведены на фото ЛДСП; добавлены Favorit 2.0 096/514/7045/7166/Макиато/Дымчатый Зелёный/Сумеречный Голубой. Всего 25 позиций.
- **Проверки:** CDP body 3025PR + facade MDF 3025PR — одинаковая текстура; 157/1686 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.
- **Ограничение:** LMDF Ultra M не содержит 3025PR/3356PR/162PE как готовые плиты; для МДФ ПВХ это плёнка/фотокарта ЛДСП — подтвердить у поставщика.

### Аудит 2026-11-30: техника в пенале
- **Причина:** после реальной толщины фасада `boxFrame +1.4` оказался за дверью (1.9 см), поэтому духовка/СВЧ/слоты исчезли.
- **Решение:** `boxFrame = panelThickness + 0.2`, `detailFrame = panelThickness + 0.35`; приборы на 2 мм перед фасадом, ручки на +3.1.
- **Проверки:** CDP пенал с духовкой/СВЧ — фронты видны; 157/1687 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Аудит 2026-11-30: фасады, зазоры, цоколь, ручки, свет, крышки
- **Пенал:** убрано укорочение корпуса на толщину фасада; фронт = корпус + t, как у базы — фасад вровень.
- **Зазоры:** убраны накладная 1-мм кромка, передние reveal-полосы и Outlines; остаётся реальная щель 19-мм боковин и backing.
- **Цоколь/ручки:** цоколь `bodyColorBase`; ручки отдельный чёрный материал #1c1b19 (2D тоже), опоры металл.
- **Свет:** counter/wall без receiveShadow; боковой fill + ambient/hemi; стены и плитка светлее.
- **Техника:** t+0.2/t+0.35 для pannal и hobOven; тесты.
- **Крышки/дно:** шов 0.25 см на границе верхних модулей.
- **Проверки:** 157/1689 PASS, tsc/eslint/build PASS, CDP wood; прод :3000 перезапущен.

### Аудит 2026-11-30: кромка, зазоры, LED-профиль, угол, столешница
- **Кромка:** 1-мм `edgeBand` на 19-мм торце у фронта + остальной `edge`; без передней накладной обводки.
- **Зазоры:** тёмный reveal 0.3 см — щель видна, но не рамка.
- **Цоколь:** bodyTextureSet; дерево на цоколе.
- **LED:** профиль-рамка 1.2 мм + плафон; cast/receive отключены; тени на столешнице/плитке убраны.
- **Угол:** 19-мм возврат боковины с 1-мм кромкой; гейбл flush.
- **Столешница:** конец на краю модуля, без бокового свеса.
- **Дно/крышка:** шов 0.4 см у верхних модулей.
- **Проверки:** 157/1689 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Аудит 2026-12-01: верхний угловой модуль
- **Крышка/дно:** светло-серые швы 0.4 см по верху/низу на x=A и y=B к соседям.
- **Угол фасада:** diagonal-reveal в внутреннем углу; две панели разделены.
- **Утопленность:** панели через prism, боковины с 19-мм возвратом.
- **Зазор:** передние накладные полосы убраны, 3D-панель ужата на 0.18 см на сторону — тень/глубина вместо обводки.
- **Проверки:** CDP, 157/1690 PASS, tsc/eslint/build PASS; прод :3000 перезапущен.

### Аудит 2026-12-01: кромка корпуса в цвет корпуса
- **Найдено:** 1-мм кромка на 19-мм возврате боковины угла использовала фасадный `edgeBand`, поэтому при отличающихся цветах корпуса и фасада полоса была цвета фасада.
- **Сделано:** отдельный `bodyEdgeBand` с `bodyColorBase`; заменены кромки нижнего и верхнего углового корпуса (обе ноги L); 2D-палитра и материал в `threeAdapter`; фасадная кромка не изменена.
- **Проверки:** `threeAdapter.test.ts` 28 PASS, `axonometric.test.ts` 58 PASS, `tsc --noEmit` PASS, `eslint` PASS.

### Аудит 2026-12-01: кромка передних граней корпуса
- **Причина:** после первой правки в цвет корпуса попала только 1-мм полоса углового возврата. У обычных модулей в 0.3–0.4-см зазорах между фасадами просвечивала тёмная `reveal`-подложка, поэтому кромка выглядела коричневой.
- **Решение:** 19-мм полоса `bodyEdgeBand` по периметру фасадного проёма каждого не-углового модуля на +0.07 см перед подложкой (за передней плоскостью фасада). Угловой возврат остаётся `bodyEdgeBand`; фасадные кромки не изменены.
- **Проверки:** полный `vitest` 157/1691 PASS, tsc/eslint/build PASS; CDP :3000 body 101SM + facade 3025PR — белые кромки корпуса в 2D/3D; сервер перезапущен.

### Аудит 2026-12-01: верхний угол — два корпуса, дно, крышка, кромки
- **Причина:** угловой модуль рисовался одним L-корпусом. `boxSide` начинался с `y=0` и перекрывал длинный main в угловом квадрате; дно/крышка/текстура side ложились поверх main и фасада, на стыке с соседом был визуальный наезд.
- **Решение:** `corner`/`wallCorner` разложены на два отдельных корпуса: main x=0..A, y=0..tm и side x=0..ts, y=tm..B. У каждого свои дно/крышка (main A×tm, side ts×(B−tm)); на стыке y=tm — шов 0.4 см. `bodyEdgeFrame` (19-мм `bodyEdgeBand` на +0.07) закрывает торцы; фасадные кромки не изменены.
- **Проверки:** `axonometric.test.ts` 61 PASS, полный `vitest` 157/1694 PASS, tsc/eslint/build PASS; CDP :3000 high angle white/wood и wood/white — отдельные топы/дна, без наложений; 2D/3D; сервер перезапущен.

### Аудит 2026-12-01: полная перезагрузка сборки
- `.next` очищен (перемещён в резерв), выполнен чистый `next build`, `next start :3000` перезапущен; HTTP 200, CDP `ignoreCache` — новая сборка.
- Данные (`data/projects.json`, localStorage-черновики) не затронуты.

### Аудит 2026-12-01: кромка корпуса не поверх фасада, фасады вровень
- **Причина:** верхние/нижние полосы `bodyEdgeFrame` (19 мм) попадали в зазор и читались как кромка корпуса поверх фасада; зазор угла 0.4 см + 3D-inset 0.18 см усиливал эффект «утопленной» двери. В Canvas-бэкенде плоский фасад не имеет толщины, поэтому полоса на +0.07 см рисовалась перед ним.
- **Решение:** верх/низ `bodyEdgeFrame` убраны (боковые оставлены); зазор угла 0.4→0.2 см; 3D-inset 0.18→0.05 см; `bodyEdgeBand` исключён из Canvas-растра.
- **Проверки:** полный vitest 157/1694 PASS, tsc/eslint/build PASS; CDP high-angle WebGL/Canvas — кромка не поверх, двери вровень; сервер перезапущен.

### Аудит 2026-12-01: фасады угла на всю высоту
- **Проверка нормалей:** side-фасад при `cornerSide=20…90` стоит на `ts+t` (x=36.9), наружу; версия «нормаль уходит внутрь» для типовых размеров не подтвердилась.
- **Причина полосы:** фасад угла имел `y=0.2`, `height-0.4`; сверху/снизу оставался зазор, через который был виден торец корпуса. Дверь казалась утопленной.
- **Решение:** `corner`/`wallCorner` — панель `y=0`, `height=frame.height`; верх/низ `bodyEdgeFrame` убраны, Canvas не рисует `bodyEdgeBand`.
- **Проверки:** 157/1695 PASS, tsc/eslint/build PASS; CDP high-angle WebGL/Canvas; сервер перезапущен.

### Аудит 2026-12-01: рамка выделения угла
- **Замер:** для `wallCorner` (A=90, B=40, t=1.9) старый selection-бокс: main `x1=91.9` при корпусе 90, side `y1=41.9` при корпусе 40 — наезд 1.9 см; рамка не равна корпусу.
- **Причина:** в `ThreeModule.boxes` для `corner` удлинялись **обе** оси (`x1+t` и `y1+t`) у обоих боксов.
- **Решение:** main — только `y1+t`; side — только `x1+t`; selection `scale` 1.012→1.
- **Нормали:** side-фасад на `ts+t` (x=36.9), наружу; версия «уходит внутрь» не подтвердилась.
- **Проверки:** 157/1696 PASS, tsc/eslint/build PASS; CDP selected corner; сервер перезапущен.

### Аудит 2026-12-01: мерцание выделения и текстура сверху
- **Мерцание:** selection-меш совпадал по глубине с гранью корпуса/фасада. Решение: для выделенного модуля бокс +0.04 см наружу; рамка/хит остались по корпусу.
- **Текстура сверху:** на снапшоте wood-facade деревянная текстура фасада видна на дверях до верха; светлая полоса над дверью — фон/стена, а не торец корпуса.
- **Проверки:** 157/1696 PASS, tsc/eslint/build PASS; CDP selected corner; сервер перезапущен.

### Аудит 2026-12-01: торец фасада сверху
- **Причина:** панель фасада уменьшалась на 0.05 см (3D-inset), поэтому её верхний торец оказывался ниже крышки корпуса и сверху перекрывался ею; плюс `edge` был затемнён на 8%.
- **Решение:** inset 0 (фасад вровень), `edge` = `facadeColorBase` (точный цвет фасада), удалён неиспользуемый `darkenHex`.
- **Проверки:** 157/1696 PASS, tsc/eslint/build PASS; снапшот blue corner top — синий торец виден; сервер перезапущен.

### Аудит 2026-12-01: z-fighting крышки угла с торцом фасада
- **Причина:** L-полигон дна/ крышки `wallCorner` строился из selection-боксов (`main.y1 = tm+t`, `side.x1 = ts+t`) и перекрывал верхнюю/нижнюю грань двери в полосе 1.9 см → z-fighting (древесина поверх синего).
- **Решение:** L по реальным торцам корпуса (`−panelThicknessCm`) + отступ 0.01 см от плоскостей фасада; регрессионный тест на отсутствие попадания L в зону фасада.
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; снапшот blue+wood body — стабильный синий торец; сервер перезапущен.

### Аудит 2026-12-01: z-fighting боковин/крышки/дна с рёбрами фасада
- **Причина:** `bodySide`/`bodyTop`/`bodyBottom` лежали в одной плоскости с рёбрами двери → z-fighting (мерцание на стене B) и перекрытие синего торца деревянной панелью.
- **Решение:** `insetBodyFace` 0.05 см внутрь (крышка −Z, дно +Z, боковины к центру бокса); L-отступ 0.05.
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; CDP wall B — торец двери впереди; сервер перезапущен.

### Аудит 2026-12-01: корпус угла по периметру меньше фасада
- **Запрос:** уменьшить корпус углового модуля на толщину фасадов по периметру, чтобы фасад формировал кант.
- **Решение:** для corner/wallCorner `insetBodyFace` = `panelThicknessCm` (крышка −Z, дно +Z, боковины внутрь); L-полигон крышки/дна утоплен на t по Z и по внешнему X/Y; швы угла сдвинуты на утопленные кромки.
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; CDP top/front — фасад перекрывает корпус; сервер перезапущен.

### Аудит 2026-12-01: верхний угол по образцу обычного модуля
- **Причина расхождений:** у `wallCorner` была отдельная ветка построения (свои панели x=0.2/full-height, ручки, швы, возвраты), а обычный «Верх» шёл через `addModuleFaces`/`kitchenFacadeField`.
- **Решение:** обе ноги угла → `addModuleFaces` c полем `type: "wall"`; bespoke-тело удалено; `pushModule=false` сохраняет один selection-запись; в `threeAdapter` убраны corner-skip и L-полигон, грани инсетятся на толщину фасада.
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; CDP — угол как обычный «Верх»; сервер перезапущен.

### Аудит 2026-12-01: откат утопления углового корпуса
- **Симптом:** «корпус дно/боковины/крышка утоплено, странная фигура» — следствие утопления корпуса угла на `panelThicknessCm` (1.9 см) по периметру.
- **Решение:** `insetBodyFace` для corner → `BODY_INSET` (0.05), как у обычного модуля; восстановлен внутренний шов main/side (`y=tm`).
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; CDP — корпус полноразмерный; сервер перезапущен.

### Аудит 2026-12-01: лед-лента
- **Причина:** профиль `ledProfile` был в группе `metal` (castShadow) → прямоугольные тени на столешнице; свет — `pointLight` во все стороны; плафон тонкий/скрыт.
- **Решение:** отдельный материал/группа `ledProfile` (алюминий, без теней); `spotLight` вниз (цель −45 см); `protrudeCm` 1.1 — видимая светящаяся полоса.
- **Проверки:** 157/1697 PASS, tsc/eslint/build PASS; CDP — полоса светится, столешница без теней профиля; сервер перезапущен.

## Pricing v2 — аудит этапа 1 (2026-12-03)

- Движок v1 не тронут: все существующие версии цен продолжают считаться по старым формулам, старые проекты не меняются.
- v2 активируется только при `priceSnapshot.rules.engineVersion === 2`, поэтому публикация v2 — отдельный шаг.
- Найдено и исправлено при проверке: кромка считалась в сантиметрах как метры (завышение ×100) и боковина получала переднюю кромку по глубине вместо высоты; оба дефекта закрыты, тест base подтверждает 104 ₽ кромки.
- Риск: `kitchen.supports`/`kitchen.lighting` в v2 переиспользуют v1-ставки, поэтому версия v2 обязана включать их ключи.
- Риск: `PRODUCTION_ALL` ещё не входит в импорт — до P-V2-SEED админка не увидит новые ставки, публиковать v2 нельзя.
- Следующий шаг: включить `PRODUCTION_ALL` в `buildImportSpec`, собрать draft с `engineVersion: 2`, прогнать приёмку по 9 модулям и только потом публиковать.

## Pricing v2 — аудит этапа 2 (2026-12-03)

- Админка: ставки v2 видны в `/admin/production`, но редактируются только через `/admin/prices` (draft → publish). Отдельного inline-редактора на странице производства нет — это осознанно, чтобы не появился второй путь записи.
- Динамические названия вынесены в один хелпер и используются в чипах, заголовке и плане; на расчёт не влияют.
- Golden-тест фиксирует строки корпуса; при изменении формул тест нужно обновлять осознанно.
- Осталось: живая публикация версии v2, удаление `hob`, чистка legacy-материалов и связанных проектов, браузерный smoke админки.

## Pricing v2 — живая публикация (2026-12-03)

- Опубликована `price-demo-2026-04`; старые версии остались в истории, старые проекты читаются.
- Обнаружены и устранены блокеры live-пути: конфликт label/unit у 3 ставок, отсутствие пресетов углов, старый снимок display-metadata (33 строки), строгая схема `PriceBreakdown` без v2-агрегатов (проект попадал в quarantine → лид 422).
- Проверено вживую: расчёт, сохранение проекта, создание лида, угловая конфигурация.
- В БД остались тестовые артефакты: проект `tdm8hyvf` и лид «Тест V2» (помечены как проверка v2). Удаление не выполнялось.
- Остаётся: удаление типа `hob` (сохранён ради старых проектов), чистка legacy-материалов с бэкапом, браузерный smoke админки.

## Проверки перед ручным тестом (2026-12-03)

- Локальные гейты: `npm run typecheck`, `npm run lint`, `npm run test` — PASS (162 файла / 1730 тестов, 4 live-скрипта skipped по env).
- Live-гейт: `npm run audit:live` — PASS, 9 модулей + проект + лид.
- Browser smoke: частично PASS (unauth redirect и 401), таймаут формы Keycloak — ограничение окружения; смоук использует копию `data/formakub.db`, а не живой том.
- Preflight (`npm run preflight`) требует реальные OIDC-секреты; без них запускать бессмысленно.

## Локальный запуск админки (2026-12-03)

- 404 на `/admin` при рабочем логине: `src/app/admin/layout.tsx` вызывает `notFound()`, если не включён feature gate `FORMAKUB_ADMIN_UI=1`. Без него страницы рендерятся, но HTTP-статус 404. Для локальной проверки контейнер запущен с `FORMAKUB_ADMIN_UI=1`; это не замена авторизации.
- Проверено: `/admin` и `/admin/production` с серверной сессией → 200; OIDC callback с корректным state-cookie → 303 и установка `formakub_admin_session`.

## QA-менеджер: OOM и защита (2026-12-03)

- Симптом: после запуска QA-проверок контейнер приложения упал (`Exited 139`, `JavaScript heap out of memory` ~1.45 ГБ heap).
- Причина: API `/api/admin/qa` принимал `randomConfigs` и `maxTestsPerGroup` без верхней границы; стресс-генерация могла занять весь heap.
- Исправление: верхние границы `randomConfigs ≤ 1000`, `maxTestsPerGroup ≤ 2000` в схеме запроса и в UI; контейнер запущен с `--memory=2400m` и `NODE_OPTIONS=--max-old-space-size=2048`.
- Проверки: `/admin` и `/admin/qa` с сессией → 200; `typecheck`, `eslint`, тесты QA (11) PASS.

## Admin IA / CRM — аудит (2026-12-03)

- Меню сокращено до 7 пунктов; старые URL не сломаны. Инженерные страницы доступны из «Системы».
- Найден и исправлен дефект: заголовки страниц использовали `ADMIN_SECTIONS[n]` и после добавления `production` показывали чужие названия.
- CRM: статусы и заметки хранятся в заявке; причина обязательна для «проиграна». Клиент-safe константы вынесены в `lead-status.ts`, иначе Turbopack тянул `node:fs` в клиентский бандл (сборка падала).
- Обзор пока сохраняет старые технические блоки (прайс, пересчёт, каталоги) — следующий шаг P-0103: убрать их с первого экрана, оставить KPI/тревоги/последние заявки и проекты.

## Обзор — аудит (2026-12-03)

- Старые технические карточки убраны; обзор теперь отвечает на вопросы «сколько заявок/проектов/денег/маржи» и «что требует внимания».
- KPI считаются по живым данным; конверсия — «выиграно / заявки за 30 дней», пока без статусов оплаты.
- Следующие шаги: P-0104 (проекты: статусы, документы, фактическая экономика), P-0105 (цены), P-0106 (модули/правила), P-0107 (публикации), P-0108 (система/health).

## Проекты: аудит P-0104 (2026-12-03)

- Автоматическая экономика не навязывается: предварительный расчёт остаётся, фактические себестоимость/продажа вводятся вручную, маржа считается на экране.
- Документы хранятся в томе данных; важно, чтобы бэкап включал `/app/data/uploads` — проверить в P-0108.
- Список проектов пока не показывает статус/клиента/фактическую маржу — источник списка не расширялся; следующий шаг.
- Осталось: P-0105 (цены), P-0106 (модули/правила), P-0107 (публикации), P-0108 (система/health).

## Модули/Система: аудит (2026-12-03)

- Состав модулей продублирован в админке в человекочитаемом виде; технический редактор состава пока остаётся ниже.
- Числовые нормы (4 держателя, 8+20, пороги петель, 3 уголка) пока не редактируются — нужна привязка к движку v2, иначе UI будет врать.
- Health показывает версию цен, черновик, историю и бэкап. QA/диагностика доступны ссылками, но ещё не собраны во вкладки.
- Осталось: P-0105 bulk/preview/promo, P-0106 редактируемые нормы, P-0107 diff/rollback, P-0108 вкладки QA и проверка uploads в бэкапе.

## Публикации: аудит P-0107 (2026-12-03)

- Diff показывает только изменения сумм между опубликованной версией и черновиком; правила и промокоды в diff не включены.
- Влияние на типовую кухню и обязательный комментарий к версии пока не реализованы.
- Откат создаёт новую публикацию; старые проекты остаются на закреплённых версиях.
- Осталось: P-0105 bulk/preview/promo, P-0106 редактируемые нормы, P-0108 QA-вкладки и проверка uploads в бэкапе.

## Бэкап uploads: аудит (2026-12-03)

- Ранее бэкапилась только SQLite-база; документы проектов могли быть потеряны при восстановлении. Теперь uploads копируются рядом с БД (последние 7 снимков).
- В S3 выгружается только файл БД; архив uploads в S3 пока не выгружается — ограничение зафиксировано.
- Восстановление uploads автоматическое не делалось: при restore нужно вручную вернуть каталог `uploads-<timestamp>`.
- Осталось: P-0105 bulk/preview/promo, P-0106 редактируемые нормы, P-0108 вкладки QA/диагностики.

## Цены — массовое изменение (2026-12-03)

- Массовое изменение работает только по черновику и только по видимым (отфильтрованным) ставкам; published/superseded не трогаются.
- Каждая ставка пишется отдельным CAS-апдейтом с аудитом — при 500 ставках это последовательные записи, не одна транзакция. Для больших объёмов может быть медленно.
- Предпросмотр влияния на типовую кухню, комментарий к версии и промокоды ещё не сделаны.

## Цены: предпросмотр влияния (2026-12-03)

- Предпросмотр использует реальный движок и реальные снимки, а не приблизительную сумму; ошибки резолва/расчёта скрывают блок, а не ломают страницу.
- Влияние показывается только для типовой кухни из трёх модулей; другие конфигурации не симулируются.
- Остаток: комментарий к версии, промокоды, редактируемые нормы, QA-вкладки, выгрузка uploads в S3.

## Цены: комментарий (2026-12-03)

- Комментарий хранится в версии, а не в отдельной сущности; старые версии без поля валидны.
- Публикация переносит комментарий из draft.
- Остаток: редактирование промокодов, предпросмотр влияния уже есть, нормы и QA-вкладки.

## Промокоды: аудит (2026-12-03)

- Промокоды редактируются только в черновике; при публикации переходят в версию.
- Поля `appliesTo` и `demo` в UI не редактируются: сохраняется текущая семантика.
- Остаток: редактируемые нормы (P-0106), QA-вкладки и S3-выгрузка uploads (P-0108).

## Система: QA-карточка (2026-12-03)

- Последний QA берётся из существующего хранилища прогонов; страница не запускает QA автоматически.
- Тревога появляется при статусе failed или counts.error > 0.
- Остаток: редактируемые нормы (P-0106) и S3-выгрузка uploads (P-0108).

## Нормы v2: аудит (2026-12-03)

- Нормы живут в `PricingVersion.rules.norms`, а не в отдельной коллекции: старые версии без поля работают на дефолтах.
- Редактируются только в черновике; новые расчёты получат значения после публикации, старые проекты остаются на своих версиях.
- Пороги петель по высоте пока не редактируются (фиксированные 2/3/4/5).
- Остаток: S3-выгрузка uploads, пороги петель, QA-вкладки при необходимости.

## Нормы петель (2026-12-03)

- Все числовые нормы, влияющие на количество фурнитуры, теперь в версии цен и редактируются в черновике.
- Остаток: S3-выгрузка архива uploads (локальные снимки уже есть).

## S3 uploads: аудит (2026-12-03)

- Выгрузка документов в S3 реализована поштучно (без zip), путь `${prefix}/uploads/<project>/<file>`.
- В текущем окружении S3 не настроен, поэтому реальная выгрузка не проверялась; проверен только путь «конфиг отсутствует → пропуск».
- Ошибки по отдельным файлам не валят весь бэкап БД.
- План админки закрыт: обзор, заявки, проекты, цены, модули/правила, публикации, система.

## Админка без sidebar (2026-12-04)

- Боковая панель удалена полностью; навигация перенесена в верхнюю шапку. На узких экранах — кнопка меню и верхняя панель.
- Поиск разделов и блок «Реальные данные» удалены вместе с sidebar.
- Контент получил всю ширину; проверено live-сессией.

## Тёмная админка (2026-12-04)

- Тема включается классом `dark` на `<html>` только в админке; при переходе на сайт класс снимается.
- Карточки и поля получили отдельные тёмные стили, иначе белые полупрозрачные поверхности конфликтовали со светлым текстом.
- Осталось проверить визуально все разделы (автоматического контраст-теста нет).

## Верхняя панель (2026-12-04)

- Из шапки удалены все ссылки разделов и мобильное меню; осталась ссылка «Все разделы» на обзор.
- На внутренних страницах вернуться к обзору можно через «Все разделы»; на обзоре — большие карточки разделов.

## Заявки: статус не менялся (2026-12-04)

- Корень: `adminMutationRateLimit` использовал антиспам-лимит 6/10 мин на IP для всех admin-мутаций.
- Исправление: `checkRateLimit` принимает лимит; admin — 60, публичные формы — прежние 6.
- Тест rules API обновлён на 61-ю мутацию.

## Заявки: статус (2026-12-04)

- Первичный фикс rate-limit был верным, но не главной причиной: статус в БД менялся, а UI всегда рисовал «Новая» из-за неверного аргумента `statusOf`.
- Проверено сквозным сценарием: смена статуса через API и отображение в списке/карточке.
- `GET /api/admin/leads` оставлен как диагностический/CRM-эндпоинт.

## Заявки: время следующего действия (2026-12-04)

- `nextActionAt` хранит ISO-подобную строку с временем; старые записи только с датой продолжают работать.
- Просрочка теперь учитывает время, а не только календарный день.

## Заявки: клиент (2026-12-04)

- `name` остаётся отображаемым ФИО; поля фамилия/имя/отчество опциональны, старые заявки читаются.
- `phone` отделён от `contact` (мессенджер); валидация телефона мягкая, email проверяется только на наличие для способа «Эл. почта».
- Источник (`configurator-kitchen`, `home-final` и т.п.) не редактируется — иначе ломается аналитика.

## Источники заявок (2026-12-04)

- Автоматические теги сайта и ручные каналы теперь имеют русские подписи; неизвестные не теряются, показываются как «Другое (тег)».
- Ручной ввод помечается `sourceManual`, чтобы аналитика отделяла自动-источники от ручных.
- Тестовые заявки (`live-v2-check` и т.п.) не удалялись: это отдельная необратимая операция.

## Даты в админке (2026-12-04)

- Единый формат и часовой пояс: Europe/Moscow, без UTC/T.
- Сортировки и просрочка по-прежнему используют исходные ISO-строки; форматирование только на выводе.
- Технические поля (`expectedVersion`, `expectedUpdatedAt`) остаются ISO, это значения для API.

## Визуальный просмотр проекта (2026-12-04)

- Визуальный просмотр использует существующий публичный маршрут конфигуратора с `?project=id`; отдельного админ-просмотра с проверкой сессии нет.
- Это ограничение приватности: кто знает id, может открыть конфигурацию. Для локальной работы допустимо.

## Состав проекта (2026-12-04)

- Страницы состава используют сохранённый PriceBreakdown: детализация агрегирована по блокам, полного подетального BOM в сохранённом проекте нет.
- «Работы» показывают каталог ставок и итог блока; какие именно операции вошли в проект, из сохранённого расчёта не восстановить без BOM.
- Следующий шаг при необходимости: сохранять BOM/trace в проекте или считать его из конфигурации и закреплённой версии цен.

## Детализация проекта (2026-12-04)

- Названия берутся из content-справочников: FACADE_MATERIALS, BODY_MATERIALS, COUNTERTOPS, PLINTH_MATERIALS; технические id больше не показываются.
- Детализация агрегирована по блокам сохранённого расчёта; полного подетального BOM по-прежнему нет.
- Единицы работ: м, м², шт, комплект, проект; технические RUB_* скрыты.

## Работы: количества (2026-12-04)

- `workLines` добавлены в breakdown и сохраняются в PriceBreakdown; новые расчёты несут детализацию.
- Старые проекты: детализация считается на месте по текущим ценам, возможны расхождения с сохранённым итогом — это подписано на странице.
- Суммы строк округляются по каждой операции, поэтому сумма строк может отличаться от агрегата на несколько рублей; тест допускает ≤50 ₽.

## Вырез vs установка (2026-12-04)

- Рез/вырез — операция столешницы; установка мойки/варочной — операция техники.
- Ранее все вырезы считались по ставке мойки; теперь варочная — по своей 2 800 ₽.
- Изменение затрагивает проекты с варочной: сумма столешницы уменьшается на 1 000 ₽ за вырез.

## Установка уголков (2026-12-04)

- Работа по установке уголков больше не тарифицируется отдельно; материал крепежа остаётся.
- Старые версии цен могут содержать ключ — он просто не читается движком.

## Герметизация (2026-12-04)

- Считается по фактическим размерам вырезов из конфигурации, а не константой 2,3 м.
- Размер варочной пока фиксирован 600×510 (каталог есть, поля выбора в модуле нет).
- Работа только для Ультрадекора; для остальных материалов не начисляется.

## Повторное падение Keycloak (2026-12-04)

- Docker Desktop ограничен ~3 ГБ. App с лимитом 2 ГБ + Keycloak 768 МБ + система → Keycloak убит (137).
- Временно: app 1600 МБ / heap 1200, Keycloak 768. Логин проверен (callback 303).
- Устойчивое решение: увеличить память Docker Desktop до 6–8 ГБ; иначе QA-стресс снова может уронить приложение.

## Инварианты расчёта (2026-12-04)

- Добавлена проверка соответствия строк расчёта и детализации работ; при расхождении движок падает с явной ошибкой.
- Найдена и исправлена потеря операции для отдельного модуля `hob`: вырез 2 800 ₽ и установка 500 ₽ не попадали в работы.
- Старые проекты показывают корректные резы/вырезы в карточке столешницы, даже если сохранённый detail был старым.

## Уведомления: TZ и просрочки (2026-12-07)

- До NOTIFY-1 модуля уведомлений не было: просрочка только подсвечивалась в списке заявок, без фильтра, счётчика и напоминаний.
- Причина неверной просрочки: в контейнере не было `TZ`, `nextActionAt` — «наивное» локальное время; сравнение с `toISOString()` (UTC) сдвигало момент на +3 ч, а `formatDateTime` показывал +3 ч.
- Исправление: `TZ=Europe/Moscow` в compose + `src/lib/notifications/schedule.ts` (date-only = 09:00 МСК, naive = Europe/Moscow, ISO с TZ — абсолютный). Терминальные статусы (`completed/lost/spam`) исключены из просрочек.
- Каналы по умолчанию в dry-run: без SMTP/Telegram/WhatsApp кредов ничего не отправляется, outbox пишет `simulated`; fail-closed по каждому каналу.
- WhatsApp ограничен Meta Business/opt-in/approved-шаблоном (вне 24-часового окна свободный текст запрещён); Twilio — альтернативный провайдер.
- Проверка: 29 новых тестов PASS; полный прогон 171 файл / 1789 PASS; live-страница и API 200, тест email — `simulated`.
- Live worker: после рестарта с `FORMAKUB_NOTIFY_WORKER=1` (dry-run) в outbox появились `overdue` и `daily_digest` (`simulated`); повторный тик через 65 с не создал дублей — дедупликация работает.

## Архив прайса и материалов (2026-12-07)

- `CA-516-02` (запрет архивирования используемых/опубликованных ставок) заменён решением владельца: архивирование разрешено, `usage` атомарно становится `unused`, ставка удаляется из текущего draft. Published-снимки неизменяемы, поэтому старые проекты и история не ломаются.
- Ссылки `ModulePreset.priceRef` и `CatalogItem.priceRefs` остаются жёстким блокером: архив сломал бы новые конфигурации. В сообщении перечислены конкретные ссылки.
- Материалы — статический контент, поэтому архив хранится отдельной persisted-коллекцией ключей `v2.material.*`, `v2.facade.*`, `v2.countertop.*`, `v2.plinth.*`, `v2.edge.*`; базовые PriceItem не трогаются.
- Архивный декор не предлагается в новых конфигурациях, но выбранный в сохранённом проекте остаётся видимым и считается по снимку проекта.
- Прайс-ставка исключается из расчётов после публикации черновика без неё; до этого клиентские расчёты используют published-снимок (история и старые проекты не переписываются).
- Ограничение: `restorePriceItem` (только статус) по-прежнему запрещён, если ставка входит в published-версию; для таких позиций используется возврат в расчёт через draft.
- Возврат в расчёт (2026-12-07): `returnPriceItemToCalculation` возвращает `archived → active+used`, пишет сумму в draft и с `{ publish: true }` сразу публикует версию (`publishPricingVersion`, пересчёт проектов). Требуется `price.publish` + `confirmed=true`. Сбой публикации не откатывает возврат — ставка остаётся в валидном draft, публикация повторяется вручную. Материалы возвращаются мгновенно без публикации.
- Проверка: `price-items` 33 PASS, `admin-api` 10 PASS, `material-archive` 5 PASS; полный прогон 172 файла / 1800 PASS, 4 skip; `tsc`, `eslint` PASS.

## Ручки на фасадах (2026-12-08)

- Найдено: 2D-квад ручки лежит на 3 мм впереди фасада (защита от z-fighting при наложении), но 3D-призма добавляла ещё 5 мм воздуха (`offset 1,0` − `thickness 0,8`), поэтому ручки визуально «леветировали».
- Решение: толщина призмы `handle` = 1,32 см, тыл на 0,2 мм внутри фасада. Лицевая плоскость и силуэт сверху не изменились; воздушного зазора нет, копланарных поверхностей нет.
- Ограничение: скоба остаётся плоской штангой-пластиной (не D-образная стойка); при необходимости объёмной скобы потребуется отдельная геометрия стоек, текущие правила линии ручек не меняются.
- Проверка: полный `vitest` 1867 PASS, `tsc`/`eslint`/`next build` PASS.

## Снятие выбора кликом по сцене (2026-12-08)

- `selectedId=null` ранее не доходил до сцен: `activeSelectedId` подменял его первым модулем. Теперь `null` — явное состояние «ничего не выбрано»; fallback остался только для id, которого больше нет в конфигурации.
- Сцены получают отдельный `onClearSelection`, чтобы не менять контракт `onSelect(id: string)`. SVG-сцены определяют фон через отсутствие `closest("[data-module-id]")`; в Plan/Wardrobe атрибут добавлен.
- WebGL: `onPointerMissed` срабатывает только без движения указателя (> 4 px считается drag камеры). В raster-аксонометрии уже существующий `suppressClickRef` защищает от сброса после drag в dev-режиме.
- Панели при отсутствии выбора не подсвечивают первый модуль/секцию; показывается нейтральная подсказка, выбор возвращается кликом по элементу.
- Проверка: полный `vitest` 184 файла / 1870 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS; CDP-сценарии: фасад, план, WebGL, raster и шкаф, клик по модулю и drag камеры. Docker-образ пересобран, контейнер перезапущен, health 200; повторная CDP-проверка на `localhost:3000` — PASS.

## Нижний фасад пенала (2026-12-08)

- Найдено: нижний ящик/дверца пенала под техникой строились с `y` по линии техники и `height = lowerCm − 0.4`. Верх оставался на линии, низ уходил на 4 мм от дна корпуса, то есть на 2 мм выше базовой линии. Нижний стек ящиков, наоборот, использовал `bottomGapCm: 0` и был на 2 мм ниже.
- Исправление: единое правило `FACADE_EDGE_GAP_CM` для низа — `height = lowerCm − 0.2` для одиночного ящика/дверцы, `bottomGapCm: 0.2`/`topGapCm: 0` для стека ящиков. Верх не двигается: зазор до прибора по-прежнему даёт сам слот 2 мм.
- Проверка: новый тест на три варианта пенала; полный `vitest` 1871 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS; Docker пересобран, CDP `:3000` — низ СВЧ-дверцы, ящика под низкой духовкой и нижнего ящика стека = `261.8`, как у базы.

## Объёмная стена 10 см (2026-12-08)

- Причина мерцания: стена была плоским квадом на `y=0`/`x=0`, а задние панели модулей — на тех же плоскостях; двусторонние материалы давали z-fighting. Дополнительно видимость стены переключалась по положению камеры (`mainWallVisible`/`sideWallVisible`).
- Решение: в `threeAdapter.ts` плоские грани стены больше не мержатся; вместо них строится сплошной L-объём толщиной 10 см. Лицевая плоскость отодвинута на 2 мм от задних панелей (`WALL_GAP_CM`), верх продлён на 160 см. Основная и боковая ноги строятся независимо, поэтому прямая кухня тоже получает стену.
- Ограничение: со стороны стены кухня теперь скрыта — это соответствует требованию «просто стена». Коллизия камеры с 10-см объёмом не добавлялась.
- Проверка: `threeAdapter.test` 41 PASS; полный `vitest` 1873 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS. Промежуточный полный прогон под нагрузкой дал таймаут `mass.test`, отдельный и повторный полный прогон — PASS. Docker пересобран, health 200, CDP WebGL-скриншоты фронт/бок/тыл без JS-ошибок.

## Непрерывные швы фасадов (2026-12-08)

- Причина пунктира на косом угле: тёмная полоса шва стояла на 0,1 мм **позади** лицевой плоскости, и её перекрывали 19-мм торец и 1-мм фаска створки. Дополнительно 2-мм шов при DPR 1.25 — субпиксельная линия, которая распадается на сегменты.
- Решение: `REVEAL_FRONT_OFFSET_CM = 0.1` — полосы фасадных и приборных швов вынесены вперёд лицевой плоскости на 1 мм; `RENDER_SETTINGS.dpr` поднят до `[1.75, 2]`. SMAA уже работает в `KitchenPostFX`.
- Ограничение: при 1x-мониторе 2-мм шов остаётся ~1 px; он непрерывен, но идеально ровным может не быть из-за растеризации. На Retina при DPR 2 линия чистая (~2 px).
- Проверка: `axonometric` + `threeAdapter` 128 PASS; полный `vitest` 1873 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS; Docker пересобран, health 200; CDP-скриншоты DPR 1/2 — шов между верхними створками непрерывный, console errors нет.

## Screen-space маска швов (2026-12-08)

- Остаточные разрывы — следствие растеризации: 2-мм шов на удалении/косом угле проецируется меньше пикселя. Геометрическая полоса и GL-линия 1 px не гарантируют непрерывность.
- Решение: `gapLines` из `threeAdapter` → экранно-толстая `Line2` в stencil-mask (2 px, `DoubleSide` из-за mirror-scale) → полноэкранный overlay с `stencilFunc=Equal` в том же RenderPass, до SMAA. Маска не зависит от физической ширины шва.
- `reveal`/`applianceGap` получили `depthWrite: false`, линия стоит на их плоскости — z-fighting с quad'ом шва устранён. Включены `stencil: true` у renderer и `stencilBuffer: true` у composer target.
- Ограничение: линия теперь screen-space 2 px по устройству; при экстремальном уменьшении может выглядеть чуть толще физического шва, но остаётся непрерывной. На 1x мониторе — ~1 CSS px.
- Проверка: `axonometric` + `threeAdapter` 129 PASS; полный `vitest` 1874 PASS, 4 skip; `tsc`/`eslint`/`next build` PASS; Docker пересобран, health 200; CDP DPR 1/2, углы и zoom — шов непрерывный, ошибок нет.
- Тон: после первой версии stencil-линия была слишком чёрной (2 px `#211e1b`). Уменьшена до 1,2 px, overlay — `#4a4640` alpha 0,85; `reveal` и raster-fill переведены на `#4a4640`. Непрерывность сохранена, шов читается как тонкая серая линия, а не чёрная лента.

## Балансировка света сторон A/B (2026-12-08)

- Сторона A уходила в тень от ключевого directional light; графитовый фасад (`lmdf-162pe`) сливался со статичным швом `#4a4640`.
- Итоговый пресет: ambient `0.26→0.30`, hemisphere `0.38→0.55`, key `1.35→1.20`, fill `0.75→1.10`, второй fill `0.55→0.70`. Сторона A светлее, B без явного пересвета.
- Ограничение: свет улучшает общую читаемость, но не гарантирует контраст статичного шва на тёмном фасаде. Следующий шаг — адаптивный цвет шва по luminance фасада.
- Проверка: CDP-скриншоты графитового фасада (угол/прямая, стороны A/B), `tsc`/`eslint` PASS, Docker пересобран, health 200.

## Аудит антресоли (2026-12-10)

- Модель: антресоль — зависимое поле верхнего модуля, а не новый `KitchenModuleType`. Это сохранило раскладку верхнего ряда, `normalizeKitchenDepth`, QA-перебор типов и админ-пресеты без изменений.
- Геометрия: высота считается от потолка, поэтому добавлено глобальное `ceilingHeightCm`; у угла глубина задаётся отдельно для каждой ноги; у шкафа с вытяжкой низ антресоли совпадает с номинальным верхом корпуса, а не с укороченным фасадом.
- Деньги: v2 использует существующие тарифы корпуса/ХДФ/кромки/фасадов/фурнитуры; v1 и legacy `pricing.ts` учитывают корпус/фасад/петли/полки, но не имеют отдельных строк ХДФ и кромки — это ограничение старых движков, а не новая ставка.
- Визуал: 2D и 3D используют общий `kitchenFacadeField`; в 3D антресоль рисуется тем же `addModuleFaces`, hit-полигоны сливаются в родителя (дублей id нет). План показывает отдельный контур, включая L-угол.
- Ограничения: админ-инвентаризация не показывает антресоль отдельной сущностью (MZ-FOLLOW); в этом прогоне не снимались CDP-скриншоты — визуальная проверка выполнена SSR-тестами 2D/плана и проверкой граней 3D-сцены.
- Проверка: полный `vitest` 1897 PASS, 4 skip; `tsc`, `eslint`, `next build` PASS.

## Docker cleanup (2026-12-10)

- Источник 32 ГБ: build cache 28.11 ГБ (21.09 ГБ reclaimable), образы 30.51 ГБ, 10 контейнеров (9 остановленных).
- Перед удалением сделан tar-бэкап `formakub_app-data` (27 МБ); том не удалялся и не пересоздавался.
- Удалены только остановленные контейнеры; named volumes других проектов (`stair-platform_*`) сохранены. При необходимости освободить ещё ~142 МБ нужно отдельное подтверждение на удаление этих томов.
- Пересборка `--pull --no-cache` прошла; контейнер пересоздан, health 200. Итог: Docker ~6.9 ГБ вместо ~32 ГБ, build cache нового поколения 3.16 ГБ сохранён для следующих сборок.

## Антресоль и потолок (2026-12-10)

- Симптом: антресоль заканчивалась ниже видимого потолка примерно на 40 см, и при увеличении высоты потолка зазор сохранялся.
- Причина: `threeAdapter` строил высоту комнаты как `max(260, max.z + 40, ceiling)`, а fallback высоты потолка — как `max(250, upperTop + 40)`. Сама высота антресоли считалась верно (`ceiling − верх ряда`).
- Исправление: при включённой антресоли комната получает ровно `ceilingHeightCm` (с защитой `max(ceiling, max.z)`); fallback потолка — только 250 см; стена при антресоли заканчивается на потолке.
- Проверка: точные тесты высоты комнаты/верхней грани, полный `vitest` 1898 PASS; Docker-образ и контейнер обновлены, health 200. Ограничение: визуальный CDP-скриншот не снимался, проверка геометрии — тестами сцены.

## Антресоль: групповое включение (2026-12-10)

- Модель данных не менялась: антресоль остаётся полем модуля, поэтому старые проекты и точечные исключения работают.
- Массовое включение реализовано чистой функцией `withMezzanineForAll`; она сохраняет существующие `depth/sideDepth/shelves` и добавляет `{shelves:1}` только недостающим. `allMezzaninesEnabled` даёт состояние общего переключателя.
- UI: общий переключатель в «Высоте рядов», индивидуальный — в карточке шкафа. При частичном состоянии общий выключен и предупреждает об этом.
- Новые верхние модули наследуют антресоль, если она была включена на всех.
- Проверка: 1902 PASS, 4 skip; typecheck/lint/build PASS; Docker обновлён, health 200.

## Антресоль: общая глубина (2026-12-10)

- Раньше ползунок глубины менял только выбранный шкаф. Теперь диапазон считается по всем антресолям как пересечение допустимых мин/макс, а значение применяется ко всем.
- Для угловых шкафов A и B остаются раздельными: A — основная нога всех антресолей, B — вторая нога всех угловых; полки не затрагиваются.
- Проверка: 1904 PASS, 4 skip; typecheck/lint/build PASS; Docker health 200. Ограничение: если у антресолей были разные глубины, первое движение общего ползунка выравнивает их по выбранному значению — это ожидаемое поведение.

## Угловая антресоль: разделение фасадов (2026-12-10)

- Симптом: две перпендикулярные створки угловой антресоли читались как одна плоскость, без тёмного шва.
- Причина: в отличие от обычного `wallCorner`, антресоль не получала `startGapCm = t + 1 мм` и диагональную `reveal`-полосу с `gapLine`.
- Исправление: обе ноги антресоли используют тот же отступ, добавлен диагональный шов 2 мм с `frontOffset` и экранной линией, а также внутренние швы по низу/верху.
- Проверка: тест на `reveal`/`gapLine`/панели, полный `vitest` 1904 PASS, 4 skip; typecheck/lint/build PASS; Docker health 200.

## Аудит антресоли: итог (2026-12-10)

- Подтверждено: v2 учитывает корпус, ХДФ, кромку, фасады, петли, ручки, полки, крепёж, раскрой и работы; инварианты v2 проходят.
- Исправлен реальный перерасчёт: вторая нога угловой антресоли считалась по полному `cornerSide`, а не по `B − tm`. Затронуты ЛДСП/ХДФ/кромка/полка/раскрой/работы, а также v1 и legacy.
- Добавлен точный тест на площади и количества угловой антресоли; прежние тесты проверяли только рост суммы и не ловили ошибку.
- Остаются решения владельца: тарифицировать ли ХДФ/кромку в v1/legacy; включать ли антресоль в `moduleCount`/`complexity`; выводить ли отдельную строку «Антресоль» в цене/составе; считать ли угол двумя корпусами (4 боковины) или одним L-корпусом (5 боковин).

## Решение: угловая антресоль — два корпуса (2026-12-10)

- Владелец выбрал модель «два независимых корпуса»: 4 боковины на угол, у каждой ноги свои дно/крышка/фасад.
- Код уже строил две ноги; закреплено комментарием и точным тестом: `kitchen.carcass.panels` увеличивается на 8 (2 × [дно + крышка + 2 боковины]). Один L-корпус дал бы 7.
- Остальные решения аудита (v1/legacy ХДФ+кромка, `moduleCount`/`complexity`, отдельная строка в цене/составе) остаются открытыми.

## Материалы: уровень «Антресоль» (2026-12-10)

- Добавлен `KitchenMaterialLevel = "mezzanine"`. `kitchenLevelOf` намеренно не возвращает его для шкафа: иначе перекрасился бы весь верхний модуль. Уровень применяется к поверхностям антресоли через `resolveMezzanineFinishes`.
- v2: панели антресоли получают `level: "mezzanine"`; в цикле панелей выбираются ЛДСП/кромка этого уровня, фасад — по своей ставке. v1: отдельные ставки корпуса/фасада. Legacy `pricing.ts` по-прежнему не поддерживает `levelFinishes` для любых модулей — ограничение старого пути.
- 3D: `AxFace.materialLevel` переопределяет уровень модуля; `threeAdapter` и растровая аксонометрия используют его. 2D и план берут цвета из `resolveMezzanineFinishes`.
- Проверка: 1908 PASS, 4 skip; typecheck/lint/build PASS; Docker health 200.

## Бытовая техника и мусорный модуль (2026-12-10)

- Решение владельца: техника не входит в стоимость; для ПММ/стиралки/холодильника считается только мебельный фасад, они стоят на своих опорах. Мусорный модуль считается полностью.
- Реализация: `facadeOnly`-ветки в v2/v1/legacy; `ownSupports` для техники; корпус/ХДФ/полки/петли не начисляются. Мусорный модуль — полный корпус, фасад, направляющие, механизм 1000 ₽ и монтаж.
- Новые работы/опция добавлены в production seed: ПММ 1000, стиральная 1000, холодильник 800, мусорный монтаж 500, механизм 1000.
- Импорт/bootstrap: для facade-only добавлены пресеты и PriceItem с basePrice 0, иначе контракт расчёта не находит пресет. Счётчики тестов обновлены: 97 PriceItem, 94 snapshot, 15 пресетов.
- Проверка: полный serial `vitest` 1914 PASS, 4 skip; typecheck/lint/build PASS.
- Блокер: Docker-пересборка не выполнена — Docker daemon зависает на получении `node:22-alpine` из registry (curl к registry работает). Текущий контейнер не обновлён.

## Мусорный модуль: корректировка (2026-12-11)

- По решению владельца из расчёта исключены направляющие и доводчик корзины. Механизм остаётся отдельной ставкой 1000 ₽, корпус и фасад считаются полностью.
- Тест фиксирует, что строка `kitchen.drawers` не меняется от мусорного модуля.

## Docker blocker resolved (2026-12-11)

- Registry/BuildKit восстановился; `node:22-alpine` получен, образ пересобран, контейнер пересоздан. Health 200, страницы 200, данные volume на месте.

## Опоры углового модуля: сторона B (2026-12-11)

- Найдено: `positionsForModule` использовал только ширину A, `ModuleSupports` не имел второй ноги, 3D/2D рисовали только `positions`. Угловой модуль не попадал в `floorSide`.
- Исправление: `sidePositions` для второй ноги, длина `B − tm`; отдельный расчёт по ширине; отрисовка в 3D и 2D (стена B); синхронный пересчёт v1.
- Проверка: `supports.test` 9 PASS, `axonometric` 90 PASS, полный serial 1915 PASS; typecheck/lint/build PASS; Docker health 200.

## Техника: металлический бокс (2026-12-11)

- Расчёт уже не включал корпус; визуал 3D ошибочно рисовал деревянные боковины/дно/верх/заднюю стенку.
- Исправление: facade-only техника в `addModuleFaces` больше не создаёт body-грани; вместо них металлический `appliance`-бокс от пола. 2D добавляет металлическую зону в цокольном промежутке.
- Проверка: тест на отсутствие body-ролей и наличие appliance с z=0; полный serial 1916 PASS; build PASS; Docker health 200.

## Техника: геометрия металлического бокса (2026-12-11)

- Найдено: металлический `appliance`-бокс заканчивался на `depth - (panelThicknessCm + 0.2)`, то есть с зазором от тыльной стороны фасада, а в зоне цоколя имел полную глубину и мог пересекать цокольную планку.
- Исправление: бокс разделён на нижнюю часть `0..baseGapCm` с передней гранью `depth - plinthInset` и верхнюю `baseGapCm..box.z1` с гранью `depth - 0.01`. `plinthInset` ограничен `LEG_FRONT_INSET_CM` и четвертью глубины, минимум 1 см. Для стороны B оси X/Y меняются местами.
- Расчёт и цены не менялись: техника остаётся facade-only. Новые материалы не добавлялись, публичные API и схема конфигурации не затронуты.
- Проверка: `tsc --noEmit` 0, `eslint .` чисто, полный serial `vitest` 1920 PASS / 4 skip, `npm run build` PASS, Docker-образ пересобран, `/api/health` 200.

## Верхний модуль и антресоль: наследование активной глубины (2026-12-12)

- Найдено: новый верхний модуль получал корректную глубину ряда, но его антресоль создавалась как `{ shelves: 1 }` без `depth`. `normalizeKitchen` не заполняла поле, поэтому `mezzanineLegs` падала к глубине верхнего ряда (35 см) вместо действующей общей глубины (например, 50 см).
- Исправление: `activeMezzanineDepth` отдаёт действующее значение общего ползунка; `mezzanineDefaultsForNewModule` переносит его в `depth` (и `sideDepth` для `wallCorner`). `KitchenPanel.addModule` использует helper при включённом режиме «антресоль на всех». `withMezzanineForAll` также проставляет глубину вновь включаемым антресолям.
- Если антресолей ещё нет, значения не задаются и сохраняется прежний fallback на глубину верхнего ряда.
- Расчёт, цены, схема конфигурации и другие типы модулей не менялись.
- Проверка: `tsc --noEmit` 0, `eslint .` чисто, полный serial `vitest` 1923 PASS / 4 skip, `npm run build` PASS, Docker-образ пересобран, `/api/health` 200.

## Угловой модуль: дно стороны B (2026-12-12)

- Найдено: назначение материала было правильным, но у грани `bodyBottom` стороны B порядок вершин был обратным относительно основной ноги (нормаль `+Z` вместо `−Z`). В WebGL это давало другое освещение/чтение поверхности — визуально «серый» материал.
- Исправление: обе грани дна нижнего угла используют `addOrientedFace` с желаемой нормалью `{0,0,-1}`. Для стороны B дополнительно выровнены `bodySide`, внутренняя боковая полоса, `bodyEdgeBand` и `bodyBack`.
- Геометрия, размеры, расчёт и материалы не менялись — только порядок вершин/ориентация нормалей.
- Проверка: `tsc --noEmit` 0, `eslint .` чисто, полный serial `vitest` 1924 PASS / 4 skip, `npm run build` PASS, Docker-образ пересобран, `/api/health` 200.

## Очистка рабочего дерева (2026-12-12)

- Убраны untracked-артефакты прогонов, backups, локальные SQLite-файлы, lock-файлы, migration-копии и `geometry-qa-runs.json`. Перед удалением БД и бэкапы заархивированы вне репозитория.
- Удалены пустой `PROMT.md` и отладочный `src/zz-debug.test.ts`.
- `.gitignore` дополнен правилами для артефактов, бэкапов, локальных БД и временных файлов.
- Проверка: `tsc --noEmit` 0, `eslint .` чисто, полный serial `vitest` 1923 PASS / 4 skip.
