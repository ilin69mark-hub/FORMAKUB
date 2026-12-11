import { describe, expect, it } from "vitest";

import {
  defaultKitchen,
  makeKitchenModule,
  normalizeKitchen,
} from "./defaults";
import {
  PANNAL_FRIDGE_HEIGHT_CM,
  PANNAL_MIN_UPPER_CM,
  pannalAppliances,
  pannalLayout,
  pannalMicrowaveAllowed,
  pannalRequiredHeightCm,
} from "./pannal";
import { calculateKitchenPrice } from "./pricing";
import { validateConfig } from "./validation";
import type { KitchenConfig, KitchenModule } from "./types";

function kitchenWithPannal(patch: Partial<KitchenModule> = {}): KitchenConfig {
  const base = defaultKitchen();
  return {
    ...base,
    modules: [
      ...base.modules,
      makeKitchenModule("tall", {
        id: "m-min-tall",
        width: 60,
        height: 230,
        shelves: 2,
        ...patch,
      }),
    ],
  };
}

function pannalOf(config: KitchenConfig): KitchenModule {
  const pannal = config.modules.find((item) => item.id === "m-min-tall");
  if (!pannal) throw new Error("pannal not found");
  return pannal;
}

describe("пенал с техникой", () => {
  it("нормализует старый модуль «Техника» в пенал с духовкой и шириной 60", () => {
    const base = defaultKitchen();
    const config: KitchenConfig = {
      ...base,
      modules: [
        ...base.modules,
        makeKitchenModule("oven", { id: "m-oven", width: 90, height: 220 }),
      ],
    };
    const normalized = normalizeKitchen(config);
    const pannal = normalized.modules.find((item) => item.id === "m-oven");
    expect(pannal?.type).toBe("tall");
    expect(pannal?.pannalOven).toBe(true);
    expect(pannal?.pannalOvenPosition).toBe("high");
    expect(pannal?.width).toBe(60);
  });

  it("фиксирует ширину 60 и порядок «духовка → СВЧ» в нижнем положении", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({
        width: 90,
        height: 240,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalMicrowave: true,
        pannalMicrowaveSizeMm: 450,
        pannalOrder: ["microwave", "oven"],
      }),
    );
    const pannal = pannalOf(config);
    expect(pannal.width).toBe(60);
    expect(pannal.pannalOrder).toEqual(["oven", "microwave"]);
    expect(pannal.pannalMicrowaveSizeMm).toBe(450);
  });

  it("духовка в нижней части: под ней ящик, СВЧ над ней, сверху шкаф", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({
        height: 230,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalMicrowave: true,
      }),
    );
    const pannal = pannalOf(config);
    const layout = pannalLayout(config, pannal);
    expect(layout).not.toBeNull();
    if (!layout) return;
    expect(layout.mode).toBe("appliances");
    expect(layout.lowerDrawerCm).toBeGreaterThanOrEqual(10);
    expect(layout.appliances.map((slot) => slot.kind)).toEqual([
      "oven",
      "microwave",
    ]);
    expect(layout.appliances[0]?.bottomCm).toBeCloseTo(
      layout.lowerCm - 59.5,
      5,
    );
    expect(layout.appliances[1]?.bottomCm).toBeCloseTo(layout.lowerCm, 5);
    // 2 мм до ящика, 5 мм между приборами, 2 мм до верхнего фасада.
    expect(layout.appliances[0]?.bottomGapCm).toBeCloseTo(0.2, 5);
    expect(layout.appliances[0]?.topGapCm).toBeCloseTo(0.25, 5);
    expect(layout.appliances[1]?.bottomGapCm).toBeCloseTo(0.25, 5);
    expect(layout.appliances[1]?.topGapCm).toBeCloseTo(0.2, 5);
    expect(layout.upperCm).toBeGreaterThanOrEqual(PANNAL_MIN_UPPER_CM);
    expect(layout.fits).toBe(true);
  });

  it("духовка в текущем положении блокирует СВЧ", () => {
    const raw = kitchenWithPannal({
      height: 230,
      pannalOven: true,
      pannalOvenPosition: "high",
      pannalMicrowave: true,
    });
    expect(pannalMicrowaveAllowed(raw.modules[raw.modules.length - 1])).toBe(
      false,
    );
    const normalized = normalizeKitchen(raw);
    expect(pannalOf(normalized).pannalMicrowave).toBe(false);

    const messages = validateConfig(raw)
      .map((issue) => issue.message)
      .join(" ");
    expect(messages).toContain("СВЧ недоступна");
  });

  it("СВЧ без духовки занимает позицию духовки", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({ height: 230, pannalMicrowave: true }),
    );
    const pannal = pannalOf(config);
    const layout = pannalLayout(config, pannal);
    expect(layout?.appliances.map((slot) => slot.kind)).toEqual(["microwave"]);
    expect(layout?.appliances[0]?.bottomCm).toBeCloseTo(
      layout?.lowerCm ?? 0,
      5,
    );
    expect(layout?.appliances[0]?.bottomGapCm).toBeCloseTo(0.2, 5);
    expect(layout?.appliances[0]?.topGapCm).toBeCloseTo(0.2, 5);
  });

  it("холодильник занимает нишу 179 см и исключает приборы", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({
        width: 90,
        height: 240,
        fridge: true,
        pannalOven: true,
        pannalMicrowave: true,
      }),
    );
    const pannal = pannalOf(config);
    expect(pannal.width).toBe(60);
    expect(pannal.fridge).toBe(true);
    expect(pannal.pannalOven).toBe(false);
    expect(pannal.pannalMicrowave).toBe(false);

    const layout = pannalLayout(config, pannal);
    expect(layout?.mode).toBe("fridge");
    expect(layout?.fridgeCm).toBe(PANNAL_FRIDGE_HEIGHT_CM);
    expect(layout?.upperCm).toBeGreaterThanOrEqual(PANNAL_MIN_UPPER_CM);
    expect(layout?.fits).toBe(true);
  });

  it("холодильник требует высоту под нишу 179 см и верхний шкаф", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({ height: 200, fridge: true }),
    );
    const pannal = pannalOf(config);
    expect(pannalLayout(config, pannal)?.fits).toBe(false);
    expect(pannalRequiredHeightCm(config, pannal)).toBe(219);
  });

  it("тарифицирует нишу и усиление на каждый прибор", () => {
    const plain = normalizeKitchen(kitchenWithPannal({ height: 230 }));
    const withTech = normalizeKitchen(
      kitchenWithPannal({
        height: 230,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalMicrowave: true,
      }),
    );
    const optionLine = (config: KitchenConfig): number =>
      calculateKitchenPrice(config).lines.find((line) =>
        line.label.startsWith("Столешница, цоколь и опции"),
      )?.amount ?? 0;
    /* 2 ниши × 2 200 + 2 усиления × 1 800 = 8 000 (без сложности). */
    expect(optionLine(withTech) - optionLine(plain)).toBe(8000);
  });

  it("под духовкой ящик тарифицируется, глухой фасад — нет", () => {
    const drawer = normalizeKitchen(
      kitchenWithPannal({
        height: 230,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalLowerFill: "drawer",
      }),
    );
    const blank = normalizeKitchen(
      kitchenWithPannal({
        height: 230,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalLowerFill: "blank",
      }),
    );
    const fittings = (config: KitchenConfig): number =>
      calculateKitchenPrice(config).lines.find(
        (line) => line.label === "Фурнитура",
      )?.amount ?? 0;
    /* Направляющие 1 900 + доводчик 650 + ручка 1 450 = 4 000. */
    expect(fittings(drawer) - fittings(blank)).toBe(4000);
  });

  it("старые ящики пенала не дают ложную ошибку после перезагрузки", () => {
    const plain = normalizeKitchen(
      kitchenWithPannal({ drawers: 2 }),
    );
    expect(pannalOf(plain).drawers).toBe(0);
    expect(
      validateConfig(plain).some((issue) =>
        issue.message.includes("Блок ящиков"),
      ),
    ).toBe(false);

    const lowOven = normalizeKitchen(
      kitchenWithPannal({
        drawers: 2,
        pannalOven: true,
        pannalOvenPosition: "low",
      }),
    );
    expect(pannalOf(lowOven).drawers).toBe(0);
    expect(
      validateConfig(lowOven).some((issue) =>
        issue.message.includes("Блок ящиков"),
      ),
    ).toBe(false);
  });

  it("нижние ящики пенала при СВЧ не считаются «Блоком ящиков»", () => {
    const config = normalizeKitchen(
      kitchenWithPannal({
        height: 230,
        pannalMicrowave: true,
        pannalLowerType: "drawers",
        drawers: 2,
      }),
    );
    const errors = validateConfig(config).filter(
      (issue) => issue.severity === "error",
    );
    expect(errors.map((issue) => issue.message)).not.toContain(
      "Выдвижные ящики доступны в отдельном модуле «Блок ящиков».",
    );
    expect(errors).toEqual([]);
  });

  it("валидирует ширину, высоту и совместимость техники", () => {
    const wide = kitchenWithPannal({
      width: 80,
      height: 230,
      pannalOven: true,
      pannalOvenPosition: "low",
    });
    expect(validateConfig(wide).map((issue) => issue.message).join(" ")).toContain(
      "ширина фиксируется",
    );

    const shortFridge = kitchenWithPannal({ height: 200, fridge: true });
    const messages = validateConfig(shortFridge)
      .map((issue) => issue.message)
      .join(" ");
    expect(messages).toContain("Верхний шкаф меньше");

    const both = kitchenWithPannal({
      height: 240,
      fridge: true,
      pannalOven: true,
    });
    expect(validateConfig(both).map((issue) => issue.message).join(" ")).toContain(
      "несовместим",
    );
    expect(pannalAppliances(pannalOf(normalizeKitchen(both))).oven).toBe(false);
  });
});
