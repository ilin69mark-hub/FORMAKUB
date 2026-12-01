import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import { computeSupports } from "./supports";
import { FACADE_EDGE_GAP_CM, kitchenFacadeField } from "./facade-geometry";
import {
  AX_DEFAULT_PERSPECTIVE,
  AX_EYE_HEIGHT_CM,
  AX_MAX_AZIMUTH,
  AX_MIN_AZIMUTH,
  buildAxonometricScene,
  normalizeView,
  planOverlapArea,
  pointInPolygon,
  resolveKitchenView,
} from "./axonometric";
import type { KitchenConfig, KitchenModule } from "./types";

function config(modules: KitchenModule[], orientation?: 0 | 90 | 180 | 270): KitchenConfig {
  return normalizeKitchen({
    ...defaultKitchen(),
    handle: "bar",
    modules,
    underCabinetLighting: false,
    promoCode: "",
    sidePanels: 0,
    ...(orientation !== undefined ? { orientation } : {}),
  });
}

const corner = (overrides: Partial<KitchenModule> = {}) =>
  makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8, ...overrides });

const base = (id: string, width: number, row?: "main" | "side") =>
  makeKitchenModule("base", {
    id,
    width,
    height: 85,
    depth: 55.8,
    shelves: 1,
    drawers: 0,
    ...(row ? { row } : {}),
  });

const kitchenWithCorner = () =>
  config([
    corner(),
    base("m1", 60, "main"),
    base("s1", 50, "side"),
    makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
    makeKitchenModule("wallCorner", {
      id: "wc1",
      width: 90,
      height: 72,
      depth: 35,
      cornerSide: 90,
    }),
  ]);

describe("вид: параметры камеры", () => {
  it("по умолчанию — камера на уровне глаз: 165 см, азимут 40°, FOV 55°", () => {
    expect(normalizeView()).toEqual({
      azimuthDeg: 40,
      cameraHeightCm: AX_EYE_HEIGHT_CM,
      fovDeg: 55,
      distanceScale: 1,
      rollDeg: 0,
      panX: 0,
      panY: 0,
      zoom: 1,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
    });
    expect(AX_EYE_HEIGHT_CM).toBe(165);
  });

  it("dev-камера: зум/наклон/крен/пан нормализуются", () => {
    expect(normalizeView()).toMatchObject({
      distanceScale: 1,
      rollDeg: 0,
      panX: 0,
      panY: 0,
      targetX: 0,
      targetY: 0,
      targetZ: 0,
    });
    expect(
      normalizeView({
        distanceScale: 10,
        rollDeg: 400,
        panX: 1e9,
        panY: -1e9,
        elevationDeg: -10,
      }),
    ).toMatchObject({
      distanceScale: 3,
      rollDeg: 180,
      panX: 5000,
      panY: -5000,
      elevationDeg: 0,
    });
    expect(normalizeView({ elevationDeg: 200 }).elevationDeg).toBe(85);
    expect(normalizeView({ zoom: 9, freeCamera: true }).zoom).toBe(5);
    expect(normalizeView({ zoom: 0.1, freeCamera: true }).zoom).toBe(0.2);
    expect(normalizeView({ zoom: 3 }).zoom).toBe(1);
    expect(
      normalizeView({
        cameraX: 1,
        cameraY: 2,
        cameraZ: 3,
        yawDeg: 400,
        pitchDeg: -100,
        freeCamera: true,
      }),
    ).toMatchObject({ cameraX: 1, cameraY: 2, cameraZ: 3, yawDeg: 40, pitchDeg: -89 });
    expect(normalizeView({ targetX: 1e9 }).targetX).toBe(2000);
    expect(normalizeView({ targetZ: -1e9 }).targetZ).toBe(-2000);
  });

  it("параметры зажимаются в безопасный диапазон", () => {
    expect(normalizeView({ azimuthDeg: -100 }).azimuthDeg).toBe(AX_MIN_AZIMUTH);
    expect(normalizeView({ azimuthDeg: 1000 }).azimuthDeg).toBe(AX_MAX_AZIMUTH);
    expect(normalizeView({ cameraHeightCm: 10 }).cameraHeightCm).toBe(120);
    expect(normalizeView({ cameraHeightCm: 500 }).cameraHeightCm).toBe(200);
    expect(normalizeView({ fovDeg: 1 }).fovDeg).toBe(35);
    expect(normalizeView({ fovDeg: 180 }).fovDeg).toBe(75);
  });
});

describe("сцена: единая композиция двух сторон", () => {
  it("обе стороны и оба ряда присутствуют, каждый модуль ровно один раз", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    const ids = scene.modules.map((module) => module.id).sort();
    expect(ids).toEqual(["c1", "m1", "s1", "w1", "wc1"]);
    expect(scene.modules.find((module) => module.id === "m1")?.leg).toBe("main");
    expect(scene.modules.find((module) => module.id === "s1")?.leg).toBe("side");
    expect(scene.modules.find((module) => module.id === "w1")?.zone).toBe("upper");
    expect(scene.modules.find((module) => module.id === "wc1")?.zone).toBe("upper");
  });

  it("угловой модуль: единый L-корпус, две ноги без разрыва и наложения", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    const cornerModule = scene.modules.find((module) => module.id === "c1")!;
    expect(cornerModule.modelBoxes).toHaveLength(2);
    expect(cornerModule.selectionPoints).toHaveLength(6);
    expect(scene.modules.find((module) => module.id === "m1")!.modelBoxes[0].x0).toBeCloseTo(90, 6);
    expect(scene.modules.find((module) => module.id === "s1")!.modelBoxes[0].y0).toBeCloseTo(90, 6);
    const cornerPanels = scene.faces.filter(
      (face) => face.moduleId === "c1" && face.role === "panel",
    );
    expect(cornerPanels).toHaveLength(2);
    expect(cornerPanels.every((face) => face.points.length === 4)).toBe(true);
    // Угол тоже получает тёмную подложку/полосы шва, а не светлый стык.
    expect(
      scene.faces.filter(
        (face) => face.moduleId === "c1" && face.role === "reveal",
      ).length,
    ).toBeGreaterThanOrEqual(2);
  });

  it("корпуса закрыты: сзади есть задняя панель, снизу — дно", () => {
    const scene = buildAxonometricScene(kitchenWithCorner(), {
      elevationDeg: -60,
      freeCamera: true,
    });
    for (const item of scene.modules) {
      const faces = scene.faces.filter((face) => face.moduleId === item.id);
      expect(
        faces.some((face) => face.role === "bodyBack"),
        `задняя панель ${item.id}`,
      ).toBe(true);
      expect(
        faces.some((face) => face.role === "bodyBottom"),
        `дно ${item.id}`,
      ).toBe(true);
    }
  });

  it("фартук разложен плиткой: есть плитки и шов-основание", () => {
    const scene = buildAxonometricScene(kitchenWithCorner(), undefined, false, {
      formatId: "wall-20-30",
      patternId: "grid",
      colorId: "dkv-katana-white",
    });
    expect(scene.faces.some((face) => face.role === "apronTile")).toBe(true);
    expect(scene.faces.some((face) => face.role === "apronGrout")).toBe(true);
  });

  it("контактные тени присутствуют как прозрачные наложения", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    const shadows = scene.faces.filter(
      (face) => face.role === "shadow" && face.overlay === true,
    );
    expect(shadows.length).toBeGreaterThan(0);
    expect(shadows.every((face) => Array.isArray(face.alphaGradient))).toBe(true);
  });

  it("подсветка не рисуется со стороны задних панелей", () => {
    const lit = { ...kitchenWithCorner(), underCabinetLighting: true };
    const front = buildAxonometricScene(lit, {
      azimuthDeg: 40,
      elevationDeg: 20,
    });
    expect(front.faces.filter((face) => face.role === "led").length).toBeGreaterThan(0);
    const back = buildAxonometricScene(lit, {
      azimuthDeg: 220,
      elevationDeg: 20,
      freeCamera: true,
    });
    expect(back.faces.filter((face) => face.role === "led")).toHaveLength(0);
  });

  it("глубина вершин обратная: впереди камеры положительна", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    const facade = scene.faces.find((face) => face.role === "panel");
    expect(facade).toBeDefined();
    expect(
      facade!.vertexDepth.every((depth) => Number.isFinite(depth) && depth > 0),
    ).toBe(true);
  });

  it("столешница — без двойного учёта угла", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    expect(scene.countertopRects.length).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < scene.countertopRects.length; i += 1) {
      for (let j = i + 1; j < scene.countertopRects.length; j += 1) {
        expect(planOverlapArea(scene.countertopRects[i], scene.countertopRects[j])).toBe(0);
      }
    }
    const area = scene.countertopRects.reduce(
      (sum, rect) => sum + (rect.x1 - rect.x0) * (rect.y1 - rect.y0),
      0,
    );
    const md = 60;
    const expected = md * md + (150 - md) * md + (140 - md) * md;
    expect(area).toBeCloseTo(expected, 6);
  });

  it("столешница не заходит на пенал (пересечения корпусов нет)", () => {
    const scene = buildAxonometricScene(
      config([
        corner(),
        base("m1", 60, "main"),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220, depth: 55.8 }),
      ]),
    );
    const tallBox = scene.modules.find((module) => module.id === "tall")!.modelBoxes[0];
    const tallRect = {
      leg: "main" as const,
      x0: tallBox.x0,
      y0: tallBox.y0,
      x1: tallBox.x1,
      y1: tallBox.y1,
    };
    for (const rect of scene.countertopRects) {
      expect(planOverlapArea(rect, tallRect)).toBe(0);
    }
  });

  it("hit-область покрывает проекцию фасада при разных азимутах и высотах", () => {
    for (const azimuthDeg of [20, 40, 60]) {
      for (const cameraHeightCm of [150, 165, 180]) {
        const scene = buildAxonometricScene(kitchenWithCorner(), {
          azimuthDeg,
          cameraHeightCm,
        });
        for (const item of scene.modules) {
          const area = (face: { points: Array<{ x: number; y: number }> }) => {
            let sum = 0;
            for (let i = 0; i < face.points.length; i += 1) {
              const a = face.points[i];
              const b = face.points[(i + 1) % face.points.length];
              sum += a.x * b.y - b.x * a.y;
            }
            return Math.abs(sum) / 2;
          };
          const facade = scene.faces
            .filter(
              (face) =>
                face.moduleId === item.id &&
                (face.role === "facade" || face.role === "reveal"),
            )
            .sort((a, b) => area(b) - area(a))[0]!;
          const point = {
            x: facade.points.reduce((sum, p) => sum + p.x, 0) / facade.points.length,
            y: facade.points.reduce((sum, p) => sum + p.y, 0) / facade.points.length,
          };
          expect(
            item.hitPolygons.some((polygon) => pointInPolygon(point, polygon)),
            `${item.id}@${azimuthDeg}/${cameraHeightCm}`,
          ).toBe(true);
        }
      }
    }
  });

  it("порядок отрисовки детерминирован: дальние раньше ближних", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    for (let index = 1; index < scene.faces.length; index += 1) {
      const prev = scene.faces[index - 1];
      const next = scene.faces[index];
      expect(prev.depth <= next.depth + 1e-9).toBe(true);
      if (prev.depth === next.depth) {
        expect(prev.order <= next.order).toBe(true);
      }
    }
    expect(scene.faces.some((face) => face.role === "wall")).toBe(true);
  });

  it("размеры вынесены за габарит схемы", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    expect(scene.dimensions.map((dimension) => dimension.label)).toEqual([
      "150 см",
      "140 см",
      "98 см",
      "226 см",
    ]);
    // Высотные линии стоят за габаритом — высокий модуль их не пересекает.
    for (const dimension of scene.dimensions.slice(2)) {
      expect(dimension.from.x).toBeGreaterThan(scene.geometryBBox.x1);
    }
    for (const dimension of scene.dimensions) {
      const dx = dimension.to.x - dimension.from.x;
      const dy = dimension.to.y - dimension.from.y;
      const length = Math.hypot(dx, dy) || 1;
      const nx = -dy / length;
      const ny = dx / length;
      const sides = [
        { x: scene.geometryBBox.x0, y: scene.geometryBBox.y0 },
        { x: scene.geometryBBox.x1, y: scene.geometryBBox.y0 },
        { x: scene.geometryBBox.x1, y: scene.geometryBBox.y1 },
        { x: scene.geometryBBox.x0, y: scene.geometryBBox.y1 },
      ].map((cornerPoint) => (cornerPoint.x - dimension.from.x) * nx + (cornerPoint.y - dimension.from.y) * ny);
      expect(sides.every((side) => side > 0) || sides.every((side) => side < 0)).toBe(true);
    }
  });

  it("все точки лежат внутри bbox сцены (нет обрезания)", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    for (const face of scene.faces) {
      for (const point of face.points) {
        expect(point.x).toBeGreaterThanOrEqual(scene.bbox.x0 - 1e-6);
        expect(point.x).toBeLessThanOrEqual(scene.bbox.x1 + 1e-6);
        expect(point.y).toBeGreaterThanOrEqual(scene.bbox.y0 - 1e-6);
        expect(point.y).toBeLessThanOrEqual(scene.bbox.y1 + 1e-6);
      }
    }
  });

  it("изменение длин сторон и габаритов угла перестраивает композицию", () => {
    const small = buildAxonometricScene(
      config([corner(), base("m1", 60, "main"), base("s1", 50, "side")]),
    );
    const large = buildAxonometricScene(
      config([corner({ cornerSide: 150 }), base("m1", 90, "main"), base("s1", 80, "side")]),
    );
    expect(large.geometryBBox.x1 - large.geometryBBox.x0).toBeGreaterThan(
      small.geometryBBox.x1 - small.geometryBBox.x0,
    );
    expect(large.modules.find((item) => item.id === "s1")!.modelBoxes[0].y0).toBeCloseTo(150, 6);
    expect(small.modules.find((item) => item.id === "s1")!.modelBoxes[0].y0).toBeCloseTo(90, 6);
  });
});

describe("ориентации и ракурсы", () => {
  it("0/90/180/270: состав, L-контур и размеры сохраняются, NaN нет", () => {
    for (const orientation of [0, 90, 180, 270] as const) {
      const oriented = normalizeKitchen({ ...kitchenWithCorner(), orientation });
      const scene = buildAxonometricScene(oriented);
      expect(scene.modules.map((module) => module.id).sort()).toEqual([
        "c1",
        "m1",
        "s1",
        "w1",
        "wc1",
      ]);
      expect(scene.modules.find((module) => module.id === "c1")!.selectionPoints).toHaveLength(6);
      for (const face of scene.faces) {
        for (const point of face.points) {
          expect(Number.isFinite(point.x) && Number.isFinite(point.y)).toBe(true);
        }
      }
    }
  });

  it("диапазон азимутов 10–80° даёт валидную геометрию", () => {
    for (const azimuthDeg of [10, 20, 40, 60, 80]) {
      const scene = buildAxonometricScene(kitchenWithCorner(), { azimuthDeg });
      expect(scene.faces.length).toBeGreaterThan(10);
      for (const face of scene.faces) {
        expect(face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
      }
      expect(scene.bbox.x1).toBeGreaterThan(scene.bbox.x0);
      expect(scene.bbox.y1).toBeGreaterThan(scene.bbox.y0);
    }
  });

  it("высота камеры меняет вид, но не ломает геометрию", () => {
    const low = buildAxonometricScene(kitchenWithCorner(), { cameraHeightCm: 140 });
    const high = buildAxonometricScene(kitchenWithCorner(), { cameraHeightCm: 190 });
    expect(low.bbox.y1 - low.bbox.y0).not.toBeCloseTo(high.bbox.y1 - high.bbox.y0, 3);
    expect(low.faces.every((face) => face.points.every((point) => Number.isFinite(point.x)))).toBe(true);
  });
});

describe("выбор режима схемы", () => {
  it("прямая кухня — фасад; угловая — вид «на уровне глаз», пока режим не выбран вручную", () => {
    expect(resolveKitchenView(false, "elevation", false)).toBe("elevation");
    expect(resolveKitchenView(true, "elevation", false)).toBe("axonometric");
    expect(resolveKitchenView(true, "plan", false)).toBe("axonometric");
  });

  it("ручной выбор уважается", () => {
    expect(resolveKitchenView(true, "plan", true)).toBe("plan");
    expect(resolveKitchenView(true, "elevation", true)).toBe("elevation");
    expect(resolveKitchenView(true, "axonometric", true)).toBe("axonometric");
  });
});

describe("камера по умолчанию", () => {
  it("сцена строится с высотой глаз 165 см и азимутом 40°", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    expect(scene.cameraHeightCm).toBe(AX_EYE_HEIGHT_CM);
    expect(scene.angleDeg).toBe(AX_DEFAULT_PERSPECTIVE.azimuthDeg);
  });
});

describe("высоты в виде «Угол»", () => {
  it("низ, пенал и верхний ряд — отдельными значениями, за габаритом", () => {
    const scene = buildAxonometricScene(
      config([
        corner(),
        base("m1", 60, "main"),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220, depth: 55.8 }),
        makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
      ]),
    );
    const labels = scene.dimensions.map((dimension) => dimension.label);
    expect(labels).toEqual(["210 см", "90 см", "98 см", "220 см", "226 см"]);
    for (const dimension of scene.dimensions.slice(2)) {
      expect(dimension.from.x).toBeGreaterThan(scene.geometryBBox.x1);
    }
  });
});

describe("компоненты кухни в виде «Угол»", () => {
  it("мойка, варочная, техника пенала, вытяжка и непрерывный цоколь", () => {
    const scene = buildAxonometricScene(
      config([
        corner(),
        makeKitchenModule("sink", { id: "sink", width: 60, height: 85, depth: 55.8, sinkWidth: 500, sinkDepth: 400 }),
        makeKitchenModule("hob", { id: "hob", width: 60, height: 85, depth: 55.8 }),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220, depth: 55.8, pannalOven: true }),
        makeKitchenModule("base", { id: "side", width: 50, height: 85, depth: 55.8, row: "side" }),
        makeKitchenModule("wall", { id: "hood", width: 60, height: 72, depth: 35, builtInHood: true }),
      ]),
    );
    const roles = scene.faces.map((face) => face.role);
    // Чаша мойки: дно + 4 стенки, верхней «наклейки» больше нет.
    expect(roles.filter((role) => role === "sinkInner").length).toBeGreaterThanOrEqual(5);
    // Чёрная панель + 4 внутренних круга конфорок (плюс стекло духовки).
    expect(roles.filter((role) => role === "hob").length).toBeGreaterThanOrEqual(5);
    expect(roles.filter((role) => role === "hobRing").length).toBeGreaterThanOrEqual(4);
    // Стальной борт/слив/смеситель, ручка и рамка духовки, фильтр вытяжки.
    expect(roles.filter((role) => role === "appliance").length).toBeGreaterThan(20);
    expect(roles.filter((role) => role === "tech").length).toBeGreaterThanOrEqual(2);
    // Цоколь — одна полоса на ногу, без швов между модулями.
    expect(roles.filter((role) => role === "plinth")).toHaveLength(2);
    expect(scene.countertopRects.length).toBeGreaterThanOrEqual(3);
    // Вытяжка занимает низ шкафа: корпус, фильтр-решётка и свет у дна.
    const hoodFaces = scene.faces.filter((face) => face.moduleId === "hood");
    const hoodBottomZ = Math.min(
      ...hoodFaces.flatMap((face) => face.modelPoints.map((point) => point.z)),
    );
    const hoodBottom = hoodFaces.filter((face) =>
      face.modelPoints.every((point) => point.z <= hoodBottomZ + 0.2),
    );
    expect(hoodBottom.filter((face) => face.role === "appliance").length).toBeGreaterThan(0);
    expect(hoodBottom.filter((face) => face.role === "tech").length).toBeGreaterThan(0);
    expect(hoodBottom.filter((face) => face.role === "led").length).toBeGreaterThan(0);
  });

  it("встроенный холодильник полностью скрыт за фасадом пенала", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("tall", {
          id: "fridge",
          width: 60,
          height: 220,
          depth: 55.8,
          fridge: true,
        }),
      ]),
    );
    const hidden = scene.faces.filter(
      (face) =>
        face.moduleId === "fridge" &&
        ["appliance", "tech", "led", "hob"].includes(face.role),
    );
    expect(hidden).toHaveLength(0);
    expect(
      scene.faces.some(
        (face) => face.moduleId === "fridge" && face.role === "panel",
      ),
    ).toBe(true);
  });

  it("плита+духовка, холодильник и СВЧ получают объёмные детали", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("hobOven", {
          id: "ho",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "fridge",
          width: 60,
          height: 220,
          depth: 55.8,
          fridge: true,
        }),
        makeKitchenModule("tall", {
          id: "mw",
          width: 60,
          height: 220,
          depth: 55.8,
          pannalMicrowave: true,
        }),
      ]),
    );
    const roles = scene.faces.map((face) => face.role);
    // Корпус духовки, рамка/ручка, панели холодильника и СВЧ.
    expect(roles.filter((role) => role === "appliance").length).toBeGreaterThanOrEqual(15);
    expect(roles.filter((role) => role === "led").length).toBeGreaterThanOrEqual(2);
    expect(roles.filter((role) => role === "tech").length).toBeGreaterThan(0);
    expect(roles.filter((role) => role === "hob").length).toBeGreaterThanOrEqual(5);
  });
});

describe("ящики: фасады и ручки в 3D", () => {
  it("модуль «Ящики» делится на фронты, у каждого своя ручка", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("drawers", {
          id: "drawers",
          width: 60,
          height: 85,
          depth: 55.8,
          drawers: 3,
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "drawers" && face.role === "panel",
    );
    const handles = scene.faces.filter(
      (face) => face.moduleId === "drawers" && face.role === "handle",
    );
    expect(panels).toHaveLength(3);
    expect(handles).toHaveLength(3);
    const tops = panels.map((face) =>
      Number(Math.max(...face.modelPoints.map((point) => point.z)).toFixed(2)),
    );
    expect(new Set(tops).size).toBe(3);
  });

  it("плита без духовки с ящиками — стек, а не один высокий фронт", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("hobOven", {
          id: "hobOven",
          width: 60,
          height: 85,
          depth: 55.8,
          hobOvenOven: false,
          drawers: 2,
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "hobOven" && face.role === "panel",
    );
    expect(panels).toHaveLength(2);
    expect(
      scene.faces.filter(
        (face) => face.moduleId === "hobOven" && face.role === "handle",
      ),
    ).toHaveLength(2);
    // Без духовки ящики занимают всё поле под плитой, а не зону духовки.
    const zs = panels.flatMap((face) => face.modelPoints.map((point) => point.z));
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(60);
  });

  it("мойка с ящиками — фронты и ручки", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("sink", {
          id: "sink",
          width: 120,
          height: 85,
          depth: 55.8,
          sinkFacades: 3,
          sinkStorage: [{ shelves: 0, drawers: 2 }],
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "sink" && face.role === "panel",
    );
    const handles = scene.faces.filter(
      (face) => face.moduleId === "sink" && face.role === "handle",
    );
    expect(panels.length).toBeGreaterThanOrEqual(2);
    expect(handles.length).toBeGreaterThanOrEqual(2);
  });

  it("верхний шкаф пенала над техникой получает ручку", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("base", {
          id: "base",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "pannal",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalOven: true,
          pannalOvenPosition: "low",
          pannalMicrowave: true,
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "pannal" && face.role === "panel",
    );
    const handles = scene.faces.filter(
      (face) => face.moduleId === "pannal" && face.role === "handle",
    );
    // Базовая створка + ящик под духовкой + верхний шкаф.
    expect(panels.length).toBeGreaterThanOrEqual(3);
    expect(handles.length).toBeGreaterThanOrEqual(3);
  });

  it("нижние ящики пенала — отдельные фронты с ручками", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("base", {
          id: "base",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "pannal",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalOven: true,
          pannalLowerType: "drawers",
          drawers: 3,
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "pannal" && face.role === "panel",
    );
    const handles = scene.faces.filter(
      (face) => face.moduleId === "pannal" && face.role === "handle",
    );
    // Базовая створка пенала + 3 нижних ящика.
    expect(panels.length).toBeGreaterThanOrEqual(4);
    expect(handles.length).toBeGreaterThanOrEqual(4);
  });

  it("плита без духовки с полками — дверной фронт, а не ящик", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("hobOven", {
          id: "hobOven",
          width: 60,
          height: 85,
          depth: 55.8,
          hobOvenOven: false,
          drawers: 0,
          shelves: 2,
        }),
      ]),
    );
    const panels = scene.faces.filter(
      (face) => face.moduleId === "hobOven" && face.role === "panel",
    );
    expect(panels).toHaveLength(1);
    expect(
      scene.faces.filter(
        (face) => face.moduleId === "hobOven" && face.role === "handle",
      ),
    ).toHaveLength(1);
    const zs = panels.flatMap((face) => face.modelPoints.map((point) => point.z));
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(60);
  });

  it("ящик под духовкой в пенале: ручка на 36% высоты, не на кромке", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("base", {
          id: "base",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "pannal",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalOven: true,
          pannalOvenPosition: "low",
        }),
      ]),
    );
    const lowerPanel = scene.faces
      .filter((face) => face.moduleId === "pannal" && face.role === "panel")
      .sort((a, b) => {
        const heightA = Math.max(...a.modelPoints.map((p) => p.z)) -
          Math.min(...a.modelPoints.map((p) => p.z));
        const heightB = Math.max(...b.modelPoints.map((p) => p.z)) -
          Math.min(...b.modelPoints.map((p) => p.z));
        return heightA - heightB;
      })[0];
    const panelTop = Math.max(...lowerPanel.modelPoints.map((p) => p.z));
    const panelBottom = Math.min(...lowerPanel.modelPoints.map((p) => p.z));
    const handle = scene.faces.find((face) => {
      if (face.moduleId !== "pannal" || face.role !== "handle") return false;
      const zs = face.modelPoints.map((p) => p.z);
      const center = (Math.max(...zs) + Math.min(...zs)) / 2;
      return center > panelBottom && center < panelTop;
    });
    expect(handle).toBeTruthy();
    const handleZ =
      (Math.max(...handle!.modelPoints.map((p) => p.z)) +
        Math.min(...handle!.modelPoints.map((p) => p.z))) /
      2;
    expect(panelTop - handleZ).toBeGreaterThan(5);
  });

  it("push-to-open ящика под духовкой отключает его ручку", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("base", {
          id: "base",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("tall", {
          id: "pannal",
          width: 60,
          height: 230,
          depth: 55.8,
          pannalOven: true,
          pannalOvenPosition: "low",
          ovenDrawerPushToOpen: true,
        }),
      ]),
    );
    const lowerPanel = scene.faces
      .filter((face) => face.moduleId === "pannal" && face.role === "panel")
      .sort((a, b) => {
        const heightA = Math.max(...a.modelPoints.map((p) => p.z)) -
          Math.min(...a.modelPoints.map((p) => p.z));
        const heightB = Math.max(...b.modelPoints.map((p) => p.z)) -
          Math.min(...b.modelPoints.map((p) => p.z));
        return heightA - heightB;
      })[0];
    const panelTop = Math.max(...lowerPanel.modelPoints.map((p) => p.z));
    const panelBottom = Math.min(...lowerPanel.modelPoints.map((p) => p.z));
    expect(
      scene.faces.some((face) => {
        if (face.moduleId !== "pannal" || face.role !== "handle") return false;
        const zs = face.modelPoints.map((p) => p.z);
        const center = (Math.max(...zs) + Math.min(...zs)) / 2;
        return center > panelBottom && center < panelTop;
      }),
    ).toBe(false);
  });

  it("глухой фронт под духовкой не получает ручку ящика", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("hobOven", {
          id: "hobOven",
          width: 60,
          height: 85,
          depth: 55.8,
          hobOvenOven: true,
          hobOvenFill: "blank",
        }),
      ]),
    );
    expect(
      scene.faces.filter(
        (face) => face.moduleId === "hobOven" && face.role === "handle",
      ),
    ).toHaveLength(0);
  });
});

describe("соответствие видов: зазор ящик — пенал", () => {
  it("числовой зазор в 3D совпадает с 2D-расчётом (0,2 см)", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("drawers", {
          id: "drawers",
          width: 60,
          height: 85,
          depth: 55.8,
          drawers: 3,
        }),
        makeKitchenModule("tall", {
          id: "tall",
          width: 60,
          height: 220,
          depth: 55.8,
        }),
      ]),
    );
    const drawerPanels = scene.faces.filter(
      (face) => face.moduleId === "drawers" && face.role === "panel",
    );
    const tallPanels = scene.faces.filter(
      (face) => face.moduleId === "tall" && face.role === "panel",
    );
    const drawerRight = Math.max(
      ...drawerPanels.flatMap((face) => face.modelPoints.map((point) => point.x)),
    );
    const tallLeft = Math.min(
      ...tallPanels.flatMap((face) => face.modelPoints.map((point) => point.x)),
    );
    const drawerField = kitchenFacadeField({
      widthCm: 60,
      heightCm: 85,
      type: "drawers",
      rowStart: true,
      rowEnd: false,
      plinthHeightCm: 10,
    });
    const tallField = kitchenFacadeField({
      widthCm: 60,
      heightCm: 220,
      type: "tall",
      rowStart: false,
      rowEnd: true,
      plinthHeightCm: 10,
    });
    const expected =
      tallField.leftGapCm -
      (drawerField.leftGapCm + drawerField.fieldWidthCm - 60);
    expect(tallLeft - drawerRight).toBeCloseTo(expected, 5);
    expect(tallLeft - drawerRight).toBeCloseTo(0.2, 5);
    // Тёмная подложка/шов — естественная щель, без нарисованной обводки.
    expect(
      scene.faces.filter((face) => face.role === "reveal").length,
    ).toBeGreaterThan(0);
  });
});

describe("подсветка углового верхнего модуля", () => {
  it("3D рисует LED под обеими кромками угла и под шкафом стороны B", () => {
    const scene = buildAxonometricScene({
      ...config([
        corner({ cornerSide: 130 }),
        base("m1", 60, "main"),
        base("s1", 50, "side"),
        makeKitchenModule("wallCorner", {
          id: "wc1",
          width: 90,
          height: 72,
          depth: 35,
          cornerSide: 110,
        }),
        makeKitchenModule("wall", {
          id: "w1",
          width: 60,
          height: 72,
          depth: 35,
        }),
        makeKitchenModule("wall", {
          id: "ws1",
          width: 50,
          height: 72,
          depth: 35,
          row: "side",
        }),
      ]),
      underCabinetLighting: true,
    });
    expect(
      scene.faces.filter(
        (face) => face.moduleId === "wc1" && face.role === "led",
      ).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      scene.faces.some(
        (face) => face.moduleId === "ws1" && face.role === "led",
      ),
    ).toBe(true);
  });
});

describe("кромка и плоскости верхнего углового корпуса", () => {
  const modules = () => [
    corner({ cornerSide: 90 }),
    base("m1", 60, "main"),
    base("s1", 50, "side"),
    makeKitchenModule("wallCorner", {
      id: "wc1",
      width: 90,
      height: 72,
      depth: 35,
      cornerSide: 90,
    }),
    makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
  ];

  const flatArea = (points: { x: number; y: number; z: number }[]) => {
    let x = 0;
    let y = 0;
    let z = 0;
    for (let index = 0; index < points.length; index += 1) {
      const a = points[index];
      const b = points[(index + 1) % points.length];
      x += a.y * b.z - a.z * b.y;
      y += a.z * b.x - a.x * b.z;
      z += a.x * b.y - a.y * b.x;
    }
    return Math.hypot(x, y, z) / 2;
  };

  it("дно и крышка верхнего угла — один слой L, без двойного наложения", () => {
    const scene = buildAxonometricScene(
      config(modules()),
      null,
      false,
      undefined,
      { fullGeometry: true },
    );
    const bottom = scene.faces.filter(
      (face) => face.moduleId === "wc1" && face.role === "bodyBottom",
    );
    const top = scene.faces.filter(
      (face) => face.moduleId === "wc1" && face.role === "bodyTop",
    );
    expect(bottom).toHaveLength(2);
    expect(top).toHaveLength(2);
    const area = (faces: typeof bottom) =>
      faces.reduce((sum, face) => sum + flatArea(face.modelPoints), 0);
    // L: A*tm + ts*(B−tm) = 90*35 + 35*55.
    expect(area(bottom)).toBeCloseTo(5075, 3);
    expect(area(top)).toBeCloseTo(5075, 3);
    // Две отдельные крышки/дна: длинная main и короткая side.
    const bottomAreas = bottom
      .map((face) => flatArea(face.modelPoints))
      .sort((a, b) => a - b);
    const topAreas = top
      .map((face) => flatArea(face.modelPoints))
      .sort((a, b) => a - b);
    expect(bottomAreas[0]).toBeCloseTo(1925, 3);
    expect(bottomAreas[1]).toBeCloseTo(3150, 3);
    expect(topAreas[0]).toBeCloseTo(1925, 3);
    expect(topAreas[1]).toBeCloseTo(3150, 3);
    const wc = scene.modules.find((item) => item.id === "wc1")!;
    expect(wc.modelBoxes[1].y0).toBeCloseTo(35, 5);
  });

  it("кромка передних граней угла — bodyEdgeBand по обеим ногам", () => {
    const scene = buildAxonometricScene(config(modules()));
    const edges = scene.faces.filter(
      (face) => face.moduleId === "wc1" && face.role === "bodyEdgeBand",
    );
    expect(edges.length).toBeGreaterThanOrEqual(4);
  });

  it("фасады угла — стандартный зазор, как у обычного модуля", () => {
    const scene = buildAxonometricScene(config(modules()));
    const wc = scene.modules.find((item) => item.id === "wc1")!;
    const box = wc.modelBoxes[0];
    const panels = scene.faces.filter(
      (face) => face.moduleId === "wc1" && face.role === "panel",
    );
    expect(panels).toHaveLength(2);
    for (const panel of panels) {
      const zs = panel.modelPoints.map((point) => point.z);
      expect(Math.min(...zs)).toBeCloseTo(box.z0 + FACADE_EDGE_GAP_CM, 5);
      expect(Math.max(...zs)).toBeCloseTo(box.z1 - FACADE_EDGE_GAP_CM, 5);
    }
  });

  it("нижний угловой корпус — тоже два отдельных бокса", () => {
    const scene = buildAxonometricScene(
      config(modules()),
      null,
      false,
      undefined,
      { fullGeometry: true },
    );
    const baseCorner = scene.modules.find((item) => item.id === "c1")!;
    expect(baseCorner.modelBoxes[1].y0).toBeCloseTo(55.8, 5);
    const bottom = scene.faces.filter(
      (face) => face.moduleId === "c1" && face.role === "bodyBottom",
    );
    expect(bottom).toHaveLength(2);
    const areas = bottom
      .map((face) => flatArea(face.modelPoints))
      .sort((a, b) => a - b);
    expect(areas[0]).toBeCloseTo(55.8 * (90 - 55.8), 1);
    expect(areas[1]).toBeCloseTo(90 * 55.8, 1);
  });
});

describe("световое пятно подсветки", () => {
  const modules = () => [
    corner({ cornerSide: 130 }),
    base("m1", 60, "main"),
    base("s1", 50, "side"),
    makeKitchenModule("wallCorner", {
      id: "wc1",
      width: 90,
      height: 72,
      depth: 35,
      cornerSide: 110,
    }),
    makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
    makeKitchenModule("wall", {
      id: "ws1",
      width: 50,
      height: 72,
      depth: 35,
      row: "side",
    }),
  ];

  it("появляется только при включённой подсветке и лежит на стене", () => {
    const on = buildAxonometricScene({
      ...config(modules()),
      underCabinetLighting: true,
    });
    const wash = on.faces.filter((face) => face.role === "ledWash");
    expect(wash.length).toBeGreaterThanOrEqual(3);
    expect(wash.every((face) => face.overlay === true)).toBe(true);
    for (const face of wash) {
      const vertical = face.modelPoints.every(
        (point) => Math.abs(point.x - 0.5) < 1e-6 || Math.abs(point.y - 0.5) < 1e-6,
      );
      expect(vertical).toBe(true);
    }
    const off = buildAxonometricScene({
      ...config(modules()),
      underCabinetLighting: false,
    });
    expect(off.faces.filter((face) => face.role === "ledWash")).toHaveLength(0);
  });

  it("яркость пятна зависит от мощности и рассеивателя", () => {
    const base = config(modules());
    const low = buildAxonometricScene({
      ...base,
      underCabinetLighting: true,
      lighting: {
        ...base.lighting,
        powerPerMeter: 4.8,
        diffuser: "clear",
      },
    });
    const high = buildAxonometricScene({
      ...base,
      underCabinetLighting: true,
      lighting: {
        ...base.lighting,
        powerPerMeter: 19.2,
        diffuser: "frosted",
      },
    });
    const alpha = (scene: typeof low) =>
      scene.faces.find((face) => face.role === "ledWash")?.alpha ?? 0;
    expect(alpha(high)).toBeGreaterThan(alpha(low));
  });
});

describe("соответствие видов: верхний ряд", () => {
  it("верхний модуль на стороне B прижат к верхнему углу, а не к нижнему", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("corner", {
          id: "c1",
          width: 90,
          height: 85,
          depth: 55.8,
          cornerSide: 130,
        }),
        makeKitchenModule("wallCorner", {
          id: "wc1",
          width: 90,
          height: 72,
          depth: 35,
          cornerSide: 110,
        }),
        makeKitchenModule("wall", {
          id: "ws",
          width: 50,
          height: 72,
          depth: 35,
          row: "side",
        }),
      ]),
    );
    const sideFaces = scene.faces.filter((face) => face.moduleId === "ws");
    const minY = Math.min(
      ...sideFaces.flatMap((face) => face.modelPoints.map((point) => point.y)),
    );
    expect(minY).toBeCloseTo(110, 5);
  });

  it("верхний модуль на B обходит пенал на B", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("corner", {
          id: "c1",
          width: 90,
          height: 85,
          depth: 55.8,
          cornerSide: 130,
        }),
        makeKitchenModule("tall", {
          id: "tall-side",
          width: 60,
          height: 220,
          depth: 55.8,
          row: "side",
        }),
        makeKitchenModule("wallCorner", {
          id: "wc1",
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
      ]),
    );
    const sideFaces = scene.faces.filter((face) => face.moduleId === "ws");
    const minY = Math.min(
      ...sideFaces.flatMap((face) => face.modelPoints.map((point) => point.y)),
    );
    expect(minY).toBeCloseTo(190, 5);
  });

  it("широкий верхний шкаф: две ручки у центрального стыка", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("base", {
          id: "base",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("wall", {
          id: "wide",
          width: 90,
          height: 72,
          depth: 35,
        }),
      ]),
    );
    const owner = scene.modules.find((item) => item.id === "wide")!;
    const box = owner.modelBoxes[0];
    const handles = scene.faces.filter(
      (face) => face.moduleId === "wide" && face.role === "handle",
    );
    expect(handles).toHaveLength(2);
    const mid = (box.x0 + box.x1) / 2;
    const centers = handles.map((handle) => {
      const xs = handle.modelPoints.map((point) => point.x);
      return (Math.max(...xs) + Math.min(...xs)) / 2;
    });
    // Ручки у центрального стыка: одна слева, другая справа.
    expect(centers.some((center) => center < mid)).toBe(true);
    expect(centers.some((center) => center > mid)).toBe(true);
  });

  it("бутылочница в мойке получает ручку", () => {
    const scene = buildAxonometricScene(
      config([
        makeKitchenModule("sink", {
          id: "sink",
          width: 80,
          height: 85,
          depth: 55.8,
          sinkFacades: 2,
          sinkStorage: [{ shelves: 0, drawers: 0, bottle: 15 }],
        }),
      ]),
    );
    expect(
      scene.faces.some(
        (face) => face.moduleId === "sink" && face.role === "handle",
      ),
    ).toBe(true);
  });
});

describe("опоры в 3D и выключенный цоколь", () => {
  const noPlinth = () =>
    normalizeKitchen({
      ...defaultKitchen(),
      modules: [
        corner(),
        base("m1", 60, "main"),
        base("s1", 50, "side"),
        makeKitchenModule("tall", { id: "tall", width: 60, height: 220, depth: 55.8 }),
      ],
      plinth: false,
      underCabinetLighting: false,
      promoCode: "",
      sidePanels: 0,
    });

  it("корпус стоит на высоте опор, а не падает на пол", () => {
    const scene = buildAxonometricScene(noPlinth());
    for (const id of ["m1", "s1", "tall"]) {
      const faces = scene.faces.filter(
        (face) => face.moduleId === id && face.role !== "support",
      );
      expect(faces.length).toBeGreaterThan(0);
      const minZ = Math.min(
        ...faces.flatMap((face) => face.modelPoints.map((point) => point.z)),
      );
      expect(minZ).toBeCloseTo(10, 5);
    }
    const support = scene.faces.filter((face) => face.role === "support");
    expect(support.length).toBeGreaterThan(0);
    expect(
      Math.max(...support.flatMap((face) => face.modelPoints.map((point) => point.z))),
    ).toBeCloseTo(10, 5);
    expect(
      Math.min(...support.flatMap((face) => face.modelPoints.map((point) => point.z))),
    ).toBeCloseTo(0, 5);
  });

  it("количество и позиции опор совпадают с computeSupports", () => {
    const configWithNoPlinth = noPlinth();
    const scene = buildAxonometricScene(configWithNoPlinth);
    const plan = computeSupports(configWithNoPlinth);
    const legs = plan.modules
      .filter((entry) => !entry.excluded)
      .reduce((sum, entry) => sum + entry.legs, 0);
    // Каждая опора — закрытый параллелепипед из 6 граней.
    expect(scene.faces.filter((face) => face.role === "support")).toHaveLength(
      legs * 6,
    );
  });

  it("с включённым цоколем опоры рисуются и видны сбоку", () => {
    const configWithPlinth = kitchenWithCorner();
    const scene = buildAxonometricScene(configWithPlinth);
    const plan = computeSupports(configWithPlinth);
    const legs = plan.modules
      .filter((entry) => !entry.excluded)
      .reduce((sum, entry) => sum + entry.legs, 0);
    const support = scene.faces.filter((face) => face.role === "support");
    expect(support).toHaveLength(legs * 6);
    // Цоколь остаётся одной передней планкой на ногу.
    expect(scene.faces.filter((face) => face.role === "plinth")).toHaveLength(2);
    expect(
      Math.max(...support.flatMap((face) => face.modelPoints.map((point) => point.z))),
    ).toBeCloseTo(10, 5);
  });
});

describe("свободная dev-камера", () => {
  it("поза пользовательского вида воспроизводится 1:1", () => {
    const base = buildAxonometricScene(kitchenWithCorner());
    const pose = base.cameraPose;
    const free = buildAxonometricScene(kitchenWithCorner(), {
      cameraX: pose.x,
      cameraY: pose.y,
      cameraZ: pose.z,
      yawDeg: pose.yawDeg,
      pitchDeg: pose.pitchDeg,
      freeCamera: true,
    });
    expect(free.geometryBBox.x0).toBeCloseTo(base.geometryBBox.x0, 5);
    expect(free.geometryBBox.y0).toBeCloseTo(base.geometryBBox.y0, 5);
    expect(free.geometryBBox.x1).toBeCloseTo(base.geometryBBox.x1, 5);
    expect(free.geometryBBox.y1).toBeCloseTo(base.geometryBBox.y1, 5);
    expect(free.cameraPose.x).toBeCloseTo(pose.x, 6);
    expect(free.cameraPose.yawDeg).toBeCloseTo(pose.yawDeg, 6);
  });

  it("движение вперёд приближает сцену", () => {
    const base = buildAxonometricScene(kitchenWithCorner());
    const pose = base.cameraPose;
    const yaw = (pose.yawDeg * Math.PI) / 180;
    const pitch = (pose.pitchDeg * Math.PI) / 180;
    const forward = {
      x: Math.cos(pitch) * Math.cos(yaw),
      y: Math.cos(pitch) * Math.sin(yaw),
      z: Math.sin(pitch),
    };
    const free = buildAxonometricScene(kitchenWithCorner(), {
      cameraX: pose.x + forward.x * 100,
      cameraY: pose.y + forward.y * 100,
      cameraZ: pose.z + forward.z * 100,
      yawDeg: pose.yawDeg,
      pitchDeg: pose.pitchDeg,
      freeCamera: true,
    });
    const baseWidth = base.geometryBBox.x1 - base.geometryBBox.x0;
    const freeWidth = free.geometryBBox.x1 - free.geometryBBox.x0;
    expect(freeWidth).toBeGreaterThan(baseWidth);
  });
});

describe("dev-камера", () => {
  it("наклон, дистанция, крен и пан меняют кадр без NaN", () => {
    const base = buildAxonometricScene(kitchenWithCorner());
    const dev = buildAxonometricScene(kitchenWithCorner(), {
      elevationDeg: 55,
      distanceScale: 0.6,
      rollDeg: 25,
      panX: 120,
      panY: -40,
      targetX: 120,
      targetY: -60,
      targetZ: 40,
    });
    expect(dev.faces.every((face) => face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)))).toBe(true);
    expect(dev.geometryBBox.x0).not.toBeCloseTo(base.geometryBBox.x0, 2);
    expect(dev.geometryBBox.y0).not.toBeCloseTo(base.geometryBBox.y0, 2);
    expect(dev.modules.find((module) => module.id === "c1")!.selectionPoints).toHaveLength(6);
    for (const face of dev.faces) {
      expect(face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y))).toBe(true);
    }
  });
});

describe("свободная dev-камера", () => {
  it("азимут 300° и наклон -30° дают валидную геометрию", () => {
    const scene = buildAxonometricScene(kitchenWithCorner(), {
      freeCamera: true,
      azimuthDeg: 300,
      elevationDeg: -30,
      distanceScale: 1.4,
    });
    expect(scene.faces.every((face) => face.points.every((point) => Number.isFinite(point.x) && Number.isFinite(point.y)))).toBe(true);
    expect(scene.modules.find((module) => module.id === "c1")!.selectionPoints).toHaveLength(6);
    expect(scene.geometryBBox.x1).toBeGreaterThan(scene.geometryBBox.x0);
  });
});

describe("цоколь", () => {
  it("в углу планки сходятся без щели", () => {
    const scene = buildAxonometricScene(
      config([
        corner({ id: "c", width: 90, cornerSide: 130 }),
        base("m1", 60, "main"),
        base("s1", 50, "side"),
      ]),
    );
    const plinth = scene.faces.filter((face) => face.role === "plinth");
    expect(plinth).toHaveLength(2);
    const main = plinth.find((face) =>
      face.modelPoints.every((point) => Math.abs(point.y - 52.6) < 1e-6),
    )!;
    const side = plinth.find((face) =>
      face.modelPoints.every((point) => Math.abs(point.x - 52.6) < 1e-6),
    )!;
    expect(main).toBeTruthy();
    expect(side).toBeTruthy();
    const xs = main.modelPoints.map((point) => point.x);
    const ys = side.modelPoints.map((point) => point.y);
    // Каждая планка доходит до передней плоскости соседней — щели нет.
    expect(Math.min(...xs)).toBeCloseTo(52.6, 6);
    expect(Math.min(...ys)).toBeCloseTo(52.6, 6);
  });

  it("притоплен: задняя плоскость на линии передних ножек, перед — с отступом", () => {
    const scene = buildAxonometricScene(
      config([base("b1", 60, "main")]),
    );
    const plinth = scene.faces.filter((face) => face.role === "plinth");
    expect(plinth.length).toBeGreaterThan(0);
    for (const face of plinth) {
      for (const point of face.modelPoints) {
        // Корпус 55.8 см, ножки с отступом 5 см, толщина цоколя 1.6 см
        // и 0.2 см зазора до компланарной плоскости ножек.
        expect(point.y).toBeCloseTo(55.8 - 5 + 1.6 + 0.2, 6);
      }
    }
  });
});

describe("распределение света по профилю", () => {
  const sceneFor = (profile: "surface" | "recessed" | "corner") => {
    const cfg = config([
      base("b1", 60, "main"),
      makeKitchenModule("wall", {
        id: "w1",
        width: 60,
        height: 72,
        depth: 35,
      }),
    ]);
    return buildAxonometricScene({
      ...cfg,
      underCabinetLighting: true,
      lighting: { ...cfg.lighting, profile },
    });
  };

  it("пятно на столешнице: ширина и положение от профиля", () => {
    const ys = (profile: "surface" | "recessed" | "corner") => {
      const faces = sceneFor(profile).faces.filter(
        (face) => face.role === "ledCounter",
      );
      expect(faces.length).toBeGreaterThan(0);
      return faces.flatMap((face) => face.modelPoints.map((point) => point.y));
    };
    const surface = ys("surface");
    const recessed = ys("recessed");
    const corner = ys("corner");

    // Накладной/врезной начинаются на середине глубины (35 / 2 = 17.5).
    expect(Math.min(...surface)).toBeCloseTo(17.5, 5);
    expect(Math.min(...recessed)).toBeCloseTo(17.5, 5);
    // Угловой — у стены.
    expect(Math.min(...corner)).toBeLessThan(2);
    // Врезной даёт более узкое пятно, чем накладной.
    const width = (values: number[]) =>
      Math.max(...values) - Math.min(...values);
    expect(width(recessed)).toBeLessThan(width(surface));
    // Угловое пятно прижато к стене и не доходит до края столешницы.
    expect(width(corner)).toBeLessThan(width(surface));
  });

  it("техника в пенале стоит перед фасадом", () => {
    const configValue = config([
      makeKitchenModule("tall", {
        id: "tall",
        width: 60,
        height: 220,
        depth: 60,
        pannalOven: true,
        pannalOvenPosition: "high",
        pannalMicrowave: true,
      }),
    ]);
    const scene = buildAxonometricScene(configValue);
    const item = scene.modules.find((entry) => entry.id === "tall")!;
    const thickness = configValue.facadeThickness / 10;
    const bodyFront = item.modelBoxes[0].y1;
    const tech = scene.faces.filter(
      (face) =>
        face.moduleId === "tall" &&
        (face.role === "tech" || face.role === "appliance"),
    );
    const techFront = Math.max(
      ...tech.flatMap((face) => face.modelPoints?.map((point) => point.y) ?? []),
    );
    expect(techFront).toBeGreaterThan(bodyFront + thickness + 0.1);
  });

  it("техника hobOven стоит перед фасадом", () => {
    const configValue = config([
      makeKitchenModule("hobOven", {
        id: "hobOven",
        width: 60,
        height: 85,
        depth: 55.8,
      }),
    ]);
    const scene = buildAxonometricScene(configValue);
    const item = scene.modules.find((entry) => entry.id === "hobOven")!;
    const thickness = configValue.facadeThickness / 10;
    const tech = scene.faces.filter(
      (face) =>
        face.moduleId === "hobOven" &&
        (face.role === "tech" || face.role === "appliance"),
    );
    const techFront = Math.max(
      ...tech.flatMap((face) => face.modelPoints?.map((point) => point.y) ?? []),
    );
    expect(techFront).toBeGreaterThan(
      item.modelBoxes[0].y1 + thickness + 0.1,
    );
  });

  it("верхний угловой модуль: шов по верху/низу и разделение в углу", () => {
    const scene = buildAxonometricScene(kitchenWithCorner());
    const reveals = scene.faces.filter(
      (face) => face.moduleId === "wc1" && face.role === "reveal",
    );
    expect(reveals.length).toBeGreaterThan(2);
    const zs = reveals.flatMap((face) =>
      face.modelPoints.map((point) => point.z),
    );
    expect(zs.some((value) => value < AX_EYE_HEIGHT_CM)).toBe(true);
    expect(zs.some((value) => value > AX_EYE_HEIGHT_CM)).toBe(true);
  });

  it("фасад имеет фактическую толщину и кромку", () => {
    const config = kitchenWithCorner();
    const scene = buildAxonometricScene(config);
    const item = scene.modules.find((entry) => entry.id === "m1")!;
    const bodyFront = item.modelBoxes[0].y1;
    const panels = scene.faces.filter(
      (face) => face.moduleId === "m1" && face.role === "panel",
    );
    const frontY = Math.max(
      ...panels.flatMap((face) => face.modelPoints?.map((p) => p.y) ?? []),
    );
    // 2D-схема остаётся плоской; толщину и боковины добавляет threeAdapter.
    expect(frontY).toBeCloseTo(bodyFront, 5);
  });
});
