import {
  BODY_MATERIALS,
  FACADE_MATERIALS,
  LEGACY_FACADE_MATERIALS,
  findCountertop,
  findFacadeMaterial,
} from "@/content/catalog";
import { findPlinthMaterial } from "@/content/plinth";

export const HANDLE_LABELS: Record<string, string> = {
  bar: "Ручка-скоба",
  knob: "Ручка-кнопка",
  profile: "Ручка-профиль",
  none: "Без ручек",
};

export const HINGE_LABELS: Record<string, string> = {
  standard: "Петля без доводчика",
  soft: "Петля с доводчиком",
};

export function handleLabel(value: string | undefined): string {
  if (!value) return "—";
  return HANDLE_LABELS[value] ?? value;
}

export function hingeLabel(value: string | undefined): string {
  if (!value) return "—";
  return HINGE_LABELS[value] ?? value;
}

export function bodyMaterialLabel(finishId?: string): string {
  const material = BODY_MATERIALS[0];
  if (!material) return "ЛДСП 16 мм";
  const finish = material.finishes.find((item) => item.id === finishId);
  return `ЛДСП 16 мм${finish ? ` · ${finish.name}` : ""}`;
}

export function facadeMaterialLabel(
  materialId: string,
  finishId?: string,
  thickness?: number,
): string {
  const material =
    findFacadeMaterial(materialId) ??
    FACADE_MATERIALS.find((item) => item.id === materialId) ??
    LEGACY_FACADE_MATERIALS.find((item) => item.id === materialId);
  const name = material?.name ?? materialId;
  const finish = material?.finishes.find((item) => item.id === finishId);
  const parts = [name];
  if (finish) parts.push(finish.name);
  if (thickness !== undefined) parts.push(`${thickness} мм`);
  return parts.join(" · ");
}

export function countertopLabel(
  id: string,
  finishId?: string,
  thickness?: number,
): string {
  const item = findCountertop(id);
  const name = item?.name ?? id;
  const finish = item?.finishes.find((entry) => entry.id === finishId);
  const parts = [name];
  if (finish) parts.push(finish.name);
  if (thickness !== undefined) parts.push(`${thickness} мм`);
  return parts.join(" · ");
}

export function plinthLabel(
  materialId: string,
  finishId?: string,
  thickness?: number,
): string {
  const material = findPlinthMaterial(materialId);
  const name = material?.name ?? materialId;
  const finish = material?.finishes.find((entry) => entry.id === finishId);
  const parts = [name];
  if (finish) parts.push(finish.name);
  if (thickness !== undefined) parts.push(`${thickness} мм`);
  return parts.join(" · ");
}

/** Русская единица для ставки. */
export function unitLabel(unit: string): string {
  switch (unit) {
    case "RUB_PER_M":
      return "₽/м";
    case "RUB_PER_SQM":
      return "₽/м²";
    case "RUB_PER_PCS":
      return "₽/шт";
    case "RUB_PER_LINM":
      return "₽/пог. м";
    case "RUB":
      return "₽";
    case "FACTOR":
      return "коэф.";
    default:
      return unit;
  }
}

/** Единица, которая читается в цене: ₽/м, ₽/шт, ₽/комплект, ₽/проект. */
export function priceUnitLabel(id: string, unit: string): string {
  if (id.includes("slide") || id.includes("drawerSlide")) return "₽/комплект";
  if (unit === "RUB") return "₽/проект";
  return unitLabel(unit);
}
