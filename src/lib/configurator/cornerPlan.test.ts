import { describe, expect, it } from "vitest";
import {
  buildKitchenPlan,
  cornerOutline,
  kitchenPlanGeometry,
  moduleRow,
  pathFromPoints,
  rotatePlanPoint,
} from "./cornerPlan";
import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { canMoveKitchenModule, moveKitchenModule } from "./kitchenMove";
import {
  kitchenRowLayout,
  kitchenSideRowLayout,
  upperRowLayout,
  upperSideRowLayout,
} from "./kitchenLayout";
import type { KitchenConfig, KitchenModule } from "./types";

/** Минимальная валидная конфигурация для тестов геометрии плана. */
function config(modules: KitchenModule[], orientation?: 0 | 90 | 180 | 270): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    ...(orientation !== undefined ? { orientation } : {}),
  });
}

function corner(id = "c1"): KitchenModule {
  return makeKitchenModule("corner", { id, width: 90, depth: 55.8 });
}

function base(id: string, width: number, row?: "main" | "side"): KitchenModule {
  return makeKitchenModule("base", { id, width, depth: 55.8, ...(row ? { row } : {}) });
}

describe("cornerOutline — контур Г-образного углового модуля", () => {
  it("строит один замкнутый контур из 6 вершин без двойных рёбер", () => {
    const { points, joints, facade } = cornerOutline(90, 120, 55.8, 55.8);
    expect(points).toEqual([
      { x: 0, y: 0 },
      { x: 90, y: 0 },
      { x: 90, y: 55.8 },
      { x: 55.8, y: 55.8 },
      { x: 55.8, y: 120 },
      { x: 0, y: 120 },
    ]);
    // Контур замкнут и не содержит повторяющихся подряд вершин.
    expect(points[0]).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < points.length; i += 1) {
      expect(points[i]).not.toEqual(points[(i + 1) % points.length]);
    }
    // Линия стыка — внутренний хорд, а не дубль наружного контура.
    expect(joints).toHaveLength(1);
    expect(joints[0]).toEqual([
      { x: 0, y: 55.8 },
      { x: 55.8, y: 55.8 },
      { x: 55.8, y: 0 },
    ]);
    // Фасад — одна створка на основной ноге.
    expect(facade).toEqual([
      { x: 55.8, y: 55.8 },
      { x: 90, y: 55.8 },
    ]);
  });

  it("площадь контура равна объединению двух рук (без двойного счёта угла)", () => {
    const A = 90;
    const B = 120;
    const tm = 55.8;
    const ts = 55.8;
    const { points } = cornerOutline(A, B, tm, ts);
    // Формула площади многоугольника (shoelace).
    let area = 0;
    for (let i = 0; i < points.length; i += 1) {
      const cur = points[i];
      const next = points[(i + 1) % points.length];
      area += cur.x * next.y - next.x * cur.y;
    }
    area = Math.abs(area) / 2;
    // A*tm + B*ts − пересечение tm*ts (угловая площадка считается один раз).
    const expected = A * tm + B * ts - tm * ts;
    expect(area).toBeCloseTo(expected, 6);
  });

  it("толщина руки не превышает габарит самой руки (нет самопересечения)", () => {
    const { points } = cornerOutline(60, 60, 200, 200);
    // x/y контура остаются в пределах габаритов.
    for (const point of points) {
      expect(point.x).toBeGreaterThanOrEqual(0);
      expect(point.x).toBeLessThanOrEqual(60);
      expect(point.y).toBeGreaterThanOrEqual(0);
      expect(point.y).toBeLessThanOrEqual(60);
    }
  });

  it("pathFromPoints даёт SVG-путь с Z (замкнутый)", () => {
    const { points } = cornerOutline(90, 90, 55.8, 55.8);
    const path = pathFromPoints(points);
    expect(path.startsWith("M ")).toBe(true);
    expect(path.trim().endsWith("Z")).toBe(true);
    expect(path).not.toContain("NaN");
  });
});

describe("buildKitchenPlan — раскладка ног и отсутствие наложений", () => {
  it("верхний шкаф на стороне B стоит после пенала B", () => {
    const c = config([
      makeKitchenModule("corner", { id: "c", width: 90, cornerSide: 130, depth: 55.8 }),
      makeKitchenModule("tall", {
        id: "tall-side",
        width: 60,
        height: 220,
        depth: 55.8,
        row: "side",
      }),
      makeKitchenModule("wallCorner", {
        id: "wc",
        width: 90,
        height: 72,
        depth: 35,
        cornerSide: 110,
      }),
      makeKitchenModule("wall", {
        id: "ws",
        width: 60,
        height: 72,
        depth: 35,
        row: "side",
      }),
    ]);
    const plan = buildKitchenPlan(c.modules, c);
    const tall = plan.modules.find((item) => item.id === "tall-side")!;
    const ws = plan.modules.find((item) => item.id === "ws")!;
    expect(ws.bbox.y0).toBeGreaterThanOrEqual(tall.bbox.y1 - 1e-6);
    const placement = upperSideRowLayout(c).find(
      (item) => item.module.id === "ws",
    )!;
    expect(ws.bbox.y0).toBeCloseTo(placement.x0, 5);
  });

  it("верхний шкаф стоит до/после пенала, а не над ним", () => {
    const c = config([
      makeKitchenModule("base", { id: "b1", width: 60, depth: 55.8 }),
      makeKitchenModule("base", { id: "b2", width: 60, depth: 55.8 }),
      makeKitchenModule("tall", { id: "tall", width: 60, height: 220, depth: 55.8 }),
      makeKitchenModule("wall", { id: "w1", width: 90, height: 72, depth: 35 }),
      makeKitchenModule("wall", { id: "w2", width: 90, height: 72, depth: 35 }),
    ]);
    const plan = buildKitchenPlan(c.modules, c);
    const tall = plan.modules.find((item) => item.id === "tall")!;
    const w2 = plan.modules.find((item) => item.id === "w2")!;
    // Второй верхний не помещается перед пеналом — уходит за него.
    expect(w2.bbox.x0).toBeGreaterThanOrEqual(tall.bbox.x1 - 1e-6);
    const placement = upperRowLayout(c).find((item) => item.module.id === "w2")!;
    expect(w2.bbox.x0).toBeCloseTo(placement.x0, 5);
  });

  it("угол стоит в начале координат, основная нога продолжается вправо, ответвление — вниз", () => {
    const plan = buildKitchenPlan([
      corner("c1"),
      base("m1", 60, "main"),
      base("s1", 50, "side"),
    ]);
    const cornerGeom = plan.modules.find((m) => m.id === "c1");
    const main = plan.modules.find((m) => m.id === "m1");
    const side = plan.modules.find((m) => m.id === "s1");

    expect(cornerGeom?.bbox).toEqual({ x0: 0, y0: 0, x1: 90, y1: 90 });
    // Основная нога — вплотную к углу, без зазора и без наложения.
    expect(main?.bbox).toEqual({ x0: 90, y0: 0, x1: 150, y1: 55.8 });
    // Ответвление — вдоль перпендикулярной стены под углом.
    expect(side?.bbox).toEqual({ x0: 0, y0: 90, x1: 55.8, y1: 140 });
  });

  it("модули ног идут вплотную: x0 каждого = x1 предыдущего (нет зазоров/наложений)", () => {
    const plan = buildKitchenPlan([
      corner("c1"),
      base("m1", 60, "main"),
      base("m2", 45, "main"),
      base("s1", 50, "side"),
      base("s2", 40, "side"),
    ]);
    const mainLeg = plan.modules.filter(
      (m) => m.kind === "rect" && m.bbox.y0 === 0 && m.bbox.x0 >= 90,
    );
    expect(mainLeg.map((m) => [m.bbox.x0, m.bbox.x1])).toEqual([
      [90, 150],
      [150, 195],
    ]);
    const sideLeg = plan.modules.filter(
      (m) => m.kind === "rect" && m.bbox.x0 === 0 && m.bbox.y0 >= 90,
    );
    expect(sideLeg.map((m) => [m.bbox.y0, m.bbox.y1])).toEqual([
      [90, 140],
      [140, 180],
    ]);
  });

  it("без угла прямая кухня раскладывается слева направо как раньше (регресс)", () => {
    const plan = buildKitchenPlan([base("a", 60), base("b", 40)]);
    expect(plan.modules.map((m) => [m.bbox.x0, m.bbox.x1])).toEqual([
      [0, 60],
      [60, 100],
    ]);
    expect(plan.bbox).toEqual({ x0: 0, y0: 0, x1: 100, y1: 55.8 });
    expect(plan.modules.every((m) => m.kind === "rect")).toBe(true);
  });

  it("углы нижнего и верхнего рядов независимы (zone)", () => {
    const plan = buildKitchenPlan([
      corner("c1"),
      makeKitchenModule("wallCorner", { id: "wc1", width: 70, depth: 35 }),
      base("m1", 60, "main"),
    ]);
    const upper = plan.modules.find((m) => m.id === "wc1");
    expect(upper?.zone).toBe("upper");
    // Верхний угол не перекрывает нижний: разные зоны рисуются отдельно,
    // габариты 각ой зоны считаются по своим модулям.
    expect(upper?.bbox).toEqual({ x0: 0, y0: 0, x1: 70, y1: 70 });
  });
});

describe("ориентация плана 0/90/180/270", () => {
  const modules = () => [corner("c1"), base("m1", 60, "main"), base("s1", 50, "side")];

  it("rotatePlanPoint: 4 градуса вокруг начала координат", () => {
    const p = { x: 10, y: 4 };
    expect(rotatePlanPoint(p, 0)).toEqual({ x: 10, y: 4 });
    expect(rotatePlanPoint(p, 90)).toEqual({ x: -4, y: 10 });
    expect(rotatePlanPoint(p, 180)).toEqual({ x: -10, y: -4 });
    expect(rotatePlanPoint(p, 270)).toEqual({ x: 4, y: -10 });
  });

  it("каждая ориентация сохраняет габариты (area) и все модули", () => {
    const base0 = kitchenPlanGeometry(config(modules(), 0));
    for (const orientation of [90, 180, 270] as const) {
      const rotated = kitchenPlanGeometry(config(modules(), orientation));
      expect(rotated.modules).toHaveLength(base0.modules.length);
      const area = (g: typeof base0) =>
        (g.bbox.x1 - g.bbox.x0) * (g.bbox.y1 - g.bbox.y0);
      expect(area(rotated)).toBeCloseTo(area(base0), 6);
      // Форма L остаётся L: 6 вершин у угла во всех ориентациях.
      const cornerGeom = rotated.modules.find((m) => m.kind === "corner");
      expect(cornerGeom?.points).toHaveLength(6);
    }
  });

  it("поворот не создаёт наложений: bbox каждого модуля внутри общего bbox", () => {
    for (const orientation of [0, 90, 180, 270] as const) {
      const plan = kitchenPlanGeometry(config(modules(), orientation));
      for (const m of plan.modules) {
        expect(m.bbox.x0).toBeGreaterThanOrEqual(plan.bbox.x0 - 1e-6);
        expect(m.bbox.y0).toBeGreaterThanOrEqual(plan.bbox.y0 - 1e-6);
        expect(m.bbox.x1).toBeLessThanOrEqual(plan.bbox.x1 + 1e-6);
        expect(m.bbox.y1).toBeLessThanOrEqual(plan.bbox.y1 + 1e-6);
      }
    }
  });
});

describe("нормализация Г-образной конфигурации", () => {
  it("cornerSide по умолчанию равен width (квадратный угол)", () => {
    const normalized = config([corner("c1")]);
    expect(normalized.modules[0].cornerSide).toBe(90);
  });

  it("cornerSide зажимается в пределы каталога", () => {
    expect(config([{ ...corner("c1"), cornerSide: 500 }]).modules[0].cornerSide).toBe(200);
    expect(config([{ ...corner("c2"), cornerSide: 10 }]).modules[0].cornerSide).toBe(60);
  });

  it("row чистится, если в конфигурации нет угла (нет висячих ног)", () => {
    const normalized = config([base("a", 60, "side"), base("b", 60)]);
    expect(normalized.modules[0].row).toBeUndefined();
    expect(normalized.modules[1].row).toBeUndefined();
  });

  it("row сохраняется при наличии угла", () => {
    const normalized = config([corner("c1"), base("a", 60, "side")]);
    expect(normalized.modules[1].row).toBe("side");
    expect(moduleRow(normalized.modules[1])).toBe("side");
  });
});

describe("перемещение вдоль своей ноги", () => {
  const kitchen = () =>
    config([corner("c1"), base("m1", 60, "main"), base("m2", 40, "main"), base("s1", 50, "side")]);

  it("основная нога не пересекает ответвление", () => {
    const next = moveKitchenModule(kitchen(), "m2", -1);
    expect(next.modules.findIndex((m) => m.id === "m2")).toBeLessThan(
      next.modules.findIndex((m) => m.id === "m1"),
    );
    // Первый основной модуль нельзя сдвинуть к углу (он и так первый).
    expect(canMoveKitchenModule(kitchen(), "m1", -1)).toBe(false);
    // Модуль ответвления не видит соседей основной ноги.
    expect(canMoveKitchenModule(kitchen(), "s1", -1)).toBe(false);
    expect(canMoveKitchenModule(kitchen(), "s1", 1)).toBe(false);
  });

  it("раскладка рядов учитывает ногу", () => {
    const k = kitchen();
    expect(kitchenRowLayout(k, "floor").map((p) => p.module.id)).toEqual([
      "c1",
      "m1",
      "m2",
    ]);
    expect(kitchenSideRowLayout(k, "floor").map((p) => p.module.id)).toEqual(["s1"]);
  });
});
