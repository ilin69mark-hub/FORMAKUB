import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";
import type { KitchenConfig, KitchenModule } from "@/lib/configurator/types";

import { KitchenAxonometric } from "./KitchenAxonometric";
import { AX_DEFAULT_PERSPECTIVE, buildAxonometricScene } from "@/lib/configurator/axonometric";

function kitchen(modules: KitchenModule[], orientation?: 0 | 90 | 180 | 270): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    ...(orientation !== undefined ? { orientation } : {}),
  });
}

const modules = () => [
  makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
  makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
  makeKitchenModule("base", { id: "s1", width: 50, height: 85, depth: 55.8, row: "side" }),
  makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
];

function render(
  config: KitchenConfig,
  extra: Record<string, unknown> = {},
): string {
  return renderToStaticMarkup(
    createElement(KitchenAxonometric, {
      config,
      onSelect: () => {},
      ...extra,
    } as never),
  );
}

describe("KitchenAxonometric — SSR-разметка", () => {
  it("обе стороны и все модули присутствуют один раз", () => {
    const markup = render(kitchen(modules()));
    expect(markup).toContain("Схема кухни: обе стороны");
    expect(markup).not.toContain("NaN");
    for (const id of ["c1", "m1", "s1", "w1"]) {
      const occurrences = markup.split(`data-module-id="${id}"`).length - 1;
      expect(occurrences, id).toBe(1);
    }
    // Угловой модуль: одна L-геометрия, два фасада.
    expect(markup).toContain("polygon");
  });

  it("выделение углового модуля — весь L-контур (6 вершин)", () => {
    const markup = render(kitchen(modules()), { selectedId: "c1" });
    expect(markup).toContain("module-selection");
    // SelectionOutline для контура заливает реальный L-полигон (6 вершин).
    const selection = markup.match(/d="([^"]+)" fill="#b87849"/)?.[1];
    expect(selection).toBeTruthy();
    expect(selection!.trim().startsWith("M ")).toBe(true);
    expect(
      selection!.trim().replace(/^M\s+/, "").replace(/\s*Z$/, "").split(/\s+/).length,
    ).toBe(12);
  });

  it("ракурс меняет viewBox, но не ломает геометрию", () => {
    const narrow = render(kitchen(modules()), { view: { azimuthDeg: 20 } });
    const wide = render(kitchen(modules()), { view: { azimuthDeg: 70 } });
    const viewBox = (markup: string) => markup.match(/viewBox="([^"]+)"/)?.[1];
    expect(viewBox(narrow)).toBeTruthy();
    expect(viewBox(wide)).toBeTruthy();
    expect(viewBox(narrow)).not.toBe(viewBox(wide));
    expect(narrow).not.toContain("NaN");
    expect(wide).not.toContain("NaN");
  });

  it("ошибки модулей подсвечиваются", () => {
    const markup = render(kitchen(modules()), { invalidIds: ["m1"] });
    expect(markup).toContain("#dc2626");
  });

  it("подписи размеров обеих сторон присутствуют", () => {
    const markup = render(kitchen(modules()));
    expect(markup).toContain("150 см");
    expect(markup).toContain("140 см");
  });

  it("ориентации 0/90/180/270 не дают NaN и сохраняют модули", () => {
    for (const orientation of [0, 90, 180, 270] as const) {
      const markup = render(kitchen(modules(), orientation));
      expect(markup).not.toContain("NaN");
      for (const id of ["c1", "m1", "s1", "w1"]) {
        expect(markup.split(`data-module-id="${id}"`).length - 1, id).toBe(1);
      }
    }
  });
});

describe("KitchenAxonometric — перспектива на уровне глаз", () => {
  it("по умолчанию рисует перспективу с камерой 165 см и обе стороны", () => {
    const markup = renderToStaticMarkup(
      createElement(KitchenAxonometric, {
        config: kitchen(modules()),
        onSelect: () => {},
      } as never),
    );
    expect(markup).toContain("перспектива на уровне глаз");
    expect(markup).toContain("165");
    expect(markup).not.toContain("NaN");
    for (const id of ["c1", "m1", "s1", "w1"]) {
      expect(markup.split(`data-module-id="${id}"`).length - 1, id).toBe(1);
    }
  });

  it("высота камеры и азимут меняют разметку без ошибок", () => {
    const low = render(kitchen(modules()), {
      view: { ...AX_DEFAULT_PERSPECTIVE, cameraHeightCm: 145, azimuthDeg: 25 },
    });
    const high = render(kitchen(modules()), {
      view: { ...AX_DEFAULT_PERSPECTIVE, cameraHeightCm: 185, azimuthDeg: 60 },
    });
    const viewBox = (markup: string) => markup.match(/viewBox="([^"]+)"/)?.[1];
    expect(viewBox(low)).not.toBe(viewBox(high));
    expect(low).not.toContain("NaN");
    expect(high).not.toContain("NaN");
  });

  it("выделение угла в перспективе — тот же L-контур (6 вершин)", () => {
    const markup = render(kitchen(modules()), {
      view: AX_DEFAULT_PERSPECTIVE,
      selectedId: "c1",
    });
    expect(markup).toContain("module-selection");
    const selection = markup.match(/d="([^"]+)" fill="#b87849"/)?.[1];
    expect(selection).toBeTruthy();
    expect(
      selection!.trim().replace(/^M\s+/, "").replace(/\s*Z$/, "").split(/\s+/).length,
    ).toBe(12);
  });
});

describe("cadr", () => {
  it("кухня центрирована в кадре независимо от выноса размеров", () => {
    const config = kitchen(modules());
    const built = buildAxonometricScene(config, AX_DEFAULT_PERSPECTIVE);
    const markup = renderToStaticMarkup(
      createElement(KitchenAxonometric, {
        config,
        onSelect: () => {},
        view: AX_DEFAULT_PERSPECTIVE,
      } as never),
    );
    const raw = markup.match(/viewBox="([^"]+)"/)?.[1];
    expect(raw).toBeTruthy();
    const [x, y, width, height] = raw!.split(/\s+/).map(Number);
    expect(x + width / 2).toBeCloseTo(
      (built.geometryBBox.x0 + built.geometryBBox.x1) / 2,
      4,
    );
    expect(y + height / 2).toBeCloseTo(
      (built.geometryBBox.y0 + built.geometryBBox.y1) / 2,
      4,
    );
  });
});
