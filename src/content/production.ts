/**
 * Производственный блок v2: ставки материалов, кромки, крепежа, фурнитуры,
 * техники и работ. Значения — стартовые (владелец меняет их в админке);
 * здесь только источник для первичного импорта PriceItem.
 *
 * ВАЖНО: движок читает суммы из PriceSnapshot, а не из этого файла.
 */

export type ProductionUnit = "RUB_PER_SQM" | "RUB_PER_M" | "RUB_PER_PCS" | "RUB" | "FACTOR";

export interface ProductionPriceSeed {
  id: string;
  label: string;
  unit: ProductionUnit;
  value: number;
}

/** Материалы корпуса и задней стенки. */
export const PRODUCTION_MATERIALS: readonly ProductionPriceSeed[] = [
  { id: "v2.material.ldsp16", label: "ЛДСП 16 мм, ₽/м²", unit: "RUB_PER_SQM", value: 1450 },
  { id: "v2.material.ldsp18", label: "ЛДСП 18 мм, ₽/м²", unit: "RUB_PER_SQM", value: 1600 },
  { id: "v2.material.hdf3", label: "ХДФ 3 мм, ₽/м²", unit: "RUB_PER_SQM", value: 350 },
];

/** Кромка ПВХ по толщинам. */
export const PRODUCTION_EDGE: readonly ProductionPriceSeed[] = [
  { id: "v2.edge.04", label: "Кромка ПВХ 0,4 мм, ₽/м", unit: "RUB_PER_M", value: 5 },
  { id: "v2.edge.1", label: "Кромка ПВХ 1 мм, ₽/м", unit: "RUB_PER_M", value: 15 },
  { id: "v2.edge.2", label: "Кромка ПВХ 2 мм, ₽/м", unit: "RUB_PER_M", value: 30 },
];

/** Крепёж. */
export const PRODUCTION_FASTENERS: readonly ProductionPriceSeed[] = [
  { id: "v2.fastener.confirmat", label: "Конфирмат, ₽/шт", unit: "RUB_PER_PCS", value: 6 },
  { id: "v2.fastener.cap", label: "Заглушка конфирмата, ₽/шт", unit: "RUB_PER_PCS", value: 2 },
  { id: "v2.fastener.screw4x15", label: "Саморез 4×15, ₽/шт", unit: "RUB_PER_PCS", value: 2 },
  { id: "v2.fastener.screw4x32", label: "Саморез 4×32, ₽/шт", unit: "RUB_PER_PCS", value: 2 },
  { id: "v2.fastener.tie", label: "Стяжка коробок, ₽/шт", unit: "RUB_PER_PCS", value: 50 },
  { id: "v2.fastener.bracket", label: "Уголок столешницы, ₽/шт", unit: "RUB_PER_PCS", value: 30 },
];

/** Фурнитура. */
export const PRODUCTION_HARDWARE: readonly ProductionPriceSeed[] = [
  { id: "v2.hardware.shelfSupport", label: "Полкодержатель, ₽/шт", unit: "RUB_PER_PCS", value: 60 },
  { id: "v2.hardware.hinge", label: "Петля без доводчика, ₽/шт", unit: "RUB_PER_PCS", value: 390 },
  { id: "v2.hardware.hingeSoft", label: "Петля с доводчиком, ₽/шт", unit: "RUB_PER_PCS", value: 850 },
  { id: "v2.hardware.handle.bar", label: "Ручка-скоба, ₽/шт", unit: "RUB_PER_PCS", value: 780 },
  { id: "v2.hardware.handle.knob", label: "Ручка-кнопка, ₽/шт", unit: "RUB_PER_PCS", value: 560 },
  { id: "v2.hardware.handle.profile", label: "Ручка-профиль, ₽/шт", unit: "RUB_PER_PCS", value: 1450 },
  { id: "v2.hardware.pushToOpen", label: "Push-to-open, ₽/шт", unit: "RUB_PER_PCS", value: 1350 },
  { id: "v2.hardware.slide", label: "Направляющие ящика, ₽/комплект", unit: "RUB_PER_PCS", value: 1900 },
  { id: "v2.hardware.drawerSoftClose", label: "Доводчик ящика, ₽/шт", unit: "RUB_PER_PCS", value: 650 },
  { id: "v2.hardware.hanger", label: "Подвес верхнего модуля, ₽/шт", unit: "RUB_PER_PCS", value: 120 },
  { id: "v2.hardware.hangerRail", label: "Планка подвеса, ₽/м", unit: "RUB_PER_M", value: 200 },
];

/** Бутылочницы и опциональные комплектующие (цена по ширине). */
export const PRODUCTION_OPTIONS: readonly ProductionPriceSeed[] = [
  { id: "v2.bottle.15", label: "Карго-бутылочница 15 см, ₽/шт", unit: "RUB_PER_PCS", value: 5000 },
  { id: "v2.bottle.20", label: "Карго-бутылочница 20 см, ₽/шт", unit: "RUB_PER_PCS", value: 5000 },
  { id: "v2.bottle.30", label: "Карго-бутылочница 30 см, ₽/шт", unit: "RUB_PER_PCS", value: 5000 },
  { id: "v2.option.dishRack", label: "Сушилка для посуды, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.option.hood", label: "Встроенная вытяжка (корпус), ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.option.wasteBin", label: "Механизм мусорной корзины, ₽/шт", unit: "RUB_PER_PCS", value: 1000 },
];

/** Техника: по умолчанию 0, владелец заполняет сам. */
export const PRODUCTION_EQUIPMENT: readonly ProductionPriceSeed[] = [
  { id: "v2.equipment.oven", label: "Духовой шкаф, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.equipment.microwave", label: "СВЧ, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.equipment.hob", label: "Варочная панель, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.equipment.sink", label: "Мойка, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.equipment.hood", label: "Вытяжка, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.equipment.fridge", label: "Холодильник, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
];

/** Фасад: цена за м² по материалу и толщине. */
export const PRODUCTION_FACADES: readonly ProductionPriceSeed[] = [
  { id: "v2.facade.ldsp.16", label: "Фасад ЛДСП 16 мм, ₽/м²", unit: "RUB_PER_SQM", value: 5600 },
  { id: "v2.facade.ldsp.18", label: "Фасад ЛДСП 18 мм, ₽/м²", unit: "RUB_PER_SQM", value: 5800 },
  { id: "v2.facade.mdf.16", label: "Фасад МДФ 16 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8400 },
  { id: "v2.facade.mdf.19", label: "Фасад МДФ 19 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8400 },
  { id: "v2.facade.mdf.22", label: "Фасад МДФ 22 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8800 },
  { id: "v2.facade.mdf_pvc.16", label: "Фасад МДФ ПВХ 16 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8400 },
  { id: "v2.facade.mdf_pvc.19", label: "Фасад МДФ ПВХ 19 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8400 },
  { id: "v2.facade.mdf_pvc.22", label: "Фасад МДФ ПВХ 22 мм, ₽/м²", unit: "RUB_PER_SQM", value: 8800 },
];

/** Столешницы: цена за погонный метр по материалу и толщине. */
export const PRODUCTION_COUNTERTOPS: readonly ProductionPriceSeed[] = [
  { id: "v2.countertop.compact_hpl.26", label: "Столешница Ультрадекор 26 мм, ₽/пог. м", unit: "RUB_PER_M", value: 9500 },
  { id: "v2.countertop.compact_hpl.38", label: "Столешница Ультрадекор 38 мм, ₽/пог. м", unit: "RUB_PER_M", value: 11500 },
  { id: "v2.countertop.acrylic.30", label: "Столешница акрил 30 мм, ₽/пог. м", unit: "RUB_PER_M", value: 16800 },
  { id: "v2.countertop.acrylic.40", label: "Столешница акрил 40 мм, ₽/пог. м", unit: "RUB_PER_M", value: 19800 },
  { id: "v2.countertop.quartz.20", label: "Столешница кварц 20 мм, ₽/пог. м", unit: "RUB_PER_M", value: 22400 },
  { id: "v2.countertop.quartz.30", label: "Столешница кварц 30 мм, ₽/пог. м", unit: "RUB_PER_M", value: 25400 },
  { id: "v2.countertop.quartz.40", label: "Столешница кварц 40 мм, ₽/пог. м", unit: "RUB_PER_M", value: 28400 },
  { id: "v2.countertop.porcelain.8", label: "Столешница керамогранит 8 мм, ₽/пог. м", unit: "RUB_PER_M", value: 29400 },
  { id: "v2.countertop.porcelain.9", label: "Столешница керамогранит 9 мм, ₽/пог. м", unit: "RUB_PER_M", value: 30400 },
  { id: "v2.countertop.porcelain.10", label: "Столешница керамогранит 10 мм, ₽/пог. м", unit: "RUB_PER_M", value: 31400 },
  { id: "v2.countertop.porcelain.11", label: "Столешница керамогранит 11 мм, ₽/пог. м", unit: "RUB_PER_M", value: 32400 },
];

/** Операции по столешнице: цена зависит от материала. */
export const PRODUCTION_COUNTERTOP_WORKS: readonly ProductionPriceSeed[] = [
  { id: "v2.countertop.work.straightCut.compact_hpl", label: "Рез Ультрадекор, ₽/рез", unit: "RUB_PER_PCS", value: 400 },
  { id: "v2.countertop.work.straightCut.acrylic", label: "Рез акрил, ₽/рез", unit: "RUB_PER_PCS", value: 450 },
  { id: "v2.countertop.work.straightCut.quartz", label: "Рез кварц, ₽/рез", unit: "RUB_PER_PCS", value: 550 },
  { id: "v2.countertop.work.straightCut.porcelain", label: "Рез керамогранит, ₽/рез", unit: "RUB_PER_PCS", value: 650 },
  { id: "v2.countertop.work.diagonalCut.compact_hpl", label: "Диагональный рез Ультрадекор, ₽/м", unit: "RUB_PER_M", value: 250 },
  { id: "v2.countertop.work.diagonalCut.acrylic", label: "Диагональный рез акрил, ₽/м", unit: "RUB_PER_M", value: 300 },
  { id: "v2.countertop.work.diagonalCut.quartz", label: "Диагональный рез кварц, ₽/м", unit: "RUB_PER_M", value: 350 },
  { id: "v2.countertop.work.diagonalCut.porcelain", label: "Диагональный рез керамогранит, ₽/м", unit: "RUB_PER_M", value: 400 },
  { id: "v2.countertop.work.sinkCutout.compact_hpl", label: "Вырез мойки Ультрадекор, ₽/шт", unit: "RUB_PER_PCS", value: 3800 },
  { id: "v2.countertop.work.sinkCutout.acrylic", label: "Вырез мойки акрил, ₽/шт", unit: "RUB_PER_PCS", value: 4200 },
  { id: "v2.countertop.work.sinkCutout.quartz", label: "Вырез мойки кварц, ₽/шт", unit: "RUB_PER_PCS", value: 5000 },
  { id: "v2.countertop.work.sinkCutout.porcelain", label: "Вырез мойки керамогранит, ₽/шт", unit: "RUB_PER_PCS", value: 5500 },
  { id: "v2.countertop.work.hobCutout.compact_hpl", label: "Вырез варочной Ультрадекор, ₽/шт", unit: "RUB_PER_PCS", value: 2800 },
  { id: "v2.countertop.work.hobCutout.acrylic", label: "Вырез варочной акрил, ₽/шт", unit: "RUB_PER_PCS", value: 3200 },
  { id: "v2.countertop.work.hobCutout.quartz", label: "Вырез варочной кварц, ₽/шт", unit: "RUB_PER_PCS", value: 4000 },
  { id: "v2.countertop.work.hobCutout.porcelain", label: "Вырез варочной керамогранит, ₽/шт", unit: "RUB_PER_PCS", value: 4500 },
  { id: "v2.countertop.work.joint.compact_hpl", label: "Стык Ультрадекор, ₽/шт", unit: "RUB_PER_PCS", value: 1500 },
  { id: "v2.countertop.work.joint.acrylic", label: "Стык акрил, ₽/шт", unit: "RUB_PER_PCS", value: 1800 },
  { id: "v2.countertop.work.joint.quartz", label: "Стык кварц, ₽/шт", unit: "RUB_PER_PCS", value: 2000 },
  { id: "v2.countertop.work.joint.porcelain", label: "Стык керамогранит, ₽/шт", unit: "RUB_PER_PCS", value: 2200 },
  { id: "v2.countertop.work.seal.compact_hpl", label: "Герметизация выреза Ультрадекор, ₽/м", unit: "RUB_PER_M", value: 150 },
  { id: "v2.countertop.work.seal.acrylic", label: "Герметизация выреза акрил, ₽/м", unit: "RUB_PER_M", value: 150 },
  { id: "v2.countertop.work.seal.quartz", label: "Герметизация выреза кварц, ₽/м", unit: "RUB_PER_M", value: 200 },
  { id: "v2.countertop.work.seal.porcelain", label: "Герметизация выреза керамогранит, ₽/м", unit: "RUB_PER_M", value: 250 },
  { id: "v2.countertop.work.install.compact_hpl", label: "Установка Ультрадекор, ₽/м", unit: "RUB_PER_M", value: 300 },
  { id: "v2.countertop.work.install.acrylic", label: "Установка акрил, ₽/м", unit: "RUB_PER_M", value: 350 },
  { id: "v2.countertop.work.install.quartz", label: "Установка кварц, ₽/м", unit: "RUB_PER_M", value: 400 },
  { id: "v2.countertop.work.install.porcelain", label: "Установка керамогранит, ₽/м", unit: "RUB_PER_M", value: 500 },
  { id: "v2.countertop.work.edge.compact_hpl", label: "Кромка столешницы Ультрадекор, ₽/м", unit: "RUB_PER_M", value: 200 },
  { id: "v2.countertop.work.edge.acrylic", label: "Полировка торца акрил, ₽/м", unit: "RUB_PER_M", value: 400 },
  { id: "v2.countertop.work.edge.quartz", label: "Полировка торца кварц, ₽/м", unit: "RUB_PER_M", value: 500 },
  { id: "v2.countertop.work.edge.porcelain", label: "Обработка кромки керамогранит, ₽/м", unit: "RUB_PER_M", value: 450 },
  { id: "v2.countertop.work.euroCut.shared", label: "Еврозапил угла, ₽/шт", unit: "RUB_PER_PCS", value: 0 },
  { id: "v2.countertop.work.seamlessJoint.acrylic", label: "Бесшовный стык акрил, ₽/шт", unit: "RUB_PER_PCS", value: 3000 },
  { id: "v2.countertop.work.integratedSink.acrylic", label: "Интегрированная мойка акрил, ₽/шт", unit: "RUB_PER_PCS", value: 6000 },
  { id: "v2.countertop.work.substrate.porcelain", label: "Подложка/каркас керамогранит, ₽/м", unit: "RUB_PER_M", value: 1200 },
];

/** Цоколь: пластик — покупной профиль, отдельные цены. */
export const PRODUCTION_PLINTH: readonly ProductionPriceSeed[] = [
  { id: "v2.plinth.plastic.mat", label: "Цоколь пластик матовый, ₽/м", unit: "RUB_PER_M", value: 2600 },
  { id: "v2.plinth.plastic.gloss", label: "Цоколь пластик глянцевый, ₽/м", unit: "RUB_PER_M", value: 2800 },
];

/** Работы: 51 операция. */
export const PRODUCTION_WORKS: readonly ProductionPriceSeed[] = [
  { id: "v2.work.cutLdsp", label: "Раскрой ЛДСП, ₽/м реза", unit: "RUB_PER_M", value: 50 },
  { id: "v2.work.cutHdf", label: "Раскрой ХДФ, ₽/м реза", unit: "RUB_PER_M", value: 30 },
  { id: "v2.work.edge04", label: "Кромление 0,4 мм, ₽/м", unit: "RUB_PER_M", value: 5 },
  { id: "v2.work.edge1", label: "Кромление 1 мм, ₽/м", unit: "RUB_PER_M", value: 15 },
  { id: "v2.work.edge2", label: "Кромление 2 мм, ₽/м", unit: "RUB_PER_M", value: 30 },
  { id: "v2.work.drillHinge", label: "Присадка под петли, ₽/петля", unit: "RUB_PER_PCS", value: 100 },
  { id: "v2.work.drillShelfSupport", label: "Присадка под полкодержатели, ₽/шт", unit: "RUB_PER_PCS", value: 40 },
  { id: "v2.work.drillConfirmat", label: "Присадка под конфирматы, ₽/шт", unit: "RUB_PER_PCS", value: 40 },
  { id: "v2.work.drillTie", label: "Присадка под стяжки, ₽/шт", unit: "RUB_PER_PCS", value: 60 },
  { id: "v2.work.assemblyPart", label: "Сборка корпуса, ₽/деталь", unit: "RUB_PER_PCS", value: 100 },
  { id: "v2.work.crossbar", label: "Установка царги, ₽/шт", unit: "RUB_PER_PCS", value: 50 },
  { id: "v2.work.hdfInstall", label: "Установка задней стенки, ₽/модуль", unit: "RUB_PER_PCS", value: 200 },
  { id: "v2.work.partition", label: "Установка перегородки, ₽/шт", unit: "RUB_PER_PCS", value: 150 },
  { id: "v2.work.tieCorner", label: "Установка стяжки коробок, ₽/шт", unit: "RUB_PER_PCS", value: 100 },
  { id: "v2.work.leg", label: "Установка опоры, ₽/ножка", unit: "RUB_PER_PCS", value: 80 },
  { id: "v2.work.clip", label: "Установка клипсы цоколя, ₽/шт", unit: "RUB_PER_PCS", value: 30 },
  { id: "v2.work.hanger", label: "Установка подвеса, ₽/шт", unit: "RUB_PER_PCS", value: 120 },
  { id: "v2.work.hangerRail", label: "Монтаж планки подвеса, ₽/м", unit: "RUB_PER_M", value: 100 },
  { id: "v2.work.shelf", label: "Установка полки, ₽/шт", unit: "RUB_PER_PCS", value: 150 },
  { id: "v2.work.applianceShelf", label: "Установка полки под технику, ₽/шт", unit: "RUB_PER_PCS", value: 250 },
  { id: "v2.work.drawerAssembly", label: "Сборка ящика, ₽/шт", unit: "RUB_PER_PCS", value: 300 },
  { id: "v2.work.slideInstall", label: "Установка направляющих, ₽/комплект", unit: "RUB_PER_PCS", value: 200 },
  { id: "v2.work.drawerAdjust", label: "Установка и регулировка ящика, ₽/шт", unit: "RUB_PER_PCS", value: 150 },
  { id: "v2.work.bottleInstall", label: "Монтаж карго-бутылочницы, ₽/шт", unit: "RUB_PER_PCS", value: 500 },
  { id: "v2.work.dishRackInstall", label: "Установка сушилки, ₽/шт", unit: "RUB_PER_PCS", value: 200 },
  { id: "v2.work.hingeInstall", label: "Установка петли на фасад, ₽/петля", unit: "RUB_PER_PCS", value: 80 },
  { id: "v2.work.doorHang", label: "Навеска створки, ₽/створка", unit: "RUB_PER_PCS", value: 200 },
  { id: "v2.work.drawerFrontHang", label: "Навеска фронта ящика, ₽/фронт", unit: "RUB_PER_PCS", value: 100 },
  { id: "v2.work.facadeAdjust", label: "Регулировка фасадов, ₽/модуль", unit: "RUB_PER_PCS", value: 150 },
  { id: "v2.work.handleInstall", label: "Установка ручки, ₽/шт", unit: "RUB_PER_PCS", value: 50 },
  { id: "v2.work.pushInstall", label: "Установка push-to-open, ₽/шт", unit: "RUB_PER_PCS", value: 80 },
  { id: "v2.work.countertopCut", label: "Рез столешницы, ₽/рез", unit: "RUB_PER_PCS", value: 400 },
  { id: "v2.work.countertopDiagonal", label: "Диагональный рез, ₽/м", unit: "RUB_PER_M", value: 250 },
  { id: "v2.work.countertopJoint", label: "Стык столешницы, ₽/шт", unit: "RUB_PER_PCS", value: 1500 },
  { id: "v2.work.countertopInstall", label: "Установка столешницы, ₽/м", unit: "RUB_PER_M", value: 300 },
  { id: "v2.work.ovenInstall", label: "Встройка духовки, ₽/шт", unit: "RUB_PER_PCS", value: 800 },
  { id: "v2.work.microwaveInstall", label: "Встройка СВЧ, ₽/шт", unit: "RUB_PER_PCS", value: 600 },
  { id: "v2.work.hobInstall", label: "Установка варочной панели, ₽/шт", unit: "RUB_PER_PCS", value: 500 },
  { id: "v2.work.sinkInstall", label: "Установка мойки в вырез, ₽/шт", unit: "RUB_PER_PCS", value: 1200 },
  { id: "v2.work.hoodInstall", label: "Установка вытяжки, ₽/шт", unit: "RUB_PER_PCS", value: 900 },
  { id: "v2.work.dishwasherInstall", label: "Установка ПММ, ₽/шт", unit: "RUB_PER_PCS", value: 1000 },
  { id: "v2.work.washingMachineInstall", label: "Установка стиральной машины, ₽/шт", unit: "RUB_PER_PCS", value: 1000 },
  { id: "v2.work.fridgeInstall", label: "Установка встроенного холодильника, ₽/шт", unit: "RUB_PER_PCS", value: 800 },
  { id: "v2.work.wasteBinInstall", label: "Монтаж мусорной корзины, ₽/шт", unit: "RUB_PER_PCS", value: 500 },
  { id: "v2.work.lightingProfile", label: "Монтаж профиля, ₽/м", unit: "RUB_PER_M", value: 250 },
  { id: "v2.work.lightingStrip", label: "Монтаж ленты, ₽/м", unit: "RUB_PER_M", value: 150 },
  { id: "v2.work.lightingParts", label: "Монтаж рассеивателя и соединителей, ₽/шт", unit: "RUB_PER_PCS", value: 80 },
  { id: "v2.work.lightingPsu", label: "Подключение БП и управления, ₽/шт", unit: "RUB_PER_PCS", value: 500 },
  { id: "v2.work.packing", label: "Упаковка, ₽/проект", unit: "RUB", value: 5000 },
  { id: "v2.work.loading", label: "Погрузка, ₽/проект", unit: "RUB", value: 1500 },
  { id: "v2.work.delivery", label: "Доставка, ₽/проект", unit: "RUB", value: 3000 },
];

export const PRODUCTION_ALL: readonly ProductionPriceSeed[] = [
  ...PRODUCTION_MATERIALS,
  ...PRODUCTION_EDGE,
  ...PRODUCTION_FASTENERS,
  ...PRODUCTION_HARDWARE,
  ...PRODUCTION_OPTIONS,
  ...PRODUCTION_EQUIPMENT,
  ...PRODUCTION_FACADES,
  ...PRODUCTION_COUNTERTOPS,
  ...PRODUCTION_COUNTERTOP_WORKS,
  ...PRODUCTION_PLINTH,
  ...PRODUCTION_WORKS,
];

/** Маржа на всё, кроме работ. */
export const PRODUCTION_MARGIN_PERCENT = 30;

/** Нормы, утверждённые владельцем. */
export const PRODUCTION_NORMS = {
  shelfHolders: 4,
  drawerConfirmats: 8,
  drawerScrews: 20,
  drawerFrontHingeMin: 2,
  countertopBracketsPerM: 3,
  hangerPerModule: 2,
} as const;
