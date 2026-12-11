import { it } from "vitest";

import { defaultKitchen, normalizeKitchen } from "@/lib/configurator/defaults";
import { validateConfig } from "@/lib/configurator/validation";

it("debug kitchen validation", () => {
  const config = { ...defaultKitchen() } as Record<string, unknown>;
  delete config.version;
  const normalized = normalizeKitchen(config as never);
  console.log(
    "MODULES",
    JSON.stringify(
      normalized.modules.map((module) => ({
        id: module.id,
        type: module.type,
        width: module.width,
        drawers: module.drawers,
        hobOvenOven: module.hobOvenOven,
      })),
    ),
  );
  console.log("ISSUES", JSON.stringify(validateConfig(normalized)));
});
