import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import type { KitchenModule } from "./types";
import { buildThreeKitchen } from "./threeAdapter";

function kitchen(modules: KitchenModule[], orientation?: 0 | 90 | 180 | 270) {
  return normalizeKitchen({
    ...defaultKitchen(),
    modules,
    underCabinetLighting: true,
    promoCode: "",
    sidePanels: 0,
    ...(orientation !== undefined ? { orientation } : {}),
  });
}

const cornerKitchen = () =>
  kitchen([
    makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
    makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
    makeKitchenModule("base", {
      id: "s1",
      width: 50,
      height: 85,
      depth: 55.8,
      row: "side",
    }),
    makeKitchenModule("wall", { id: "w1", width: 60, height: 72, depth: 35 }),
    makeKitchenModule("wallCorner", {
      id: "wc1",
      width: 90,
      height: 72,
      depth: 35,
      cornerSide: 90,
    }),
  ]);

const directKitchen = () =>
  kitchen([
    makeKitchenModule("base", { id: "b1", width: 60, height: 85, depth: 55.8 }),
    makeKitchenModule("base", { id: "b2", width: 50, height: 85, depth: 55.8 }),
    makeKitchenModule("wall", { id: "u1", width: 60, height: 72, depth: 35 }),
  ]);

describe("Three.js geometry adapter", () => {
  it("строит группы материалов и модули с ID для Г-кухни", () => {
    const data = buildThreeKitchen(cornerKitchen());
    expect(data.modules.map((item) => item.id).sort()).toEqual([
      "c1",
      "m1",
      "s1",
      "w1",
      "wc1",
    ]);
    expect(data.groups.length).toBeGreaterThan(0);
    for (const group of data.groups) {
      expect(group.positions.length).toBeGreaterThan(0);
      expect(group.positions.length % 3).toBe(0);
      expect(group.normals.length).toBe(group.positions.length);
      expect(group.uvs.length / 2).toBe(group.positions.length / 3);
      expect(group.indices.length % 3).toBe(0);
      expect(
        group.positions.every((value) => Number.isFinite(value)),
      ).toBe(true);
    }
    const keys = data.materials.map((material) => material.key);
    expect(keys).toEqual(
      expect.arrayContaining(["facade", "body", "counter", "tile", "grout"]),
    );
    expect(data.bounds.max.x).toBeGreaterThan(data.bounds.min.x);
    expect(data.bounds.max.y).toBeGreaterThan(data.bounds.min.y);
    expect(data.bounds.max.z).toBeGreaterThan(data.bounds.min.z);
  });

  it("угловой корпус: две L-ноги и единая L-верхняя грань", () => {
    const data = buildThreeKitchen(cornerKitchen());
    const corner = data.modules.find((item) => item.id === "c1");
    expect(corner?.boxes).toHaveLength(2);
    const body = data.groups.find((group) => group.key === "body");
    expect(body).toBeDefined();
    let topFaces = 0;
    for (let index = 0; index < body!.normals.length; index += 3) {
      if (body!.normals[index + 2] > 0.99) topFaces += 1;
    }
    expect(topFaces).toBeGreaterThan(0);
    expect(
      body!.positions.every((value) => Number.isFinite(value)),
    ).toBe(true);
  });

  it("строит прямую кухню без углового модуля", () => {
    const data = buildThreeKitchen(directKitchen());
    expect(data.modules.map((item) => item.id).sort()).toEqual(["b1", "b2", "u1"]);
    expect(data.modules.some((item) => item.type === "corner")).toBe(false);
    expect(data.groups.length).toBeGreaterThan(0);
  });

  it("использует плитку из tile-конфига", () => {
    const data = buildThreeKitchen(cornerKitchen(), {
      formatId: "wall-20-60",
      patternId: "brick",
      colorId: "dkv-formwork-white",
    });
    expect(data.groups.some((group) => group.key === "tile")).toBe(true);
    expect(data.groups.some((group) => group.key === "grout")).toBe(true);
    const tile = data.materials.find((material) => material.key === "tile");
    expect(tile?.mapUrl).toBe(
      "/textures/tiles/dkv-formwork-white-atlas.jpg",
    );
    expect(tile?.normalMapUrl).toBe(
      "/textures/tiles/dkv-formwork-white-atlas-normal.jpg",
    );
  });

  it("фотоколлекция плитки: карта и repeat по фактическому размеру", () => {
    const data = buildThreeKitchen(cornerKitchen(), {
      // Формат намеренно чужой: коллекция фиксирует свой 60×120.
      formatId: "mosaic-2",
      patternId: "grid",
      colorId: "dkv-ametis-stone",
    });
    const tile = data.materials.find((material) => material.key === "tile");
    expect(tile?.color).toBe("#ffffff");
    expect(tile?.mapUrl).toBe(
      "/textures/tiles/dkv-ametis-stone-atlas.jpg",
    );
    expect(tile?.normalMapUrl).toBe(
      "/textures/tiles/dkv-ametis-stone-atlas-normal.jpg",
    );
    // UV разложены по ячейкам атласа, repeat не нужен.
    expect(tile?.textureRepeat).toEqual([1, 1]);
    const grout = data.materials.find((material) => material.key === "grout");
    expect(grout?.color).toBe("#a08f79");
  });

  it("LED даёт световые точки, но не ломает сцену", () => {
    const data = buildThreeKitchen(cornerKitchen());
    expect(data.lights.length).toBeGreaterThan(0);
    expect(data.lights.every((light) => Number.isFinite(light.x))).toBe(true);
    expect(data.groups.some((group) => group.key === "led")).toBe(true);
  });

  it("техника получает отдельные материалы appliance/hobRing", () => {
    const data = buildThreeKitchen(kitchen([
      makeKitchenModule("sink", { id: "sink", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("hob", { id: "hob", width: 60, height: 85, depth: 55.8 }),
    ]));
    expect(data.groups.some((group) => group.key === "appliance")).toBe(true);
    expect(data.groups.some((group) => group.key === "hobRing")).toBe(true);
    expect(data.materials.some((material) => material.key === "appliance")).toBe(true);
    expect(data.materials.some((material) => material.key === "hobRing")).toBe(true);
  });

  it("дерево и камень получают PBR-карты из открытых источников", () => {
    const base = kitchen([
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const data = buildThreeKitchen({
      ...base,
      bodyFinish: "oak",
      facadeMaterial: "veneer",
      facadeFinish: "walnut",
      countertop: "quartz",
    });
    const facade = data.materials.find((material) => material.key === "facade")!;
    const body = data.materials.find((material) => material.key === "body")!;
    const counter = data.materials.find((material) => material.key === "counter")!;
    expect(facade.mapUrl).toBe("/textures/materials/wood066-color.jpg");
    expect(body.mapUrl).toBe("/textures/materials/wood066-color.jpg");
    expect(counter.mapUrl).toBe("/textures/materials/marble012-color.jpg");
    expect(facade.normalMapUrl).toBe("/textures/materials/wood066-normal.jpg");
    // У мрамора roughness-map почти чёрная (среднее 0.05–0.11): как
    // множитель она делала столешницу зеркалом. Для столешниц используем
    // постоянную roughness, normal-map остаётся.
    expect(counter.roughnessMapUrl).toBeUndefined();
  });

  it("пол получает текстуру ламината и поворот укладки", () => {
    const base = kitchen([
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const data = buildThreeKitchen({
      ...base,
      floor: {
        material: "laminate",
        finish: "lamplit-7876",
        layout: "diagonal",
      },
    });
    const floor = data.materials.find((material) => material.key === "floor")!;
    expect(floor.color).toBe("#ffffff");
    expect(floor.mapUrl).toBe(
      "/textures/floor/lamplit-7876-plank-tile.jpg",
    );
    expect(floor.normalMapUrl).toBe(
      "/textures/floor/lamplit-plank-normal.jpg",
    );
    expect(floor.normalScale).toBe(1.5);
    expect(floor.textureRepeat).toEqual([
      data.floorSize / 480,
      data.floorSize / 120,
    ]);
    expect(floor.textureRotationDeg).toBe(45);
  });

  it("подсветка даёт пятно на фартуке, зависящее от настроек", () => {
    const base = directKitchen();
    const warmLow = buildThreeKitchen({
      ...base,
      lighting: {
        ...base.lighting,
        colorTemp: 2700,
        powerPerMeter: 4.8,
        diffuser: "clear",
      },
    });
    const coolHigh = buildThreeKitchen({
      ...base,
      lighting: {
        ...base.lighting,
        colorTemp: 6000,
        powerPerMeter: 19.2,
        diffuser: "frosted",
      },
    });
    expect(warmLow.ledWash).not.toBeNull();
    expect(coolHigh.ledWash).not.toBeNull();
    expect(warmLow.ledWash!.positions.length).toBeGreaterThan(8);
    expect(warmLow.ledWash!.color).toBe("#ffd0a0");
    expect(coolHigh.ledWash!.color).toBe("#e9f1ff");
    expect(coolHigh.ledWash!.opacity).toBeGreaterThan(
      warmLow.ledWash!.opacity,
    );
    expect(warmLow.ledWash!.spread).toBeCloseTo(0.62, 6);
    expect(coolHigh.ledWash!.spread).toBeCloseTo(0.62, 6);
  });

  it("рассеиватель не меняет визуал, профиль меняет положение и поток", () => {
    const base = directKitchen();
    const clear = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, diffuser: "clear" },
    });
    const frosted = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, diffuser: "frosted" },
    });
    expect(clear.ledWash).toEqual(frosted.ledWash);
    expect(clear.ledCounter).toEqual(frosted.ledCounter);

    const surface = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, profile: "surface" },
    });
    const recessed = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, profile: "recessed" },
    });
    const corner = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, profile: "corner" },
    });
    // Накладной/врезной — на середине глубины (35 / 2 = 17.5),
    // угловой — у стены.
    expect(surface.lights[0].y).toBeCloseTo(17.5, 5);
    expect(recessed.lights[0].y).toBeCloseTo(17.5, 5);
    expect(corner.lights[0].y).toBeLessThan(2);
    // Накладной выступает ниже врезного.
    expect(surface.lights[0].z).toBeLessThan(recessed.lights[0].z);
    // Угловой сильнее засвечивает фартук, врезной слабее накладного.
    expect(corner.ledWash!.opacity).toBeGreaterThan(surface.ledWash!.opacity);
    expect(recessed.ledWash!.opacity).toBeLessThan(
      surface.ledWash!.opacity,
    );
    expect(corner.ledWash!.spread).toBeGreaterThan(
      surface.ledWash!.spread,
    );
    expect(recessed.ledWash!.spread).toBeLessThan(
      surface.ledWash!.spread,
    );
    expect(surface.ledCounter).not.toBeNull();
    expect(corner.ledCounter).not.toBeNull();
    expect(surface.ledCounter!.positions.length).toBeGreaterThan(8);
  });

  it("МДФ Ultra M: дуб Крафт не тонируется цветом", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
      facadeMaterial: "mdf",
      facadeFinish: "lmdf-k003",
    });
    const facade = data.materials.find(
      (material) => material.key === "facade",
    )!;
    expect(facade.color).toBe("#ffffff");
    expect(facade.mapUrl).toBe(
      "/textures/materials/lamplit-k003pw.jpg",
    );
  });

  it("декор столешницы ЛамПлит использует свою карту", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
      countertop: "compact_hpl",
      countertopFinish: "lamplit-ct-sonoma-light",
    });
    const counter = data.materials.find(
      (material) => material.key === "counter",
    )!;
    expect(counter.color).toBe("#ffffff");
    expect(counter.mapUrl).toBe(
      "/textures/materials/lamplit-ct-3025_sonoma_light.jpg",
    );
  });

  it("древесный декор ЛамПлит не тонируется цветом материала", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("wall", {
          id: "w1",
          width: 60,
          height: 72,
          depth: 35,
        }),
      ]),
      bodyFinish: "lamplit-3025pr",
      facadeMaterial: "ldsp",
      facadeFinish: "lamplit-3025pr",
    });
    const body = data.materials.find((material) => material.key === "body")!;
    const facade = data.materials.find(
      (material) => material.key === "facade",
    )!;
    expect(body.color).toBe("#ffffff");
    expect(facade.color).toBe("#ffffff");
    expect(body.mapUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
    expect(facade.mapUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
  });

  it("плитка фартука с микрофаской: 0.2–0.3 см, без ухода в стену", () => {
    const data = buildThreeKitchen(
      kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("wall", {
          id: "w1",
          width: 60,
          height: 72,
          depth: 35,
        }),
      ]),
    );
    const tile = data.groups.find((group) => group.key === "tile");
    expect(tile).toBeTruthy();
    const ys: number[] = [];
    for (let index = 1; index < tile!.positions.length; index += 3) {
      ys.push(tile!.positions[index]);
    }
    // Базовая плоскость 0.2 см, приподнятая середина 0.3 см (фаска 1 мм);
    // ни одна грань не уходит в стену.
    expect(Math.min(...ys)).toBeGreaterThan(0.19);
    expect(Math.max(...ys)).toBeLessThanOrEqual(0.301);
    expect(new Set(ys.map((y) => y.toFixed(2))).size).toBeGreaterThan(1);
  });

  it("цоколь в WebGL выступает назад от фронта, а не за него", () => {
    const data = buildThreeKitchen(
      kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
    );
    const plinth = data.groups.find((group) => group.key === "plinth");
    expect(plinth).toBeTruthy();
    const ys: number[] = [];
    for (let index = 1; index < plinth!.positions.length; index += 3) {
      ys.push(plinth!.positions[index]);
    }
    // Передняя плоскость 55.8 − 5 + 1.6 + 0.2 = 52.6;
    // задняя — у ножек, 51.0.
    expect(Math.max(...ys)).toBeCloseTo(52.6, 5);
    expect(Math.min(...ys)).toBeCloseTo(51.0, 5);
  });

  it("без подсветки пятна нет", () => {
    const data = buildThreeKitchen({
      ...directKitchen(),
      underCabinetLighting: false,
    });
    expect(data.ledWash).toBeNull();
  });

  it("3D-стена продлена выше верхнего ряда, чтобы не было обрыва фона", () => {
    const data = buildThreeKitchen(cornerKitchen());
    const wall = data.groups.find((group) => group.key === "wall")!;
    let maxZ = -Infinity;
    for (let index = 2; index < wall.positions.length; index += 3) {
      maxZ = Math.max(maxZ, wall.positions[index]);
    }
    expect(maxZ).toBeGreaterThan(300);
  });

  it("не зависит от ориентации и не содержит NaN", () => {
    for (const orientation of [0, 90, 180, 270] as const) {
      const data = buildThreeKitchen(kitchen([
        makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
        makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
      ], orientation));
      for (const group of data.groups) {
        expect(group.positions.every((value) => Number.isFinite(value))).toBe(true);
        expect(group.normals.every((value) => Number.isFinite(value))).toBe(true);
      }
    }
  });

  it("фототекстуры не тонируются hex-цветом: база белая", () => {
    const base = kitchen([
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const data = buildThreeKitchen({
      ...base,
      bodyFinish: "oak",
      facadeMaterial: "veneer",
      facadeFinish: "walnut",
      countertop: "quartz",
    });
    for (const key of ["facade", "body", "counter", "floor"]) {
      const material = data.materials.find((item) => item.key === key)!;
      expect(material.mapUrl).toBeTruthy();
      expect(material.color).toBe("#ffffff");
    }
  });

  it("лак и физика материалов: clearcoat у МДФ/кварца, анизотропия металла", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
      facadeMaterial: "mdf_pvc",
      facadeFinish: "0101SM",
      countertop: "quartz",
    });
    const facade = data.materials.find((item) => item.key === "facade")!;
    const counter = data.materials.find((item) => item.key === "counter")!;
    const metal = data.materials.find((item) => item.key === "metal")!;
    expect(facade.clearcoat).toBeGreaterThan(0);
    expect(counter.clearcoat).toBeGreaterThan(0);
    expect(counter.clearcoatRoughness).toBeGreaterThanOrEqual(0.2);
    expect(counter.roughness).toBeGreaterThanOrEqual(0.28);
    expect(facade.clearcoat).toBeLessThanOrEqual(0.16);
    expect(facade.roughness).toBeGreaterThanOrEqual(0.4);
    expect(metal.anisotropy).toBeGreaterThan(0);
    expect(metal.metalness).toBeGreaterThan(0.9);
  });

  it("плитка — сатин: без лакового блика и с рабочей roughness", () => {
    const data = buildThreeKitchen(cornerKitchen(), {
      formatId: "wall-25-60",
      patternId: "grid",
      colorId: "dkv-katana-white",
    });
    const tile = data.materials.find((item) => item.key === "tile")!;
    expect(tile.clearcoat).toBeLessThanOrEqual(0.1);
    expect(tile.roughness).toBeGreaterThanOrEqual(0.34);
  });

  it("нормаль плитки берётся из каталога, а не жёсткая 1.1", () => {
    const data = buildThreeKitchen(cornerKitchen(), {
      formatId: "mosaic-2",
      patternId: "grid",
      colorId: "dkv-ametis-stone",
    });
    const tile = data.materials.find((item) => item.key === "tile")!;
    expect(tile.normalScale).toBe(0.55);
  });

  it("фототекстура без normal-карты получает производную нормаль", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
      bodyFinish: "lamplit-3025pr",
      facadeMaterial: "ldsp",
      facadeFinish: "lamplit-3025pr",
    });
    for (const key of ["body", "facade"]) {
      const material = data.materials.find((item) => item.key === key)!;
      expect(material.mapUrl).toBeTruthy();
      expect(material.normalMapUrl).toBeUndefined();
      expect(material.deriveNormal).toBe(true);
    }
  });

  it("3D: фактическая толщина фасада и кромка", () => {
    const base = kitchen([
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const data = buildThreeKitchen(base);
    const thickness = base.facadeThickness / 10;
    const facade = data.groups.find((group) => group.key === "facade")!;
    let maxY = -Infinity;
    for (let index = 1; index < facade.positions.length; index += 3) {
      maxY = Math.max(maxY, facade.positions[index]);
    }
    expect(maxY).toBeCloseTo(55.8 + thickness, 5);
    const edge = data.groups.find((group) => group.key === "edge");
    expect(edge).toBeDefined();
    expect(edge!.positions.length).toBeGreaterThan(0);
    const edgeBand = data.groups.find((group) => group.key === "edgeBand");
    expect(edgeBand).toBeDefined();
    expect(edgeBand!.positions.length).toBeGreaterThan(0);
    const bodyEdgeBand = data.groups.find(
      (group) => group.key === "bodyEdgeBand",
    );
    expect(bodyEdgeBand).toBeDefined();
    expect(bodyEdgeBand!.positions.length).toBeGreaterThan(0);
    expect(data.materials.some((material) => material.key === "edge")).toBe(true);
    expect(data.modules[0].boxes[0].y1).toBeCloseTo(55.8 + thickness, 5);
  });

  it("3D: кромка корпуса — в цвет корпуса, а не фасада", () => {
    const data = buildThreeKitchen({
      ...cornerKitchen(),
      bodyFinish: "lamplit-3025pr",
      facadeMaterial: "mdf",
      facadeFinish: "lmdf-101sm",
    });
    const bodyEdgeBand = data.materials.find(
      (material) => material.key === "bodyEdgeBand",
    )!;
    const edgeBand = data.materials.find(
      (material) => material.key === "edgeBand",
    )!;
    const group = data.groups.find((item) => item.key === "bodyEdgeBand")!;
    expect(bodyEdgeBand.color.toLowerCase()).toBe("#c1a890");
    expect(edgeBand.color.toLowerCase()).toBe("#f5f3ee");
    expect(bodyEdgeBand.color).not.toBe(edgeBand.color);
    expect(group.positions.length).toBeGreaterThan(0);
  });

  it("selection-боксы угла не выходят за корпус и не наезжают на соседа", () => {
    const base = cornerKitchen();
    const data = buildThreeKitchen(base);
    const t = base.facadeThickness / 10;
    const wc = data.modules.find((item) => item.id === "wc1")!;
    expect(wc.boxes).toHaveLength(2);
    // main: ширина корпуса 90, вперёд только Y.
    expect(wc.boxes[0].x1).toBeCloseTo(90, 5);
    expect(wc.boxes[0].y1).toBeCloseTo(35 + t, 5);
    // side: глубина корпуса 90, вперёд только X.
    expect(wc.boxes[1].x1).toBeCloseTo(35 + t, 5);
    expect(wc.boxes[1].y1).toBeCloseTo(90, 5);
  });

  it("L-крышка угла не заходит под фасад (нет z-fighting с торцом)", () => {
    const base = cornerKitchen();
    const data = buildThreeKitchen(base);
    const t = base.facadeThickness / 10;
    const body = data.groups.find((group) => group.key === "body")!;
    const wc = data.modules.find((item) => item.id === "wc1")!;
    const z1 = wc.boxes[0].z1;
    const tm = 35; // корпус main по Y
    const ts = 35; // корпус side по X
    const pos = body.positions;
    const idx = body.indices;
    const verts = new Map<string, { x: number; y: number; z: number }>();
    for (let i = 0; i < idx.length; i += 3) {
      const ids = [idx[i], idx[i + 1], idx[i + 2]];
      const zs = ids.map((id) => pos[id * 3 + 2]);
      if (Math.min(...zs) < z1 - t - 0.1) continue; // не верхняя плоскость (L утоплена на t)
      for (const id of ids) {
        const key = `${pos[id * 3]},${pos[id * 3 + 1]},${pos[id * 3 + 2]}`;
        verts.set(key, { x: pos[id * 3], y: pos[id * 3 + 1], z: pos[id * 3 + 2] });
      }
    }
    expect(verts.size).toBeGreaterThanOrEqual(6);
    for (const v of verts.values()) {
      if (v.x > ts + 0.001) expect(v.y).toBeLessThanOrEqual(tm + 0.001);
      if (v.y > tm + 0.001) expect(v.x).toBeLessThanOrEqual(ts + 0.001);
    }
    expect(t).toBeGreaterThan(0);
  });

  it("цоколь в цвет корпуса, ручки чёрные", () => {
    const data = buildThreeKitchen({
      ...kitchen([
        makeKitchenModule("base", {
          id: "b",
          width: 60,
          height: 85,
          depth: 55.8,
        }),
      ]),
      bodyFinish: "lamplit-3025pr",
    });
    const plinth = data.materials.find((item) => item.key === "plinth")!;
    const handle = data.materials.find((item) => item.key === "handle")!;
    expect(plinth.color).toBe("#ffffff");
    expect(plinth.mapUrl).toBe(
      "/textures/materials/lamplit-3025pr.jpg",
    );
    expect(handle.color).toBe("#1c1b19");
    expect(handle.metalness).toBeGreaterThan(0.5);
  });

  it("пол — лицевая плоскость, стены двусторонние", () => {
    const data = buildThreeKitchen(cornerKitchen());
    const floor = data.materials.find((item) => item.key === "floor")!;
    const wall = data.materials.find((item) => item.key === "wall")!;
    expect(floor.side).toBe("front");
    expect(wall.side).toBeUndefined();
  });
});
