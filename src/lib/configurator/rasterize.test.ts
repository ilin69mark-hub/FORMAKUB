import { describe, expect, it } from "vitest";

import { rasterizeFaces, type RasterFace } from "./rasterize";

interface FakeCanvas {
  width: number;
  height: number;
  getContext: () => {
    createImageData: (width: number, height: number) => ImageData;
    putImageData: (image: ImageData) => void;
  };
}

function render(faces: RasterFace[]): ImageData {
  let rendered: ImageData | null = null;
  const canvas: FakeCanvas = {
    width: 0,
    height: 0,
    getContext: () => ({
      createImageData: (width, height) => ({
        width,
        height,
        data: new Uint8ClampedArray(width * height * 4),
        colorSpace: "srgb",
      }) as ImageData,
      putImageData: (image) => {
        rendered = image;
      },
    }),
  };
  rasterizeFaces(
    canvas as unknown as HTMLCanvasElement,
    faces,
    { x: 0, y: 0, width: 10, height: 10 },
    { width: 20, height: 20 },
  );
  if (!rendered) throw new Error("нет изображения");
  return rendered;
}

function quad(
  fill: string,
  depth: number,
  corners: [number, number][],
  order = 0,
): RasterFace {
  return {
    points: corners.map(([x, y]) => ({ x, y })),
    vertexDepth: corners.map(() => depth),
    order,
    fill,
  };
}

function pixel(image: ImageData, x: number, y: number): [number, number, number, number] {
  const offset = (y * image.width + x) * 4;
  return [
    image.data[offset],
    image.data[offset + 1],
    image.data[offset + 2],
    image.data[offset + 3],
  ];
}

describe("z-buffer рендер «Угла»", () => {
  it("ближайшая по обратной глубине грань перекрывает дальнюю", () => {
    const image = render([
      quad("#ff0000", 0.1, [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ]),
      quad("#00ff00", 0.2, [
        [0, 0],
        [5, 0],
        [5, 5],
        [0, 5],
      ]),
    ]);
    expect(pixel(image, 3, 3)).toEqual([0, 255, 0, 255]);
    expect(pixel(image, 16, 16)).toEqual([255, 0, 0, 255]);
  });

  it("порядок роли решает копланарные панели поверх фасада", () => {
    const image = render([
      quad("#111111", 0.1, [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ], 3),
      quad("#eeeeee", 0.1, [
        [5, 5],
        [15, 5],
        [15, 15],
        [5, 15],
      ], 4),
    ]);
    expect(pixel(image, 10, 10)).toEqual([238, 238, 238, 255]);
  });

  it("прозрачная тень затемняет поверхность и не пишет глубину", () => {
    const image = render([
      quad("#ff0000", 0.1, [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ]),
      {
        ...quad("#000000", 0.1, [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ], 9),
        overlay: true,
        alphaGradient: [0.5, 0.5],
      },
    ]);
    const [red, green, blue, alpha] = pixel(image, 5, 5);
    expect(red).toBeLessThan(200);
    expect(red).toBeGreaterThan(90);
    expect(green).toBe(0);
    expect(blue).toBe(0);
    expect(alpha).toBe(255);
  });

  it("засветка не закрашивает вырез мойки", () => {
    const corners: [number, number][] = [
      [0, 0],
      [20, 0],
      [20, 20],
      [0, 20],
    ];
    const modelPoints = [
      { x: 0, y: 0, z: 0 },
      { x: 10, y: 0, z: 0 },
      { x: 10, y: 10, z: 0 },
      { x: 0, y: 10, z: 0 },
    ];
    const image = render([
      {
        ...quad("#000000", 0.1, corners),
        modelPoints,
      },
      {
        ...quad("#ffffff", 0.2, corners, 10),
        modelPoints,
        overlay: true,
        alpha: 0.5,
        alphaGradient: [0.5, 0.5],
        hole: { x0: 4, y0: 4, x1: 6, y1: 6 },
      },
    ]);
    // Внутри выреза — фон, снаружи — засветка.
    expect(pixel(image, 18, 17)).toEqual([0, 0, 0, 255]);
    expect(pixel(image, 2, 5)[0]).toBeGreaterThan(100);
  });

  it("обводка видимой грани попадает в пиксели", () => {
    const base = {
      ...quad("#ff0000", 0.1, [
        [0, 0],
        [20, 0],
        [20, 20],
        [0, 20],
      ]),
      stroke: "#000000",
    };
    const image = render([base]);
    const border = pixel(image, 0, 10);
    expect(border[0]).toBeLessThan(255);
    expect(border[3]).toBeGreaterThan(0);
  });
});
