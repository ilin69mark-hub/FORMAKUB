/**
 * Геометрическая модель кухни для QA.
 *
 * Не содержит собственных формул геометрии: все размеры и положения берутся
 * из production-функций калькулятора (kitchenFacadeField, facadeStack,
 * sinkLayout, sinkGeometry, computeSupports, kitchenLowerTotalHeightCm).
 * QA только раскладывает модули в ряд так же,
 * как это делает KitchenScene (последовательная сумма ширин).
 */

import { KITCHEN_LIMITS } from "@/content/catalog";
import { kitchenFloorModules, kitchenUpperModules } from "@/lib/configurator/display";
import {
  FACADE_DRAWER_GAP_CM,
  facadeStack,
  kitchenFacadeField,
  type FacadeGeometry,
} from "@/lib/configurator/facade-geometry";
import {
  kitchenLowerTotalHeightCm,
  KITCHEN_MIN_COUNTERTOP_OVERHANG_MM,
} from "@/lib/configurator/geometry";
import {
  sinkGeometry,
  sinkLayout,
  sinkRowContext,
  type SinkGeometry,
  type SinkLayout,
} from "@/lib/configurator/sink";
import { computeSupports, type SupportPlan } from "@/lib/configurator/supports";
import type { KitchenConfig, KitchenModule } from "@/lib/configurator/types";

export interface QaRect {
  x: number;
  /** Нижняя граница от пола, см. */
  y: number;
  width: number;
  height: number;
}

export interface QaFacadePanel extends QaRect {
  index: number;
}

export interface QaModuleGeometry {
  module: KitchenModule;
  type: KitchenModule["type"];
  x: number;
  /** Верх корпуса от пола, см. */
  top: number;
  body: QaRect;
  plinthHeightCm: number;
  tall: boolean;
  facade: FacadeGeometry;
  /** Панели фасада в абсолютных координатах модуля (x — от левого края модуля). */
  facadePanels: QaFacadePanel[];
  /** Фронты ящиков (модуль «drawers»): стопка по production-правилу. */
  drawerPanels: QaFacadePanel[];
  sink?: { layout: SinkLayout; geometry: SinkGeometry };
  supports?: {
    excluded: boolean;
    positionsCm: number[];
    legs: number;
    systemId: SupportPlan["modules"][number]["systemId"];
  };
}

export interface QaKitchenLayout {
  config: KitchenConfig;
  floor: QaModuleGeometry[];
  upper: QaModuleGeometry[];
  /** Сегменты столешницы (по модулям нижнего ряда, кроме tall/oven). */
  countertop: { moduleId: string; rect: QaRect }[];
  countertopHeightCm: number;
  /** Сегменты цоколя (по модулям, если цоколь выбран). */
  plinth: { moduleId: string; rect: QaRect }[];
  supports: SupportPlan;
  legs: { moduleId: string; x: number; y: number }[];
  lighting: { x: number; width: number; height: number } | null;
  totalWidthCm: number;
  lowerHeightCm: number;
  /** Минимальный выступ столешницы перед фасадом по production-правилу, см. */
  minCountertopOverhangCm: number;
}

export function buildKitchenLayout(config: KitchenConfig): QaKitchenLayout {
  const floorModules = kitchenFloorModules(config);
  const upperModules = kitchenUpperModules(config);
  const plinthHeightCm = config.plinth ? config.plinthHeight : 0;
  const countertopHeightCm = Math.max(0.4, config.countertopThickness / 10);
  const supports = computeSupports(config);

  const place = (
    modules: KitchenModule[],
  ): QaModuleGeometry[] => {
    let cursor = 0;
    return modules.map((module, index) => {
      const tall = module.type === "tall" || module.type === "oven";
      const x = cursor;
      cursor += module.width;
      const bodyHeight = tall ? module.height - plinthHeightCm : module.height;
      const bodyBottom = tall ? plinthHeightCm : plinthHeightCm;
      const top = bodyBottom + bodyHeight;
      const facade = kitchenFacadeField({
        widthCm: module.width,
        heightCm: module.height,
        type: module.type,
        rowStart: index === 0,
        rowEnd: index === modules.length - 1,
        plinthHeightCm,
      });
      const facadePanels: QaFacadePanel[] = facade.panels.map((panel, panelIndex) => ({
        index: panelIndex,
        x: panel.xCm,
        y: top - panel.yCm - panel.heightCm,
        width: panel.widthCm,
        height: panel.heightCm,
      }));
      let drawerPanels: QaFacadePanel[] = [];
      if (module.type === "drawers") {
        drawerPanels = facadeStack({
          widthCm: facade.fieldWidthCm,
          heightCm: facade.fieldHeightCm,
          topGapCm: 0,
          bottomGapCm: 0,
          gapCm: FACADE_DRAWER_GAP_CM,
          count: module.drawers,
        }).panels.map((panel, panelIndex) => ({
          index: panelIndex,
          x: facade.leftGapCm + panel.xCm,
          y: top - facade.panels[0].yCm - panel.yCm - panel.heightCm,
          width: panel.widthCm,
          height: panel.heightCm,
        }));
      }
      const sink =
        module.type === "sink"
          ? {
              layout: sinkLayout(
                module,
                { left: facade.leftGapCm, right: facade.rightGapCm },
                sinkRowContext(config.modules, module.id),
              ),
              geometry: sinkGeometry(module, sinkRowContext(config.modules, module.id)),
            }
          : undefined;
      const support = supports.modules.find((item) => item.moduleId === module.id);
      return {
        module,
        type: module.type,
        x,
        top,
        plinthHeightCm,
        tall,
        body: {
          x,
          y: bodyBottom,
          width: module.width,
          height: bodyHeight,
        },
        facade,
        facadePanels,
        drawerPanels,
        ...(sink ? { sink } : {}),
        ...(support
          ? {
              supports: {
                excluded: support.excluded,
                positionsCm: support.positions.map((position) => position.x),
                legs: support.legs,
                systemId: support.systemId,
              },
            }
          : {}),
      } satisfies QaModuleGeometry;
    });
  };

  const floor = place(floorModules);
  const upper = place(upperModules);

  const countertop = floor
    .filter((item) => !item.tall)
    .map((item) => ({
      moduleId: item.module.id,
      rect: {
        x: item.x,
        y: item.plinthHeightCm + item.body.height,
        width: item.module.width,
        height: countertopHeightCm,
      },
    }));

  const plinth = config.plinth
    ? floor.map((item) => ({
        moduleId: item.module.id,
        rect: {
          x: item.x,
          y: 0,
          width: item.module.width,
          height: item.plinthHeightCm,
        },
      }))
    : [];

  const legs = floor.flatMap((item) => {
    const support = item.supports;
    if (!support || support.excluded) return [];
    return support.positionsCm.map((positionX) => ({
      moduleId: item.module.id,
      x: item.x + positionX,
      y: 0,
    }));
  });

  const lighting =
    config.underCabinetLighting && upper.length > 0
      ? (() => {
          const first = upper[0];
          const last = upper[upper.length - 1];
          const start = first.x;
          const end = last.x + last.module.width;
          return {
            x: start,
            width: end - start,
            height: KITCHEN_LIMITS.wallGapAboveCountertop,
          };
        })()
      : null;

  const totalWidthCm = floor.reduce((sum, item) => sum + item.module.width, 0);
  const lowerHeightCm = kitchenLowerTotalHeightCm(config);

  return {
    config,
    floor,
    upper,
    countertop,
    countertopHeightCm,
    plinth,
    supports,
    legs,
    lighting,
    totalWidthCm,
    lowerHeightCm,
    minCountertopOverhangCm: KITCHEN_MIN_COUNTERTOP_OVERHANG_MM / 10,
  };
}

