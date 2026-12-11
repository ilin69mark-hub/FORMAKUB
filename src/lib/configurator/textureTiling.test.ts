import { describe, expect, it } from "vitest";

import { textureCenterFor, textureMirroredFor } from "./textureTiling";

describe("тайлинг текстур фасадов/корпуса", () => {
  it("небесшовные карты зеркалятся, бесшовные — нет", () => {
    expect(textureMirroredFor(undefined)).toBe(true);
    expect(textureMirroredFor(false)).toBe(true);
    expect(textureMirroredFor(true)).toBe(false);
  });

  it("center = 0.5 только при повороте", () => {
    expect(textureCenterFor(undefined)).toEqual([0, 0]);
    expect(textureCenterFor(0)).toEqual([0, 0]);
    expect(textureCenterFor(45)).toEqual([0.5, 0.5]);
    expect(textureCenterFor(-90)).toEqual([0.5, 0.5]);
  });
});
