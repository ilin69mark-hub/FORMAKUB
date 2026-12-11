/**
 * D-5 — источник промоакций сайта: опубликованная PricingVersion.
 *
 * Правила (решение владельца D-5, вариант B):
 *  - единственное подтверждённое состояние — `getPublishedVersion()`
 *    (`status === "published"`); `content/pricing.ts:PRICING.PROMOS` — seed
 *    для импорта, **не** источник коммерческой истины;
 *  - показываются только `active: true` (Engine не применит неактивный
 *    промокод — `engine.ts applyPromo`);
 *  - опубликованной версии нет или чтение не удалось — безопасное пустое
 *    состояние: действующие промоакции не рекламируются; fallback на
 *    content-данные не выполняется.
 *
 * Модуль читает Store только на сервере (импорт `admin/pricing`);
 * клиентские компоненты получают данные через props.
 */

import { getPublishedVersion } from "@/lib/admin/pricing";
import type { PromoDefinition } from "@/content/pricing";

/** Промо, допустимое к показу на сайте (снимок из опубликованной версии). */
export type SitePromo = PromoDefinition;

/**
 * Отбор показываемых промо из опубликованной версии (чистая функция).
 * `undefined`/`null` — опубликованной версии нет → пустое состояние.
 */
export function selectSitePromos(
  version: { promos: readonly PromoDefinition[] } | undefined | null,
): SitePromo[] {
  if (!version) return [];
  return version.promos.filter((promo) => promo.active);
}

/**
 * Активные промоакции сайта. Никогда не бросает исключений: ошибка чтения
 * Store трактуется как отсутствие подтверждённых промо (fail-closed).
 */
export async function getSitePromotions(): Promise<SitePromo[]> {
  try {
    const published = await getPublishedVersion();
    return selectSitePromos(published);
  } catch {
    return [];
  }
}
