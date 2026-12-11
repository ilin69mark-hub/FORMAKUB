import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenScene } from "@/components/configurator/KitchenScene";

import { defaultKitchen, makeKitchenModule } from "./defaults";
import {
  moduleHandle,
  modulePushToOpen,
  ovenDrawerHandle,
  ovenDrawerPushToOpen,
} from "./hardware";
import { calculateKitchenPrice } from "./pricing";
import type { KitchenConfig, KitchenModule } from "./types";

function withModule(module: KitchenModule): KitchenConfig {
  return {
    ...defaultKitchen(),
    handle: "bar",
    pushToOpen: false,
    modules: [module],
  };
}

function fittings(config: KitchenConfig): number {
  return (
    calculateKitchenPrice(config).lines.find(
      (line) => line.label === "Фурнитура",
    )?.amount ?? 0
  );
}

function scene(config: KitchenConfig): string {
  return renderToStaticMarkup(
    React.createElement(KitchenScene, { config, showDimensions: false }),
  );
}

describe("push-to-open на модуль", () => {
  it("флаг модуля переопределяет глобальный, ручка исчезает", () => {
    expect(modulePushToOpen({ pushToOpen: false }, { pushToOpen: true })).toBe(true);
    expect(modulePushToOpen({ pushToOpen: true }, { pushToOpen: false })).toBe(false);
    expect(modulePushToOpen({ pushToOpen: true }, {})).toBe(true);

    expect(moduleHandle({ pushToOpen: false, handle: "bar" }, { pushToOpen: true })).toBe("none");
    expect(moduleHandle({ pushToOpen: true, handle: "bar" }, { pushToOpen: false })).toBe("bar");
    expect(moduleHandle({ pushToOpen: false, handle: "bar" }, {})).toBe("bar");
  });

  it("дверной модуль: push-to-open вместо ручки", () => {
    const plain = withModule(
      makeKitchenModule("base", { id: "b", width: 60, shelves: 0 }),
    );
    const pushed = withModule(
      makeKitchenModule("base", {
        id: "b",
        width: 60,
        shelves: 0,
        pushToOpen: true,
      }),
    );
    /* push 1 350 − ручка bar 780 = 570 за одну створку. */
    expect(fittings(pushed) - fittings(plain)).toBe(570);
  });

  it("сцена: у push-to-open модуля ручка не рисуется", () => {
    const plain = scene(
      withModule(makeKitchenModule("base", { id: "b", width: 60, shelves: 0 })),
    );
    const pushed = scene(
      withModule(
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          shelves: 0,
          pushToOpen: true,
        }),
      ),
    );
    expect(plain).toContain('stroke="#9a7a4f"');
    expect(pushed).not.toContain('stroke="#9a7a4f"');
  });

  it("ящик под духовкой: отдельный push-to-open", () => {
    const plain = withModule(
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenFill: "drawer",
        shelves: 0,
        drawers: 0,
      }),
    );
    const pushed = withModule(
      makeKitchenModule("hobOven", {
        id: "ho",
        hobOvenFill: "drawer",
        shelves: 0,
        drawers: 0,
        ovenDrawerPushToOpen: true,
      }),
    );
    expect(
      ovenDrawerPushToOpen({ pushToOpen: false }, { ovenDrawerPushToOpen: true }),
    ).toBe(true);
    expect(
      ovenDrawerPushToOpen({ pushToOpen: true }, { ovenDrawerPushToOpen: false }),
    ).toBe(false);
    expect(
      ovenDrawerHandle({ pushToOpen: true, handle: "bar" }, { ovenDrawerPushToOpen: false }),
    ).toBe("bar");

    /* push 1 350 − ручка bar 780 = 570, отдельно от модуля. */
    expect(fittings(pushed) - fittings(plain)).toBe(570);
  });

  it("ящики: push-to-open на каждый фронт вместо ручки", () => {
    const plain = withModule(
      makeKitchenModule("drawers", { id: "d", width: 60, drawers: 3 }),
    );
    const pushed = withModule(
      makeKitchenModule("drawers", {
        id: "d",
        width: 60,
        drawers: 3,
        pushToOpen: true,
      }),
    );
    /* 3 × (1 350 − 780) = 1 710. */
    expect(fittings(pushed) - fittings(plain)).toBe(1710);
  });
});
