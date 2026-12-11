import { describe, expect, it } from "vitest";

import { defaultKitchen, makeKitchenModule, normalizeKitchen } from "./defaults";
import type { KitchenModule } from "./types";
import { buildAxonometricScene } from "./axonometric";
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

const cornerKitchen = (orientation?: 0 | 90 | 180 | 270) =>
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
  ], orientation);

const directKitchen = () =>
  kitchen([
    makeKitchenModule("base", { id: "b1", width: 60, height: 85, depth: 55.8 }),
    makeKitchenModule("base", { id: "b2", width: 50, height: 85, depth: 55.8 }),
    makeKitchenModule("wall", { id: "u1", width: 60, height: 72, depth: 35 }),
  ]);

describe("Three.js geometry adapter", () => {
  it("создаёт отдельные материалы по уровням", () => {    const config = normalizeKitchen({
      ...directKitchen(),
      levelFinishes: {
        upper: {
          bodyFinish: "lamplit-162pe",
          facadeFinish: "lmdf-162pe",
        },
      },
    });
    const data = buildThreeKitchen(config);
    const keys = new Set(data.materials.map((item) => item.key));
    expect(keys.has("facade:upper")).toBe(true);
    expect(keys.has("edge:upper")).toBe(true);
    expect(keys.has("body:upper")).toBe(true);
    expect(keys.has("bodyEdgeBand:upper")).toBe(true);
    expect(data.groups.some((group) => group.key === "facade:upper")).toBe(
      true,
    );
    expect(data.groups.some((group) => group.key === "body:upper")).toBe(true);
  });

  it("антресоль получает материалы уровня mezzanine", () => {
    const config = normalizeKitchen({
      ...kitchen([
        makeKitchenModule("base", { id: "mb", width: 60, height: 85, depth: 55.8 }),
        makeKitchenModule("wall", {
          id: "mw",
          width: 60,
          height: 72,
          depth: 35,
          mezzanine: { shelves: 1 },
        }),
      ]),
      levelFinishes: {
        mezzanine: {
          bodyFinish: "lamplit-162pe",
          facadeFinish: "lmdf-162pe",
        },
      },
    });
    const data = buildThreeKitchen(config);
    const keys = new Set(data.materials.map((item) => item.key));
    expect(keys.has("facade:mezzanine")).toBe(true);
    expect(keys.has("edge:mezzanine")).toBe(true);
    expect(keys.has("body:mezzanine")).toBe(true);
    expect(data.groups.some((group) => group.key === "facade:mezzanine")).toBe(
      true,
    );
  });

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

  it("тёмные торцы и полоса стоят у лицевой плоскости фасада", () => {
    const config = directKitchen();
    const data = buildThreeKitchen(config);
    const reveal = data.groups.find((group) => group.key === "reveal");
    expect(reveal).toBeDefined();
    const thickness = config.facadeThickness / 10;
    const bodyDepth = 55.8;
    const ys = reveal!.positions.filter((_, index) => index % 3 === 1);
    const maxY = Math.max(...ys);
    const minY = Math.min(...ys);
    // Тёмный торец доходит до лицевой плоскости панели.
    expect(
      ys.some((y) => Math.abs(y - (bodyDepth + thickness)) < 1e-6),
    ).toBe(true);
    // Полоса в зазоре — на 1 мм впереди этой плоскости, чтобы её не
    // перекрывали торцы и фаска створок на косом угле.
    expect(maxY).toBeCloseTo(bodyDepth + thickness + 0.1, 5);
    expect(
      ys.some((y) => Math.abs(y - (bodyDepth + thickness + 0.1)) < 1e-6),
    ).toBe(true);
    // Тёмный торец идёт на всю глубину 19 мм, но только у соседнего фасада.
    expect(minY).toBeCloseTo(bodyDepth, 5);
    const material = data.materials.find((item) => item.key === "reveal");
    expect(material?.color).toBe("#4a4640");
    /*
     * Внутренний торец створки у стыка уходит в тёмную группу, а не в
     * обычную кромку: иначе светлый торец перекрывает полосу в зазоре.
     */
    const edge = data.groups.find((group) => group.key === "edge")!;
    const hasSideAt = (group: typeof edge, x: number) => {
      for (let t = 0; t + 2 < group.indices.length; t += 3) {
        const ids = [
          group.indices[t],
          group.indices[t + 1],
          group.indices[t + 2],
        ];
        if (
          !ids.every(
            (id) => Math.abs(group.positions[id * 3] - x) < 1e-6,
          )
        ) {
          continue;
        }
        const nx =
          ids.reduce((sum, id) => sum + group.normals[id * 3], 0) / 3;
        if (Math.abs(nx) > 0.99) return true;
      }
      return false;
    };
    expect(hasSideAt(edge, 59.9)).toBe(false);
    expect(hasSideAt(reveal!, 59.9)).toBe(true);
    expect(hasSideAt(edge, 60.1)).toBe(false);
    expect(hasSideAt(reveal!, 60.1)).toBe(true);
    const edgeBand = data.groups.find((group) => group.key === "edgeBand")!;
    expect(hasSideAt(edgeBand, 59.9)).toBe(false);
    expect(hasSideAt(edgeBand, 60.1)).toBe(false);
  });

  it("щель пенала с техникой — тёмная полоса светлее чёрного фронта", () => {
    const config = kitchen([
      makeKitchenModule("tall", {
        id: "pannal",
        width: 60,
        height: 230,
        depth: 55.8,
        pannalOven: true,
        pannalOvenPosition: "low",
        pannalMicrowave: true,
      }),
    ]);
    const data = buildThreeKitchen(config);
    const gap = data.materials.find((item) => item.key === "applianceGap");
    expect(gap?.color).toBe("#4a4640");
    const group = data.groups.find((item) => item.key === "applianceGap");
    expect(group).toBeDefined();
    expect(group!.positions.length).toBeGreaterThan(0);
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
    // ambientCG Wood066 бесшовный — зеркалить не нужно.
    expect(facade.textureMirrored).toBe(false);
    expect(body.textureMirrored).toBe(false);
    // У мрамора roughness-map почти чёрная (среднее 0.05–0.11): как
    // множитель она делала столешницу зеркалом. Для столешниц используем
    // постоянную roughness, normal-map остаётся.
    expect(counter.roughnessMapUrl).toBeUndefined();
  });

  it("небесшовные карты фасада/корпуса зеркалятся, пол — нет", () => {
    const base = kitchen([
      makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
    ]);
    const procedural = buildThreeKitchen({
      ...base,
      bodyFinish: "lamplit-101sm",
      facadeMaterial: "mdf_pvc",
      facadeFinish: "lmdf-101sm",
    });
    expect(
      procedural.materials.find((material) => material.key === "facade")
        ?.textureMirrored,
    ).toBe(true);
    expect(
      procedural.materials.find((material) => material.key === "facade")
        ?.textureRepeat,
    ).toEqual([0.36, 0.36]);
    expect(
      procedural.materials.find((material) => material.key === "body")
        ?.textureMirrored,
    ).toBe(true);

    const photo = buildThreeKitchen({
      ...base,
      bodyFinish: "lamplit-3025pr",
      facadeMaterial: "mdf_pvc",
      facadeFinish: "lmdf-3025pr",
    });
    expect(
      photo.materials.find((material) => material.key === "facade")
        ?.textureMirrored,
    ).toBe(true);
    expect(
      photo.materials.find((material) => material.key === "body")
        ?.textureMirrored,
    ).toBe(true);
    // Пол и плитка живут на своих тайлах — их не зеркалим.
    expect(
      photo.materials.find((material) => material.key === "floor")
        ?.textureMirrored,
    ).toBeUndefined();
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
    expect(clear.ledCounters).toEqual(frosted.ledCounters);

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
    // Накладной/врезной — в передней трети глубины: монтаж 35 × 0.82 = 28.7,
    // плюс смещение центра диффузора 0.55.
    expect(surface.lights[0].y).toBeCloseTo(29.25, 5);
    expect(recessed.lights[0].y).toBeCloseTo(28.7, 5);
    expect(corner.lights[0].y).toBeLessThan(2);
    // Накладной выступает ниже врезного.
    expect(surface.lights[0].z).toBeLessThan(recessed.lights[0].z);
    // Цель света: накладной/угловой — к стене, врезной — вниз.
    expect(surface.lights[0].target.y).toBeLessThan(surface.lights[0].y);
    expect(recessed.lights[0].target.y).toBeCloseTo(
      recessed.lights[0].y,
      5,
    );
    expect(corner.lights[0].target.y).toBeCloseTo(0, 5);
    // Линейный источник: ширина = длине прогона, высота = диффузору.
    expect(surface.lights[0].width).toBeCloseTo(60, 5);
    expect(surface.lights[0].height).toBeCloseTo(1.2, 5);
    expect(surface.lights[0].intensity).toBeGreaterThan(0);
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
    expect(surface.ledCounters.length).toBeGreaterThan(0);
    expect(corner.ledCounters.length).toBeGreaterThan(0);
    expect(surface.ledCounters[0].positions.length).toBeGreaterThan(8);
    expect(surface.ledCounters[0].peak).toBeCloseTo(28.7 / 60, 3);
  });

  it("градиент пятна на столешнице идёт от стены к передней кромке", () => {
    const data = buildThreeKitchen(
      kitchen([
        makeKitchenModule("base", { id: "b1", width: 60 }),
        makeKitchenModule("wall", {
          id: "w1",
          width: 60,
          height: 72,
          depth: 35,
        }),
      ]),
    );
    const counter = data.ledCounters[0];
    expect(counter.peak).toBeCloseTo(28.7 / 60, 3);
    const vertex = (x: number, y: number) => {
      for (let index = 0; index < counter.positions.length / 3; index += 1) {
        if (
          Math.abs(counter.positions[index * 3] - x) < 1e-6 &&
          Math.abs(counter.positions[index * 3 + 1] - y) < 1e-6
        ) {
          return { u: counter.uvs[index * 2], v: counter.uvs[index * 2 + 1] };
        }
      }
      return null;
    };
    // v зависит от глубины, а не от положения вдоль прогона.
    expect(vertex(0, 0)!.v).toBeCloseTo(0, 5);
    expect(vertex(0, 60)!.v).toBeCloseTo(1, 5);
    expect(vertex(60, 0)!.v).toBeCloseTo(0, 5);
    expect(vertex(60, 60)!.v).toBeCloseTo(1, 5);
  });

  it("пятно не висит над вырезом мойки", () => {
    const cfg = kitchen([
      makeKitchenModule("sink", { id: "sk", width: 60 }),
      makeKitchenModule("wall", {
        id: "w1",
        width: 60,
        height: 72,
        depth: 35,
      }),
    ]);
    const scene = buildAxonometricScene(cfg);
    const basin = scene.faces.filter((face) => face.role === "sinkInner");
    expect(basin.length).toBeGreaterThan(0);
    const xs = basin.flatMap((face) =>
      face.modelPoints.map((point) => point.x),
    );
    const ys = basin.flatMap((face) =>
      face.modelPoints.map((point) => point.y),
    );
    const opening = {
      x0: Math.min(...xs),
      x1: Math.max(...xs),
      y0: Math.min(...ys),
      y1: Math.max(...ys),
    };
    const data = buildThreeKitchen(cfg);
    expect(data.ledCounters.length).toBeGreaterThan(0);
    for (const counter of data.ledCounters) {
      for (let index = 0; index < counter.indices.length; index += 3) {
        const a = counter.indices[index];
        const b = counter.indices[index + 1];
        const c = counter.indices[index + 2];
        const cx =
          (counter.positions[a * 3] +
            counter.positions[b * 3] +
            counter.positions[c * 3]) /
          3;
        const cy =
          (counter.positions[a * 3 + 1] +
            counter.positions[b * 3 + 1] +
            counter.positions[c * 3 + 1]) /
          3;
        const inside =
          cx > opening.x0 + 0.01 &&
          cx < opening.x1 - 0.01 &&
          cy > opening.y0 + 0.01 &&
          cy < opening.y1 - 0.01;
        expect(inside).toBe(false);
      }
    }
  });

  it("смежные верхние шкафы дают один линейный источник", () => {
    const data = buildThreeKitchen(
      kitchen([
        makeKitchenModule("base", {
          id: "b1",
          width: 120,
          height: 85,
          depth: 55.8,
        }),
        makeKitchenModule("wall", {
          id: "w1",
          width: 60,
          height: 72,
          depth: 35,
        }),
        makeKitchenModule("wall", {
          id: "w2",
          width: 50,
          height: 72,
          depth: 35,
        }),
      ]),
    );
    expect(data.lights).toHaveLength(1);
    expect(data.lights[0].width).toBeCloseTo(110, 5);
    expect(data.lights[0].axis).toBe("x");
    expect(data.lights[0].height).toBeCloseTo(1.2, 5);
  });

  it("угловой верхний модуль получает светильник на глубине профиля", () => {
    const base = cornerKitchen();
    const surface = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, profile: "surface" },
    });
    // Основная нога: прогон углового модуля сливается с соседним шкафом.
    const main = surface.lights.find((light) => light.id.includes("wc1:main"));
    expect(main).toBeDefined();
    expect(main!.axis).toBe("x");
    expect(main!.y).toBeCloseTo(29.25, 5);
    // Прогон доходит до угла и сливается с соседним шкафом: 27.9…150.
    expect(main!.width).toBeCloseTo(122.1, 5);
    // Сторона B: второй прогон под угловым модулем.
    const side = surface.lights.find((light) => light.id.includes("wc1:side"));
    expect(side).toBeDefined();
    expect(side!.axis).toBe("y");
    expect(side!.x).toBeCloseTo(29.25, 5);

    const corner = buildThreeKitchen({
      ...base,
      lighting: { ...base.lighting, profile: "corner" },
    });
    for (const light of corner.lights.filter((item) =>
      item.id.includes("wc1"),
    )) {
      expect(light.profile).toBe("corner");
      expect(light.axis === "x" ? light.y : light.x).toBeLessThan(2);
    }
  });

  it("угловое пятно на столешнице доходит до угла", () => {
    const data = buildThreeKitchen(cornerKitchen());
    const hasCorner = data.ledCounters.some((counter) => {
      for (let index = 0; index < counter.positions.length; index += 3) {
        if (
          Math.abs(counter.positions[index]) < 1e-6 &&
          Math.abs(counter.positions[index + 1]) < 1e-6
        ) {
          return true;
        }
      }
      return false;
    });
    expect(hasCorner).toBe(true);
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

  it("линии швов строятся для screen-space маски", () => {
    const data = buildThreeKitchen(directKitchen());
    expect(data.gapLines.length).toBeGreaterThan(0);
    for (const line of data.gapLines) {
      expect(Number.isFinite(line.a.x + line.a.y + line.a.z)).toBe(true);
      expect(Number.isFinite(line.b.x + line.b.y + line.b.z)).toBe(true);
    }
    expect(
      data.materials.find((item) => item.key === "reveal")?.depthWrite,
    ).toBe(false);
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

  it("опоры — матовый белый пластик без металлического блеска", () => {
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
    const support = data.materials.find((item) => item.key === "support")!;
    expect(support).toBeTruthy();
    expect(support.color?.toLowerCase()).toBe("#f4f2ee");
    expect(support.metalness).toBe(0);
    expect(support.roughness).toBeGreaterThanOrEqual(0.6);
    expect(support.envMapIntensity ?? 0).toBeLessThanOrEqual(0.4);
  });

  it("ручки — матовый чёрный без серебристых отражений", () => {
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
    const handle = data.materials.find((item) => item.key === "handle")!;
    expect(handle).toBeTruthy();
    expect(handle.metalness).toBe(0);
    expect(handle.roughness).toBeGreaterThanOrEqual(0.8);
    expect(handle.envMapIntensity ?? 0).toBeLessThanOrEqual(0.05);
    expect(handle.emissiveIntensity ?? 0).toBeGreaterThan(0);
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

  it("3D: ручка прижата тыльной плоскостью к фасаду, а не висит перед ним", () => {
    const config = {
      ...kitchen([
        makeKitchenModule("base", { id: "b", width: 60, height: 85, depth: 55.8 }),
      ]),
      handle: "bar" as const,
    };
    const data = buildThreeKitchen(config);
    const thickness = config.facadeThickness / 10;
    const handle = data.groups.find((group) => group.key === "handle")!;
    expect(handle).toBeDefined();
    let minY = Infinity;
    let maxY = -Infinity;
    for (let index = 1; index < handle.positions.length; index += 3) {
      minY = Math.min(minY, handle.positions[index]);
      maxY = Math.max(maxY, handle.positions[index]);
    }
    const front = 55.8 + thickness;
    // Тыл утоплен на 0,2 мм в фасад, лицо выступает на 1,3 см.
    expect(minY).toBeCloseTo(front - 0.02, 5);
    expect(maxY).toBeCloseTo(front + 1.3, 5);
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
    expect(handle.color).toBe("#050505");
    expect(handle.metalness).toBe(0);
  });

  it("комната: пол ограничен стенами, высота не ниже 260", () => {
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
    expect(data.room.half).toBeGreaterThanOrEqual(280);
    expect(data.room.half).toBeLessThanOrEqual(480);
    expect(data.room.height).toBeGreaterThanOrEqual(260);
    expect(data.floorSize).toBeGreaterThanOrEqual(data.room.half * 2);
  });

  it("комната содержит кухню при любой ориентации", () => {
    for (const orientation of [0, 90, 180, 270] as const) {
      const data = buildThreeKitchen(cornerKitchen(orientation));
      const { sizeX, sizeZ, wallX, wallZ } = data.room;
      const c = data.bounds.center;
      const wallWorldX = 2 * c.x - wallX;
      const dirX = Math.sign(c.x - wallWorldX) || -1;
      const sideInner = wallWorldX - dirX * 0.4;
      const opposite = sideInner + dirX * sizeX;
      const x0 = Math.min(sideInner, opposite);
      const x1 = Math.max(sideInner, opposite);
      const dirZ = Math.sign(-c.y - wallZ) || -1;
      const backInner = wallZ - dirZ * 0.4;
      const front = backInner + dirZ * sizeZ;
      const z0 = Math.min(backInner, front);
      const z1 = Math.max(backInner, front);
      expect(x0).toBeLessThanOrEqual(2 * c.x - data.bounds.max.x + 1e-6);
      expect(x1).toBeGreaterThanOrEqual(2 * c.x - data.bounds.min.x - 1e-6);
      expect(z0).toBeLessThanOrEqual(-data.bounds.max.y + 1e-6);
      expect(z1).toBeGreaterThanOrEqual(-data.bounds.min.y - 1e-6);
    }
  });

  it("длинная угловая кухня целиком помещается в комнату", () => {
    const longKitchen = kitchen([
      makeKitchenModule("corner", { id: "c1", width: 90, depth: 55.8 }),
      makeKitchenModule("base", { id: "m1", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("base", { id: "m2", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("base", { id: "m3", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("base", { id: "m4", width: 60, height: 85, depth: 55.8 }),
      makeKitchenModule("base", { id: "s1", width: 60, height: 85, depth: 55.8, row: "side" }),
      makeKitchenModule("base", { id: "s2", width: 60, height: 85, depth: 55.8, row: "side" }),
    ]);
    const data = buildThreeKitchen(longKitchen);
    const c = data.bounds.center;
    const { wallX, wallZ, sizeX, sizeZ } = data.room;
    const wallWorldX = 2 * c.x - wallX;
    const dirX = Math.sign(c.x - wallWorldX) || -1;
    const sideInner = wallWorldX - dirX * 0.4;
    const x0 = Math.min(sideInner, sideInner + dirX * sizeX);
    const x1 = Math.max(sideInner, sideInner + dirX * sizeX);
    const dirZ = Math.sign(-c.y - wallZ) || -1;
    const backInner = wallZ - dirZ * 0.4;
    const z0 = Math.min(backInner, backInner + dirZ * sizeZ);
    const z1 = Math.max(backInner, backInner + dirZ * sizeZ);
    expect(x0).toBeLessThanOrEqual(2 * c.x - data.bounds.max.x + 1e-6);
    expect(x1).toBeGreaterThanOrEqual(2 * c.x - data.bounds.min.x - 1e-6);
    expect(z0).toBeLessThanOrEqual(-data.bounds.max.y + 1e-6);
    expect(z1).toBeGreaterThanOrEqual(-data.bounds.min.y - 1e-6);
  });

  it("угловая кухня встаёт в угол комнаты, прямая — по центру", () => {
    const cornerData = buildThreeKitchen(cornerKitchen());
    expect(cornerData.room.corner).toBe(true);
    const directData = buildThreeKitchen(directKitchen());
    expect(directData.room.corner).toBe(false);
  });

  it("пол — лицевая плоскость, отдельной L-стены больше нет", () => {
    const data = buildThreeKitchen(cornerKitchen());
    const floor = data.materials.find((item) => item.key === "floor")!;
    expect(floor.side).toBe("front");
    expect(data.groups.some((group) => group.key === "wall")).toBe(false);
  });
});
