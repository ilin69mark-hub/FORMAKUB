/**
 * Геометрические инварианты и проверки пересечений для Geometry QA.
 *
 * Используются production-величины из ./layout.ts. Касание граней не является
 * пересечением (допуск `QA_EPS_CM`), конструктивно допустимые наложения
 * (фасад на корпус, цоколь под корпусом, столешница над корпусом) заданы
 * явными исключениями.
 */

import { KITCHEN_LIMITS } from "@/content/catalog";
import { findSupportSystem } from "@/content/supports";
import { kitchenCountertopOverhangMm } from "@/lib/configurator/geometry";
import { SINK_RULES } from "@/lib/configurator/sink";
import type { KitchenConfig } from "@/lib/configurator/types";

import type { QaKitchenLayout, QaModuleGeometry, QaRect } from "./layout";
import type { QaGroupId, QaIssue, QaSeverity } from "./types";

/** Допуск координат: 0.001 см = 10 мкм. */
export const QA_EPS_CM = 0.001;

export interface CheckContext {
  testId: string;
  group: QaGroupId;
  config: KitchenConfig;
  seed?: number;
}

export interface CheckOutcome {
  issues: QaIssue[];
  /** Количество проверенных пар объектов (пересечения/наложения). */
  intersections: number;
}

function issue(
  ctx: CheckContext,
  code: string,
  severity: QaSeverity,
  message: string,
  extra: Partial<QaIssue> = {},
): QaIssue {
  return {
    code,
    severity,
    testId: ctx.testId,
    group: ctx.group,
    message,
    objectIds: [],
    config: ctx.config,
    ...(ctx.seed !== undefined ? { seed: ctx.seed } : {}),
    ...extra,
  };
}

function rectInfo(rect: QaRect) {
  return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
}

/** Пересечение двух прямоугольников (касание → 0, не пересечение). */
export function rectOverlap(
  a: QaRect,
  b: QaRect,
): { dx: number; dy: number; area: number } {
  const dx = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const dy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  if (dx <= QA_EPS_CM || dy <= QA_EPS_CM) return { dx: 0, dy: 0, area: 0 };
  return { dx, dy, area: dx * dy };
}

/** Пересечение проекций по X (модули ряда касаются, но не перекрываются). */
export function spanOverlap(
  aStart: number,
  aWidth: number,
  bStart: number,
  bWidth: number,
): number {
  const overlap =
    Math.min(aStart + aWidth, bStart + bWidth) - Math.max(aStart, bStart);
  return overlap > QA_EPS_CM ? overlap : 0;
}

function allRects(layout: QaKitchenLayout): QaRect[] {
  return [
    ...layout.floor.map((item) => item.body),
    ...layout.upper.map((item) => item.body),
    ...layout.countertop.map((item) => item.rect),
    ...layout.plinth.map((item) => item.rect),
    ...layout.floor.flatMap((item) => item.facadePanels),
    ...layout.upper.flatMap((item) => item.facadePanels),
    ...layout.floor.flatMap((item) => item.drawerPanels),
  ];
}

function isFiniteRect(rect: QaRect): boolean {
  return [rect.x, rect.y, rect.width, rect.height].every((value) =>
    Number.isFinite(value),
  );
}

function checkFinite(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
): void {
  for (const rect of allRects(layout)) {
    if (!isFiniteRect(rect)) {
      errors.push(
        issue(
          ctx,
          "NON_FINITE_GEOMETRY",
          "error",
          "Координаты содержат NaN/Infinity.",
          {
            rects: { object: rectInfo(rect) },
            expected: "все координаты конечны",
            actual: JSON.stringify(rect),
          },
        ),
      );
    }
    if (rect.width < 0 || rect.height < 0) {
      errors.push(
        issue(ctx, "NEGATIVE_SIZE", "error", "Отрицательный размер элемента.", {
          rects: { object: rectInfo(rect) },
          expected: "ширина/высота ≥ 0",
          actual: `${rect.width} × ${rect.height}`,
          magnitudeCm: Math.min(rect.width, rect.height),
        }),
      );
    }
  }
  for (const item of [...layout.floor, ...layout.upper]) {
    if (![item.x, item.body.y, item.body.width, item.body.height].every(Number.isFinite)) {
      errors.push(
        issue(ctx, "NON_FINITE_MODULE", "error", "Габариты модуля не конечны.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
        }),
      );
    }
  }
}

function checkRow(
  ctx: CheckContext,
  modules: QaModuleGeometry[],
  errors: QaIssue[],
): number {
  let checks = 0;
  for (let i = 0; i < modules.length; i += 1) {
    const current = modules[i];
    if (current.x < -QA_EPS_CM) {
      errors.push(
        issue(ctx, "MODULE_OUT_OF_BOUNDS", "error", "Модуль выходит за левую границу ряда.", {
          moduleId: current.module.id,
          objectIds: [current.module.id],
          rects: { module: rectInfo(current.body) },
          expected: "x ≥ 0",
          actual: `x = ${current.x}`,
          magnitudeCm: -current.x,
        }),
      );
    }
    for (let j = i + 1; j < modules.length; j += 1) {
      checks += 1;
      const next = modules[j];
      const overlap = spanOverlap(
        current.x,
        current.module.width,
        next.x,
        next.module.width,
      );
      if (overlap > 0) {
        errors.push(
          issue(
            ctx,
            "MODULE_OVERLAP",
            "error",
            `Модули «${current.module.id}» и «${next.module.id}» пересекаются по ширине на ${overlap.toFixed(2)} см.`,
            {
              objectIds: [current.module.id, next.module.id],
              moduleId: current.module.id,
              rects: {
                [current.module.id]: rectInfo(current.body),
                [next.module.id]: rectInfo(next.body),
              },
              expected: "соседние модули касаются (зазор 0), без наложения",
              actual: `наложение ${overlap.toFixed(3)} см`,
              magnitudeCm: overlap,
            },
          ),
        );
      }
    }
  }
  return checks;
}

function checkHeights(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
  warnings: QaIssue[],
): void {
  const standard = layout.floor.filter((item) => !item.tall);
  if (standard.length < 2) return;
  const reference = standard[0].module.height;
  for (const item of standard.slice(1)) {
    if (Math.abs(item.module.height - reference) > QA_EPS_CM) {
      errors.push(
        issue(
          ctx,
          "FLOOR_HEIGHT_MISMATCH",
          "error",
          "Высота нижних модулей не совпадает — столешница не может быть единой.",
          {
            moduleId: item.module.id,
            objectIds: [standard[0].module.id, item.module.id],
            expected: `высота ${reference} см`,
            actual: `высота ${item.module.height} см`,
            magnitudeCm: Math.abs(item.module.height - reference),
          },
        ),
      );
    }
  }
  const depths = new Set(layout.floor.map((item) => Math.round(item.module.depth * 10) / 10));
  if (depths.size > 1) {
    warnings.push(
      issue(
        ctx,
        "MIXED_DEPTHS",
        "warning",
        "В ряду модули разной глубины — проверьте выступ столешницы и стыки.",
        {
          objectIds: layout.floor.map((item) => item.module.id),
          expected: "единая глубина корпуса в ряду",
          actual: `${[...depths].join(" / ")} см`,
        },
      ),
    );
  }
}

function checkFacades(
  ctx: CheckContext,
  item: QaModuleGeometry,
  errors: QaIssue[],
): number {
  let checks = 0;
  const panels = item.facadePanels;
  for (const panel of panels) {
    if (panel.width <= QA_EPS_CM || panel.height <= QA_EPS_CM) {
      errors.push(
        issue(ctx, "FACADE_DEGENERATE", "error", "Фасадная панель нулевого размера.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          rects: { panel: rectInfo(panel) },
          expected: "ширина и высота панели > 0",
          actual: `${panel.width} × ${panel.height}`,
        }),
      );
    }
    if (
      panel.x < -QA_EPS_CM ||
      panel.x + panel.width > item.module.width + QA_EPS_CM
    ) {
      errors.push(
        issue(ctx, "FACADE_OUTSIDE_MODULE", "error", "Фасад выходит за ширину корпуса.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          rects: { panel: rectInfo(panel), module: rectInfo(item.body) },
          expected: `панель внутри [0, ${item.module.width}] см`,
          actual: `[${panel.x.toFixed(2)}, ${(panel.x + panel.width).toFixed(2)}]`,
          magnitudeCm: Math.max(
            0,
            -panel.x,
            panel.x + panel.width - item.module.width,
          ),
        }),
      );
    }
  }
  for (let i = 0; i < panels.length; i += 1) {
    for (let j = i + 1; j < panels.length; j += 1) {
      checks += 1;
      const overlap = rectOverlap(panels[i], panels[j]);
      if (overlap.area > 0) {
        errors.push(
          issue(ctx, "FACADE_OVERLAP", "error", "Фасадные панели перекрываются.", {
            moduleId: item.module.id,
            objectIds: [item.module.id],
            rects: {
              a: rectInfo(panels[i]),
              b: rectInfo(panels[j]),
            },
            expected: "панели разделены зазором, без наложения",
            actual: `наложение ${overlap.dx.toFixed(3)} × ${overlap.dy.toFixed(3)} см`,
            magnitudeCm: Math.max(overlap.dx, overlap.dy),
          }),
        );
      }
    }
  }
  if (item.type === "drawers") {
    if (item.drawerPanels.length !== item.module.drawers) {
      errors.push(
        issue(ctx, "DRAWER_STACK_MISMATCH", "error", "Количество фронтов ящиков не совпадает с настройкой.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          expected: `${item.module.drawers} фронтов`,
          actual: `${item.drawerPanels.length}`,
        }),
      );
    }
    const totalHeight = item.drawerPanels.reduce((sum, panel) => sum + panel.height, 0);
    const gaps = item.facade.fieldHeightCm - totalHeight;
    const expectedGaps = (item.module.drawers - 1) * 0.2;
    if (Math.abs(gaps - expectedGaps) > 0.01) {
      errors.push(
        issue(ctx, "DRAWER_STACK_GAPS", "error", "Суммарные зазоры стопки ящиков не соответствуют правилу.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          expected: `${expectedGaps.toFixed(2)} см зазоров`,
          actual: `${gaps.toFixed(3)} см`,
          magnitudeCm: Math.abs(gaps - expectedGaps),
        }),
      );
    }
  }
  checks += item.facadePanels.length;
  return checks;
}

function checkSink(
  ctx: CheckContext,
  item: QaModuleGeometry,
  errors: QaIssue[],
): number {
  const sink = item.sink;
  if (!sink) return 0;
  let checks = 0;
  const { layout, geometry } = sink;
  const zone: QaRect = {
    x: item.x + geometry.zoneLeft / 10,
    y: item.body.y,
    width: (geometry.zoneRight - geometry.zoneLeft) / 10,
    height: item.body.height,
  };
  const cutout: QaRect = {
    x: item.x + (geometry.x + (geometry.width - geometry.cutoutWidth) / 2) / 10,
    y: item.body.y,
    width: geometry.cutoutWidth / 10,
    height: item.body.height,
  };
  for (const [name, rect] of [
    ["zone", zone],
    ["cutout", cutout],
  ] as const) {
    checks += 1;
    if (
      rect.x < item.x - QA_EPS_CM ||
      rect.x + rect.width > item.x + item.module.width + QA_EPS_CM
    ) {
      errors.push(
        issue(
          ctx,
          "SINK_OUTSIDE_MODULE",
          "error",
          `Монтажная зона мойки (${name}) выходит за габариты корпуса.`,
          {
            moduleId: item.module.id,
            objectIds: [item.module.id],
            rects: { [name]: rectInfo(rect), module: rectInfo(item.body) },
            expected: `внутри [${item.x}, ${item.x + item.module.width}] см`,
            actual: `[${rect.x.toFixed(2)}, ${(rect.x + rect.width).toFixed(2)}]`,
            magnitudeCm: Math.max(
              0,
              item.x - rect.x,
              rect.x + rect.width - (item.x + item.module.width),
            ),
          },
        ),
      );
    }
  }
  // Перегородки/секции не должны пересекать монтажную зону мойки.
  for (const cut of layout.sectionCuts) {
    const cutRect: QaRect = {
      x: item.x + cut.x,
      y: item.body.y,
      width: cut.width,
      height: item.body.height,
    };
    checks += 1;
    const overlap = rectOverlap(cutRect, zone);
    if (overlap.area > 0) {
      errors.push(
        issue(ctx, "SINK_PARTITION_IN_ZONE", "error", "Перегородка пересекает монтажную зону мойки.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          rects: { cut: rectInfo(cutRect), zone: rectInfo(zone) },
          expected: "перегородка вне монтажной зоны",
          actual: `наложение ${overlap.dx.toFixed(2)} см`,
          magnitudeCm: overlap.dx,
        }),
      );
    }
  }
  if (layout.bottleConflict) {
    errors.push(
      issue(ctx, "SINK_BOTTLE_CONFLICT", "error", "Граница бутылочницы не помещается в корпус.", {
        moduleId: item.module.id,
        objectIds: [item.module.id],
        expected: "перегородка бутылочницы вне зоны мойки",
        actual: "конфликт производственного layout",
      }),
    );
  }
  if (layout.supportConflict) {
    errors.push(
      issue(ctx, "SINK_SUPPORT_CONFLICT", "error", "Секции с полками/ящиками не обеспечены опорой.", {
        moduleId: item.module.id,
        objectIds: [item.module.id],
        expected: "опора с обеих сторон секции",
        actual: "supportConflict = true",
      }),
    );
  }
  const bottleIndex = layout.sections.findIndex((section) => !section.comms && section.bottle > 0);
  if (bottleIndex >= 0) {
    const section = layout.sections[bottleIndex];
    const atLeft = section.x <= SINK_RULES.sidePanel + QA_EPS_CM;
    const atRight =
      section.x + section.width >= item.module.width - SINK_RULES.sidePanel - QA_EPS_CM;
    if (!atLeft && !atRight) {
      errors.push(
        issue(ctx, "SINK_BOTTLE_NOT_EDGE", "error", "Бутылочница не примыкает к боковине корпуса.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          expected: "секция бутылочницы у края модуля",
          actual: `[${section.x.toFixed(1)}, ${(section.x + section.width).toFixed(1)}]`,
        }),
      );
    }
  }
  return checks;
}

function checkCountertop(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
): void {
  const expectedModules = layout.floor.filter((item) => !item.tall);
  if (layout.countertop.length !== expectedModules.length) {
    errors.push(
      issue(ctx, "COUNTERTOP_COVERAGE", "error", "Столешница покрывает не все модули или задевает пенал.", {
        objectIds: expectedModules.map((item) => item.module.id),
        expected: `${expectedModules.length} сегментов`,
        actual: `${layout.countertop.length}`,
      }),
    );
  }
  for (const item of expectedModules) {
    const segment = layout.countertop.find((entry) => entry.moduleId === item.module.id);
    if (!segment) continue;
    if (
      Math.abs(segment.rect.x - item.x) > QA_EPS_CM ||
      Math.abs(segment.rect.width - item.module.width) > QA_EPS_CM
    ) {
      errors.push(
        issue(ctx, "COUNTERTOP_SEGMENT", "error", "Сегмент столешницы не совпадает с модулем.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          rects: { countertop: rectInfo(segment.rect), module: rectInfo(item.body) },
          expected: `${item.x}…${item.x + item.module.width} см`,
          actual: `${segment.rect.x}…${segment.rect.x + segment.rect.width} см`,
        }),
      );
    }
    const overhangMm = kitchenCountertopOverhangMm(
      item.module.depth,
      layout.config.facadeThickness,
    );
    if (overhangMm < layout.minCountertopOverhangCm * 10 - 0.01) {
      errors.push(
        issue(ctx, "COUNTERTOP_OVERHANG", "error", "Недостаточный выступ столешницы перед фасадом.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          expected: `≥ ${layout.minCountertopOverhangCm * 10} мм`,
          actual: `${overhangMm.toFixed(1)} мм`,
          magnitudeCm: (layout.minCountertopOverhangCm * 10 - overhangMm) / 10,
        }),
      );
    }
  }
}

function checkPlinth(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
): void {
  if (!layout.config.plinth) return;
  const height = layout.config.plinthHeight;
  if (
    height < KITCHEN_LIMITS.minPlinthHeight ||
    height > KITCHEN_LIMITS.maxPlinthHeight
  ) {
    errors.push(
      issue(ctx, "PLINTH_HEIGHT", "error", "Высота цоколя вне допустимого диапазона.", {
        expected: `${KITCHEN_LIMITS.minPlinthHeight}–${KITCHEN_LIMITS.maxPlinthHeight} см`,
        actual: `${height} см`,
        magnitudeCm: Math.max(
          KITCHEN_LIMITS.minPlinthHeight - height,
          height - KITCHEN_LIMITS.maxPlinthHeight,
        ),
      }),
    );
  }
  if (layout.plinth.length !== layout.floor.length) {
    errors.push(
      issue(ctx, "PLINTH_SEGMENTS", "error", "Цоколь отсутствует у части модулей.", {
        objectIds: layout.floor.map((item) => item.module.id),
        expected: `${layout.floor.length} сегментов`,
        actual: `${layout.plinth.length}`,
      }),
    );
  }
  const minBody = Math.min(
    ...layout.floor.filter((item) => !item.tall).map((item) => item.body.height),
    Infinity,
  );
  if (Number.isFinite(minBody) && height >= minBody) {
    errors.push(
      issue(ctx, "PLINTH_OVER_BODY", "error", "Цоколь выше корпуса нижнего модуля.", {
        expected: `цоколь < ${minBody} см`,
        actual: `${height} см`,
      }),
    );
  }
}

function checkSupports(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
  warnings: QaIssue[],
): void {
  const configuredMaxSpan = layout.config.supports?.maxSpanCm;
  for (const item of layout.floor) {
    const support = item.supports;
    if (!support) continue;
    if (support.excluded) continue;
    /*
     * У пеналов/техники и «варочная + духовка» действует усиленная система
     * со своим maxSpan. Глобальный config.supports задаёт базовую систему:
     * берём минимум, чтобы пользовательское значение не ослабляло паспортное.
     */
    const systemMaxSpan = findSupportSystem(support.systemId).maxSpanCm;
    const maxSpan =
      configuredMaxSpan !== undefined && configuredMaxSpan > 0
        ? Math.min(configuredMaxSpan, systemMaxSpan)
        : systemMaxSpan;
    if (support.positionsCm.length === 0) {
      errors.push(
        issue(ctx, "SUPPORT_MISSING", "error", "У модуля нет мебельных опор.", {
          moduleId: item.module.id,
          objectIds: [item.module.id],
          expected: "≥ 2 опоры",
          actual: "0",
        }),
      );
      continue;
    }
    for (const positionX of support.positionsCm) {
      if (positionX < -QA_EPS_CM || positionX > item.module.width + QA_EPS_CM) {
        errors.push(
          issue(ctx, "SUPPORT_OUT_OF_MODULE", "error", "Опора выходит за габарит модуля.", {
            moduleId: item.module.id,
            objectIds: [item.module.id],
            expected: `x ∈ [0, ${item.module.width}] см`,
            actual: `x = ${positionX}`,
            magnitudeCm: Math.max(-positionX, positionX - item.module.width),
          }),
        );
      }
    }
    const sorted = [...support.positionsCm].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i += 1) {
      const span = sorted[i] - sorted[i - 1];
      if (maxSpan > 0 && span > maxSpan + 0.01) {
        errors.push(
          issue(ctx, "SUPPORT_SPAN", "error", "Пролёт между опорами больше допустимого.", {
            moduleId: item.module.id,
            objectIds: [item.module.id],
            expected: `≤ ${maxSpan} см`,
            actual: `${span.toFixed(2)} см`,
            magnitudeCm: span - maxSpan,
          }),
        );
      }
    }
  }
  if (layout.floor.length > 0 && layout.legs.length === 0) {
    warnings.push(
      issue(ctx, "SUPPORTS_GLOBAL", "warning", "В ряду нет мебельных опор (все модули с собственной опорой).", {
        expected: "опоры есть или все модули на собственных опорах",
        actual: `${layout.legs.length}`,
      }),
    );
  }
}

function checkLighting(
  ctx: CheckContext,
  layout: QaKitchenLayout,
  errors: QaIssue[],
): void {
  const enabled = layout.config.underCabinetLighting;
  if (!enabled) {
    if (layout.lighting !== null) {
      errors.push(
        issue(ctx, "LIGHTING_UNEXPECTED", "error", "Подсветка построена при выключенной опции.", {
          expected: "нет подсветки",
          actual: "есть",
        }),
      );
    }
    return;
  }
  if (!layout.lighting) {
    errors.push(
      issue(ctx, "LIGHTING_MISSING", "error", "Подсветка включена, но контур не построен.", {
        expected: "контур по верхнему ряду",
        actual: "нет",
      }),
    );
    return;
  }
  if (!(layout.lighting.width > 0) || !Number.isFinite(layout.lighting.width)) {
    errors.push(
      issue(ctx, "LIGHTING_LENGTH", "error", "Длина подсветки некорректна.", {
        expected: "> 0 см",
        actual: `${layout.lighting.width}`,
      }),
    );
  }
}

/**
 * Полная проверка одной конфигурации кухни.
 * Возвращает структурированные issues и число проверенных пар.
 */
export function checkKitchenLayout(
  layout: QaKitchenLayout,
  ctx: CheckContext,
): CheckOutcome {
  const errors: QaIssue[] = [];
  const warnings: QaIssue[] = [];
  let intersections = 0;

  checkFinite(ctx, layout, errors);
  intersections += checkRow(ctx, layout.floor, errors);
  intersections += checkRow(ctx, layout.upper, errors);
  checkHeights(ctx, layout, errors, warnings);

  for (const item of [...layout.floor, ...layout.upper]) {
    intersections += checkFacades(ctx, item, errors);
    intersections += checkSink(ctx, item, errors);
  }
  checkCountertop(ctx, layout, errors);
  checkPlinth(ctx, layout, errors);
  checkSupports(ctx, layout, errors, warnings);
  checkLighting(ctx, layout, errors);

  // Общая столешница против пеналов: пенал прерывает столешницу.
  for (const segment of layout.countertop) {
    for (const tall of layout.floor.filter((item) => item.tall)) {
      intersections += 1;
      const overlap = spanOverlap(
        segment.rect.x,
        segment.rect.width,
        tall.x,
        tall.module.width,
      );
      if (overlap > 0) {
        errors.push(
          issue(ctx, "COUNTERTOP_OVER_TALL", "error", "Столешница заходит на пенал/технику.", {
            objectIds: [segment.moduleId, tall.module.id],
            expected: "столешница прерывается у пенала",
            actual: `наложение ${overlap.toFixed(2)} см`,
            magnitudeCm: overlap,
          }),
        );
      }
    }
  }

  return { issues: [...errors, ...warnings], intersections };
}
