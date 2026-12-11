import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenScene } from "./KitchenScene";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";

/** SSR-рендер фронтальной схемы с угловым модулем (регресс прямых модулей). */
describe("KitchenScene — фасад с Г-модулем", () => {
  it("рендерится без исключений и NaN", () => {
    const config = {
      ...defaultKitchen(),
      modules: [
        makeKitchenModule("corner", { id: "c1", width: 90 }),
        makeKitchenModule("base", { id: "m1", width: 60 }),
      ],
    };
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, {
        config,
        selectedId: "c1",
        onSelect: () => {},
      } as never),
    );
    expect(markup).toContain('role="img"');
    expect(markup).not.toContain("NaN");
    // Выделение всего модуля присутствует.
    expect(markup).toContain("module-selection");
  });

  it("пенал с СВЧ: нижний фасад — горизонтальная ручка, без вертикальной", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      handle: "bar",
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "t",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalMicrowave: true,
        }),
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config } as never),
    );
    const handles = [...markup.matchAll(/<line[^>]*stroke="#9a7a4f"[^>]*>/g)].map(
      ([tag]) => {
        const value = (name: string) =>
          Number(tag.match(new RegExp(`${name}="([-\\d.]+)"`))?.[1]);
        return {
          x1: value("x1"),
          x2: value("x2"),
          y1: value("y1"),
          y2: value("y2"),
        };
      },
    );
    expect(handles.length).toBeGreaterThanOrEqual(3);
    for (const handle of handles) {
      expect(Math.abs(handle.y1 - handle.y2)).toBeLessThan(0.01);
    }
  });

  it("пенал с СВЧ: нижняя ручка слева, верхняя — справа", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      handle: "bar",
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("tall", {
          id: "t",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalMicrowave: true,
        }),
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config } as never),
    );
    const groupAt = markup.indexOf('data-module-id="t"');
    const start = markup.lastIndexOf("<g", groupAt);
    let depth = 0;
    let moduleMarkup = "";
    for (const tag of markup.slice(start).matchAll(/<\/?g\b[^>]*>/g)) {
      depth += tag[0].startsWith("</g") ? -1 : 1;
      if (depth === 0) {
        moduleMarkup = markup.slice(start, start + tag.index! + tag[0].length);
        break;
      }
    }
    expect(moduleMarkup).not.toBe("");
    const handles = [...moduleMarkup.matchAll(/<line[^>]*stroke="#9a7a4f"[^>]*>/g)]
      .map(([tag]) => {
        const value = (name: string) =>
          Number(tag.match(new RegExp(`${name}="([-\\d.]+)"`))?.[1]);
        return {
          x1: value("x1"),
          x2: value("x2"),
          y1: value("y1"),
          y2: value("y2"),
        };
      })
      .sort((a, b) => b.y1 - a.y1);
    expect(handles).toHaveLength(2);
    const lower = handles[0];
    const upper = handles[1];
    expect((lower.x1 + lower.x2) / 2).toBeLessThan(
      (upper.x1 + upper.x2) / 2,
    );
  });

  it("ручка блока ящиков не меняет высоту при 2, 3 и 4 ящиках", () => {
    const handlesFor = (count: number) => {
      const config = normalizeKitchen({
        ...defaultKitchen(),
        handle: "bar",
        underCabinetLighting: false,
        promoCode: "",
        sidePanels: 0,
        modules: [
          makeKitchenModule("base", {
            id: "b",
            width: 60,
            height: 85,
            depth: 55.8,
          }),
          makeKitchenModule("drawers", {
            id: "d",
            width: 60,
            height: 85,
            depth: 55.8,
            drawers: count,
          }),
        ],
      });
      const markup = renderToStaticMarkup(
        createElement(KitchenScene, { config } as never),
      );
      const handles = [
        ...markup.matchAll(/<line[^>]*stroke="#9a7a4f"[^>]*>/g),
      ].map(([tag]) => {
        const value = (name: string) =>
          Number(tag.match(new RegExp(`${name}="([-\\d.]+)"`))?.[1]);
        return { x1: value("x1"), y1: value("y1") };
      });
      const base = handles.reduce((left, item) =>
        item.x1 < left.x1 ? item : left,
      );
      const topDrawer = handles
        .filter((item) => item !== base)
        .reduce((top, item) => (item.y1 < top.y1 ? item : top));
      return { base: base.y1, top: topDrawer.y1 };
    };
    const states = [2, 3, 4].map(handlesFor);
    for (const state of states) {
      expect(state.top).toBeCloseTo(state.base, 5);
    }
    expect(states[0].top).toBeCloseTo(states[2].top, 5);
    expect(states[1].top).toBeCloseTo(states[2].top, 5);
  });

  it("рисует шов на стыке верхнего шкафа и пенала", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
        makeKitchenModule("tall", { id: "t", width: 60, height: 220, depth: 55.8 }),
        makeKitchenModule("wall", { id: "w", width: 60, height: 72, depth: 35 }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config } as never),
    );
    expect(markup).toContain('data-seam="upper-tall"');
  });
});

describe("KitchenScene — фасад по стене угловой кухни", () => {
  const cornerKitchen = () =>
    normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("corner", { id: "c1", width: 90, cornerSide: 90 }),
        makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
        makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
        makeKitchenModule("wallCorner", { id: "wc1", width: 90, cornerSide: 90, height: 72, depth: 35 }),
        makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
        makeKitchenModule("wall", { id: "ws1", width: 50, height: 72, depth: 35, row: "side" }),
      ],
    });

  const render = (wall: "main" | "side") =>
    renderToStaticMarkup(
      createElement(KitchenScene, {
        config: cornerKitchen(),
        wall,
        selectedId: "c1",
        onSelect: () => {},
      } as never),
    );

  it("основная стена: только её модули, угол — видимая половина", () => {
    const markup = render("main");
    expect(markup).toContain('data-module-id="c1"');
    expect(markup).toContain('data-module-id="m1"');
    expect(markup).toContain('data-module-id="w1"');
    expect(markup).not.toContain('data-module-id="s1"');
    expect(markup).not.toContain('data-module-id="ws1"');
    // A − ts = 90 − 55.8; у верхнего угла — 90 − 35.
    expect(markup).toContain("Угловой модуль, ширина 34.2 см");
    expect(markup).toContain("Угловой верхний модуль, ширина 34.2 см");
    expect(markup).not.toContain("NaN");
  });

  it("ответвление: другая стена и её модули от угла", () => {
    const markup = render("side");
    expect(markup).toContain('data-module-id="c1"');
    expect(markup).toContain('data-module-id="s1"');
    expect(markup).toContain('data-module-id="ws1"');
    expect(markup).not.toContain('data-module-id="m1"');
    expect(markup).not.toContain('data-module-id="w1"');
    expect(markup).toContain("Угловой модуль, ширина 34.2 см");
    expect(markup).toContain("Угловой верхний модуль, ширина 34.2 см");
    expect(markup).not.toContain("NaN");
  });

  it("несимметричный угол: на стене A другая половина, чем на стене B", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("corner", { id: "c1", width: 90, cornerSide: 140 }),
        makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
        makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
      ],
    });
    const renderWall = (wall: "main" | "side") =>
      renderToStaticMarkup(
        createElement(KitchenScene, {
          config,
          wall,
          selectedId: "c1",
          onSelect: () => {},
        } as never),
      );
    expect(renderWall("main")).toContain("Угловой модуль, ширина 34.2 см");
    expect(renderWall("side")).toContain("Угловой модуль, ширина 84.2 см");
    expect(renderWall("side")).not.toContain('data-module-id="m1"');
  });

  it("зеркальный вид: угол справа, модули и ширины сохраняются", () => {
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, {
        config: cornerKitchen(),
        wall: "main",
        mirror: true,
        selectedId: "c1",
        onSelect: () => {},
      } as never),
    );
    expect(markup).toContain('data-module-id="c1"');
    expect(markup).toContain('data-module-id="m1"');
    expect(markup).toContain("Угловой модуль, ширина 34.2 см");
    expect(markup).not.toContain("NaN");
  });

  it("прямая кухня не режется и не меняет ширины", () => {
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, {
        config: normalizeKitchen({
          ...defaultKitchen(),
          underCabinetLighting: false,
          promoCode: "",
          sidePanels: 0,
          modules: [
            makeKitchenModule("base", { id: "a", width: 60, height: 85, depth: 55.8 }),
            makeKitchenModule("base", { id: "b", width: 40, height: 85, depth: 55.8 }),
          ],
        }),
        wall: "side",
        onSelect: () => {},
      } as never),
    );
    expect(markup).toContain('data-module-id="a"');
    expect(markup).toContain('data-module-id="b"');
    expect(markup).toContain("ширина 60 см");
    expect(markup).toContain("ширина 40 см");
  });

  it("встроенная техника и мусорный модуль рендерятся", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("base", { id: "b", width: 60, height: 85 }),
        makeKitchenModule("dishwasher", { id: "dw", width: 60 }),
        makeKitchenModule("waste", { id: "trash", width: 45, wasteBins: 2 }),
        makeKitchenModule("wall", { id: "w", width: 60, height: 72, depth: 35 }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config, showInterior: true } as never),
    );
    expect(markup).toContain('data-module-id="dw"');
    expect(markup).toContain('data-module-id="trash"');
    expect(markup.match(/fill="#8b8b8b"/g)).toHaveLength(2);
    expect(markup).not.toContain("NaN");
  });

  it("ручка ПММ с bar стоит по центру фасада", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      handle: "bar",
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [makeKitchenModule("dishwasher", { id: "dw", width: 60 })],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config } as never),
    );
    const bar = markup.match(/<line[^>]*stroke="#9a7a4f"[^>]*>/)?.[0];
    expect(bar).toBeTruthy();
    const x1 = Number(bar!.match(/x1="([\d.]+)"/)?.[1]);
    const x2 = Number(bar!.match(/x2="([\d.]+)"/)?.[1]);
    // MARGIN 60 + половина фасада 60/2 = 90 см.
    expect((x1 + x2) / 2).toBeCloseTo(90, 1);
  });

  it("антресоль рендерится над верхним шкафом", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("base", { id: "b", width: 60, height: 85 }),
        makeKitchenModule("wall", {
          id: "w",
          width: 60,
          height: 72,
          depth: 35,
          mezzanine: { depth: 50, shelves: 1 },
        }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenScene, { config } as never),
    );
    expect(markup).toContain('data-mezzanine="w"');
    expect(markup).not.toContain("NaN");
  });
});
