import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenPlan } from "./KitchenPlan";
import { defaultKitchen, makeKitchenModule } from "@/lib/configurator/defaults";
import type { KitchenConfig, KitchenModule } from "@/lib/configurator/types";

/**
 * SSR-рендер плана: принимаемые критерии видны в разметке — две
 * перпендикулярные стены, единый контур Г-угла, повороты 0/90/180/270,
 * выделение всей геометрии, отсутствие NaN/битых координат.
 */

function kitchen(modules: KitchenModule[], orientation?: 0 | 90 | 180 | 270): KitchenConfig {
  return {
    ...defaultKitchen(),
    modules,
    ...(orientation !== undefined ? { orientation } : {}),
  };
}

function render(config: KitchenConfig, extra: Record<string, unknown> = {}): string {
  return renderToStaticMarkup(
    createElement(KitchenPlan, {
      config,
      onSelect: () => {},
      ...extra,
    } as never),
  );
}

const cornerSet = () => [
  makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
  makeKitchenModule("base", { id: "m1", width: 60, depth: 55.8, row: "main" }),
  makeKitchenModule("base", { id: "s1", width: 50, depth: 55.8, row: "side" }),
];

describe("KitchenPlan — рендер плана (вид сверху)", () => {
  it("две перпендикулярные стены и подпись в aria-label", () => {
    const markup = render(kitchen(cornerSet()));
    expect(markup).toContain('role="img"');
    expect(markup).toContain("план");
    // Стены рисуются линиями с градиентной заливкой (ровно две).
    expect(markup.match(/stroke="url\(/g)).toHaveLength(2);
    expect(markup).toContain('data-module-id="c1"');
    expect(markup).not.toContain("NaN");
  });

  it("Г-модуль — один замкнутый контур из 6 вершин (без двойного контура)", () => {
    const markup = render(kitchen(cornerSet()), { selectedId: "c1" });
    // Контур угла после поворота 0: M 0 0 … Z, одна строка d.
    expect(markup).toContain("M 0 0 L 90 0 L 90 55.8 L 55.8 55.8 L 55.8 90 L 0 90 Z");
    // Выделение идёт по реальному контуру (path), а не по bounding box.
    expect(markup).toContain("module-selection");
    expect(markup).toContain("0 0 90 0 90 55.8 55.8 55.8 55.8 90 0 90 Z");
  });

  it("ориентации 0/90/180/270 меняют разметку, но сохраняют контент", () => {
    const viewboxes = ([0, 90, 180, 270] as const).map((orientation) => {
      const markup = render(kitchen(cornerSet(), orientation));
      expect(markup).not.toContain("NaN");
      // Контур угла в любой ориентации: 6 вершин, внешний угол в (0, 0).
      const cornerPath = markup.match(/d="(M 0 0 L [^"]+ Z)"/)?.[1];
      expect(cornerPath).toBeTruthy();
      expect(cornerPath!.match(/ L /g)).toHaveLength(5);
      return markup.match(/viewBox="([^"]+)"/)?.[1];
    });
    // Поворот меняет габарит: 0/180 и 90/270 дают два разных viewBox.
    expect(new Set(viewboxes).size).toBe(2);
    expect(viewboxes[0]).toBe(viewboxes[2]);
    expect(viewboxes[1]).toBe(viewboxes[3]);
    expect(viewboxes[0]).not.toBe(viewboxes[1]);
  });

  it("прямая кухня без угла рендерится без Г-контура (регресс)", () => {
    const markup = render(
      kitchen([
        makeKitchenModule("base", { id: "a", width: 60 }),
        makeKitchenModule("base", { id: "b", width: 40 }),
      ]),
    );
    expect(markup).toContain("план");
    expect(markup).not.toContain("L 55.8 55.8");
    expect(markup).not.toContain("NaN");
  });

  it("модуль с ошибкой подсвечивается красным контуром", () => {
    const markup = render(kitchen(cornerSet()), { invalidIds: ["c1"] });
    expect(markup).toContain("#dc2626");
  });

  it("антресоль показана отдельным контуром на плане", () => {
    const markup = render(
      kitchen([
        makeKitchenModule("base", { id: "b", width: 60 }),
        makeKitchenModule("wall", {
          id: "w",
          width: 60,
          depth: 35,
          mezzanine: { depth: 50, shelves: 1 },
        }),
      ]),
    );
    expect(markup).toContain('data-mezzanine="w"');
    expect(markup).not.toContain("NaN");
  });
});
