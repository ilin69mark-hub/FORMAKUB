import { describe, expect, it } from "vitest";

import {
  HANDLE_EDGE_OFFSET_CM,
  HANDLE_SIDE_INSET_CM,
  HANDLE_VERTICAL_SHARE,
  bottleAnchor,
  dishwasherAnchor,
  lowerDoorAnchor,
  tallAnchor,
  upperDoorAnchor,
} from "./handle-placement";

describe("handle-placement: нижний ряд", () => {
  it("одна створка — ручка справа у верхней кромки", () => {
    expect(lowerDoorAnchor(0, 1)).toEqual({
      align: "right",
      edge: "top",
      insetCm: HANDLE_SIDE_INSET_CM,
    });
  });

  it("две створки — левая справа, правая слева", () => {
    expect(lowerDoorAnchor(0, 2).align).toBe("right");
    expect(lowerDoorAnchor(1, 2).align).toBe("left");
  });

  it("три створки — справа, слева, слева", () => {
    expect([0, 1, 2].map((index) => lowerDoorAnchor(index, 3).align)).toEqual([
      "right",
      "left",
      "left",
    ]);
  });

  it("бутылочница — по центру", () => {
    expect(bottleAnchor().align).toBe("center");
    expect(bottleAnchor().edge).toBe("top");
  });

  it("ПММ — по центру фасада, у верхней кромки", () => {
    expect(dishwasherAnchor()).toEqual({
      align: "center",
      edge: "top",
      insetCm: HANDLE_SIDE_INSET_CM,
    });
  });

  it("пенал — вертикально, 4 см от левого края", () => {
    expect(tallAnchor()).toEqual({
      align: "left",
      edge: "top",
      insetCm: 4,
    });
  });
});

describe("handle-placement: верхний ряд", () => {
  it("чередование справа/слева по порядку модулей", () => {
    expect([0, 1, 2, 3].map((index) => upperDoorAnchor(index).align)).toEqual([
      "right",
      "left",
      "right",
      "left",
    ]);
  });

  it("ручка верхнего ряда — у нижней кромки", () => {
    expect(upperDoorAnchor(0).edge).toBe("bottom");
    expect(upperDoorAnchor(0).insetCm).toBe(HANDLE_SIDE_INSET_CM);
  });

  it("отступы: 4 см от края, 7,6 см от кромки (линия блока с 4 ящиками)", () => {
    expect(HANDLE_SIDE_INSET_CM).toBe(4);
    // 0,36 × 21 см (фронт блока ящиков с 4 фронтами) = 7,6 см.
    expect(HANDLE_EDGE_OFFSET_CM).toBe(7.6);
    expect(HANDLE_VERTICAL_SHARE).toBe(0.36);
  });
});

describe("handle-placement: фиксированная линия ручек", () => {
  it("линия заморожена по блоку с 4 ящиками", () => {
    expect(Number((21 * HANDLE_VERTICAL_SHARE).toFixed(1))).toBe(
      HANDLE_EDGE_OFFSET_CM,
    );
  });
});
