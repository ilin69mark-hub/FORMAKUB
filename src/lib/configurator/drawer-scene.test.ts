import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenScene } from "@/components/configurator/KitchenScene";
import { defaultKitchen, makeKitchenModule } from "./defaults";
import type { KitchenModule } from "./types";

function render(modules: KitchenModule[], showInterior = true): string {
  return renderToStaticMarkup(
    React.createElement(KitchenScene, {
      config: { ...defaultKitchen(), modules },
      showInterior,
      showDimensions: false,
    }),
  );
}

describe("2D: внутреннее наполнение ящиков", () => {
  it("блок ящиков: пунктирные короба и направляющие", () => {
    const html = render([
      makeKitchenModule("drawers", { id: "d", width: 60, drawers: 3 }),
    ]);
    expect(html).toContain('stroke-dasharray="1.5 1.1"');
    expect(html.match(/stroke-dasharray="1\.2 1"/g)).toHaveLength(6);
    /* 13 мм зазор на направляющую с каждой стороны. */
    expect(html).toContain('x="61.3"');
    /* Три короба — три пунктирных контура. */
    expect(html.match(/stroke-dasharray="1\.5 1\.1"/g)).toHaveLength(3);
    const boxes = [
      ...html.matchAll(
        /<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*stroke-dasharray="1\.5 1\.1"/g,
      ),
    ].map((match) => ({
      x: Number(match[1]),
      y: Number(match[2]),
      height: Number(match[4]),
    }));
    /* Между коробами 20 мм. */
    expect(boxes[1].y - (boxes[0].y + boxes[0].height)).toBeCloseTo(2, 5);
    expect(boxes[2].y - (boxes[1].y + boxes[1].height)).toBeCloseTo(2, 5);
  });

  it("пенал: ящик под духовкой в нижней части обозначен", () => {
    const html = render([
      makeKitchenModule("tall", {
        id: "p",
        width: 60,
        height: 230,
        shelves: 1,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalLowerFill: "drawer",
      }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, shelves: 0 }),
    ]);
    expect(html.match(/stroke-dasharray="1\.5 1\.1"/g)).toHaveLength(1);
    expect(html).toContain('stroke-dasharray="1.2 1"');
  });

  it("верхний шкаф: блок сушилки обозначен как коммуникации", () => {
    const rack = render([
      makeKitchenModule("wall", {
        id: "w",
        width: 60,
        height: 72,
        upperFill: "dishRack",
      }),
    ]);
    expect(rack).toContain("Сушилка");
    expect(rack).toContain("Тарелки");
    expect(rack).toContain("Кружки");
    expect(rack).toContain('stroke-dasharray="1.6 1.2"');
    expect(rack).not.toContain("<ellipse");

    const withShelves = render([
      makeKitchenModule("wall", {
        id: "w",
        width: 60,
        height: 100,
        shelves: 2,
        upperFill: "dishRack",
      }),
    ]);
    expect(withShelves.match(/stroke-width="1.1"/g)).toHaveLength(2);
  });

  it("верхний шкаф с вытяжкой: зона «Вытяжка» в наполнении", () => {
    const html = render([
      makeKitchenModule("wall", {
        id: "h",
        width: 60,
        height: 72,
        builtInHood: true,
      }),
    ]);
    expect(html).toContain("Вытяжка");
    expect(html).toContain('stroke-dasharray="1.6 1.2"');

  });

  it("мойка: ящики секции — короба без фасадов", () => {
    const html = render([
      makeKitchenModule("sink", {
        id: "s",
        width: 100,
        shelves: 0,
        sinkStorage: [{ shelves: 0, drawers: 2 }],
      }),
      makeKitchenModule("base", { id: "b", width: 60, height: 85, shelves: 0 }),
    ]);
    expect(html.match(/stroke-dasharray="1\.5 1\.1"/g)).toHaveLength(2);
    expect(html).not.toContain('fill="url(#_R_0_-facade)"');
  });

  it("«Плита + духовка»: ящик под духовкой обозначен, глухой фасад — нет", () => {
    const drawer = render([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenFill: "drawer",
        shelves: 0,
        drawers: 0,
      }),
    ]);
    expect(drawer.match(/stroke-dasharray="1\.5 1\.1"/g)).toHaveLength(1);

    const blank = render([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenFill: "blank",
        shelves: 0,
        drawers: 0,
      }),
    ]);
    expect(blank.match(/stroke-dasharray="1\.5 1\.1"/g)).toBeNull();
  });

  it("«Плита + духовка» без духовки: ящики видны в наполнении", () => {
    const html = render([
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenOven: false,
        drawers: 2,
        shelves: 0,
      }),
    ]);
    expect(html.match(/stroke-dasharray="1\.5 1\.1"/g)).toHaveLength(2);
  });
});
