import { afterEach, describe, expect, it, vi } from "vitest";

import type { PromoDefinition } from "@/content/pricing";
import { selectSitePromos } from "@/lib/site/promotions";

const promo = (code: string, active: boolean): PromoDefinition => ({
  code,
  title: `Титул ${code}`,
  description: `Описание ${code}`,
  type: "percent",
  value: 10,
  minSubtotal: 100000,
  appliesTo: "all",
  active,
  demo: true,
});

describe("D-5: selectSitePromos", () => {
  it("возвращает активные промо опубликованной версии", () => {
    const version = { promos: [promo("A", true), promo("B", true)] };
    expect(selectSitePromos(version).map((item) => item.code)).toEqual([
      "A",
      "B",
    ]);
  });

  it("неактивные промо не рекламируются (Engine их не применит)", () => {
    const version = { promos: [promo("A", true), promo("B", false)] };
    expect(selectSitePromos(version).map((item) => item.code)).toEqual(["A"]);
  });

  it("опубликованной версии нет — безопасное пустое состояние", () => {
    expect(selectSitePromos(undefined)).toEqual([]);
    expect(selectSitePromos(null)).toEqual([]);
  });

  it("пустая версия — пустое состояние", () => {
    expect(selectSitePromos({ promos: [] })).toEqual([]);
  });

  it("не читает content/pricing.ts:PRICING как источник (только переданный снимок)", () => {
    // Контракт функции: она возвращает ровно то, что пришло из published
    // (с фильтром active), без подмешивания seed-данных.
    const version = { promos: [promo("PUBLISHED", true)] };
    expect(selectSitePromos(version)).toHaveLength(1);
    expect(selectSitePromos(version)[0]?.code).toBe("PUBLISHED");
  });
});

describe("D-5: getSitePromotions (fail-closed)", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("ошибка чтения Store → пустое состояние, без исключения наружу", async () => {
    vi.spyOn(
      await import("@/lib/admin/pricing"),
      "getPublishedVersion",
    ).mockRejectedValue(new Error("нарушение единственности published"));
    const { getSitePromotions } = await import("@/lib/site/promotions");
    await expect(getSitePromotions()).resolves.toEqual([]);
  });

  it("опубликованная версия прочитана → активные промо", async () => {
    vi.spyOn(
      await import("@/lib/admin/pricing"),
      "getPublishedVersion",
    ).mockResolvedValue({
      promos: [promo("LIVE", true), promo("OFF", false)],
    } as never);
    const { getSitePromotions } = await import("@/lib/site/promotions");
    const result = await getSitePromotions();
    expect(result.map((item) => item.code)).toEqual(["LIVE"]);
  });
});
