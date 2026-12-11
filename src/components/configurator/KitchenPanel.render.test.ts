import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { KitchenPanel } from "./KitchenPanel";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "@/lib/configurator/defaults";

describe("KitchenPanel — общий переключатель антресоли", () => {
  it("показывает переключатель на всех верхних шкафах", () => {
    const config = normalizeKitchen({
      ...defaultKitchen(),
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
      modules: [
        makeKitchenModule("base", { id: "b", width: 60, height: 85 }),
        makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
        makeKitchenModule("wall", { id: "w2", width: 60, height: 72, depth: 35 }),
      ],
    });
    const markup = renderToStaticMarkup(
      createElement(KitchenPanel, {
        config,
        onChange: () => {},
        selectedId: "w1",
        onSelect: () => {},
      } as never),
    );
    expect(markup).toContain("на всех верхних шкафах");
    expect(markup).toContain("Антресоль этого шкафа");
    expect(markup).not.toContain("NaN");
  });
});
