/**
 * Стабильные ключи материальных вариантов (P-ARCHIVE-1).
 *
 * Один источник формата ключей для админки (`rules.materialPrices`) и
 * конфигуратора: архивный ключ исключает конкретный декор/толщину из новых
 * конфигураций, не затрагивая сохранённые проекты.
 */

export function bodyMaterialVariantKey(finishId: string): string {
  return `v2.material.ldsp16.${finishId}`;
}

export function facadeMaterialVariantKey(
  materialId: string,
  thickness: number,
  finishId: string,
): string {
  return `v2.facade.${materialId}.${thickness}.${finishId}`;
}

export function countertopMaterialVariantKey(
  materialId: string,
  thickness: number,
  finishId: string,
): string {
  return `v2.countertop.${materialId}.${thickness}.${finishId}`;
}

export function plinthMaterialVariantKey(finishId: string): string {
  return `v2.plinth.plastic.${finishId}`;
}

export function edgeMaterialVariantKey(
  suffix: string,
  finishId: string,
): string {
  return `v2.edge.${suffix}.${finishId}`;
}
