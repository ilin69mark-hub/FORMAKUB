import { appendAuditEvent } from "@/lib/server/audit";
import { readCollection, updateCollection } from "@/lib/server/store";

import type { ActorContext } from "./parameters";
import {
  MATERIAL_PRICE_KEYS,
  MATERIAL_PRICE_VARIANTS,
  type MaterialPriceVariant,
} from "./material-pricing";

/**
 * P-ARCHIVE-1: архив конкретных вариантов материалов (декор/толщина).
 *
 * Материалы — статический контент (`MATERIAL_PRICE_VARIANTS`), поэтому
 * архив хранится отдельной коллекцией ключей. Это позволяет убрать
 * выбранный декор из активных списков и новых расчётов, не меняя
 * `src/content/*` и не затрагивая сохранённые проекты.
 */

export const MATERIAL_ARCHIVE_COLLECTION = "archived-material-variants.json";

export interface ArchivedMaterialVariant {
  key: string;
  archivedAt: string;
  archivedBy: string;
}

function isRecord(value: unknown): value is ArchivedMaterialVariant {
  if (typeof value !== "object" || value === null) return false;
  const raw = value as Record<string, unknown>;
  return (
    typeof raw.key === "string" &&
    raw.key.length > 0 &&
    typeof raw.archivedAt === "string" &&
    typeof raw.archivedBy === "string" &&
    raw.archivedBy.length > 0
  );
}

function variantOf(key: string): MaterialPriceVariant | undefined {
  return MATERIAL_PRICE_VARIANTS.find((variant) => variant.key === key);
}

function requireVariant(key: string): MaterialPriceVariant {
  if (!MATERIAL_PRICE_KEYS.has(key)) {
    throw new Error(`Вариант материала "${key}" не найден.`);
  }
  const variant = variantOf(key);
  if (!variant) throw new Error(`Вариант материала "${key}" не найден.`);
  return variant;
}

export async function listArchivedMaterialRecords(): Promise<
  ArchivedMaterialVariant[]
> {
  const items = await readCollection<unknown>(MATERIAL_ARCHIVE_COLLECTION);
  return items
    .filter(isRecord)
    .filter((item) => MATERIAL_PRICE_KEYS.has(item.key))
    .sort((a, b) => a.key.localeCompare(b.key));
}

export async function listArchivedMaterialKeys(): Promise<Set<string>> {
  const records = await listArchivedMaterialRecords();
  return new Set(records.map((item) => item.key));
}

export function isMaterialVariantArchived(
  key: string,
  archived: ReadonlySet<string>,
): boolean {
  return archived.has(key);
}

/**
 * Архивировать декор/толщину. Повторное архивирование идемпотентно:
 * возвращается существующая запись без дубля и без лишнего аудита.
 */
export async function archiveMaterialVariant(
  key: string,
  actor: ActorContext,
): Promise<ArchivedMaterialVariant> {
  const variant = requireVariant(key);
  if (variant.hidden) {
    throw new Error(
      `Вариант "${variant.label}" уже скрыт в контенте и не участвует в расчётах.`,
    );
  }

  let result: ArchivedMaterialVariant | null = null;
  await updateCollection<unknown, void>(MATERIAL_ARCHIVE_COLLECTION, (items) => {
    const records = items.filter(isRecord);
    const existing = records.find((item) => item.key === key);
    if (existing) {
      result = existing;
      return { items: records, result: undefined };
    }
    const record: ArchivedMaterialVariant = {
      key,
      archivedAt: new Date().toISOString(),
      archivedBy: actor.actorId,
    };
    result = record;
    return { items: [...records, record], result: undefined };
  });

  const archived = result ?? {
    key,
    archivedAt: new Date().toISOString(),
    archivedBy: actor.actorId,
  };
  await appendAuditEvent({
    action: "material.archive",
    entityType: "materialVariant",
    entityId: key,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      label: variant.label,
      material: variant.materialLabel,
      category: variant.category,
    },
  });
  return archived;
}

/** Вернуть вариант в активные списки. */
export async function restoreMaterialVariant(
  key: string,
  actor: ActorContext,
): Promise<void> {
  const variant = requireVariant(key);
  if (variant.hidden) {
    throw new Error(
      `Вариант "${variant.label}" скрыт в контенте — восстановление из админки невозможно.`,
    );
  }

  let removed = false;
  await updateCollection<unknown, void>(MATERIAL_ARCHIVE_COLLECTION, (items) => {
    const records = items.filter(isRecord);
    const next = records.filter((item) => item.key !== key);
    removed = next.length !== records.length;
    return { items: next, result: undefined };
  });
  if (!removed) {
    throw new Error("Вариант не находится в архиве.");
  }

  await appendAuditEvent({
    action: "material.restore",
    entityType: "materialVariant",
    entityId: key,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      label: variant.label,
      material: variant.materialLabel,
      category: variant.category,
    },
  });
}
