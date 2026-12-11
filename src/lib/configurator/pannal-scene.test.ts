import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenScene } from "@/components/configurator/KitchenScene";
import { defaultKitchen, makeKitchenModule } from "./defaults";
import type { KitchenConfig, KitchenModule } from "./types";

function configWith(modules: KitchenModule[]): KitchenConfig {
  return { ...defaultKitchen(), handle: "profile", modules };
}

const pannal = () =>
  makeKitchenModule("tall", {
    id: "m-fridge",
    width: 60,
    height: 230,
    shelves: 2,
    fridge: true,
  });
const base = () =>
  makeKitchenModule("base", { id: "m-base", width: 60, height: 85 });

function render(config: KitchenConfig): string {
  return renderToStaticMarkup(
    React.createElement(KitchenScene, { config, showDimensions: true }),
  );
}

describe("встроенный холодильник: полностью за фасадом пенала", () => {
  it("не рисует отдельный фасад/ручки холодильника ни слева, ни справа", () => {
    const left = render(configWith([pannal(), base()]));
    const right = render(configWith([base(), pannal()]));
    // Старые врезные профили холодильника: x1=116 (слева) и x1=124 (справа).
    expect(left).not.toContain('x1="116"');
    expect(right).not.toContain('x1="124"');
    // Обычный фасад пенала остаётся.
    expect(left).toContain("Пенал");
    expect(right).toContain("Пенал");
  });
});
