import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import { CreateMaterialDraftButton } from "@/components/admin/prices/CreateMaterialDraftButton";
import { PriceWorkspaceTabs } from "@/components/admin/prices/PriceWorkspaceTabs";
import {
  MaterialPricesEditor,
  type MaterialPriceRow,
} from "@/components/admin/prices/MaterialPricesEditor";
import { amountInVersion, priceCapabilities } from "@/lib/admin/prices-ui";
import { listArchivedMaterialKeys } from "@/lib/admin/material-archive";
import {
  MATERIAL_CATEGORIES,
  MATERIAL_PRICE_VARIANTS,
  basePriceItemIdFor,
  effectiveMaterialPrice,
  materialPriceOverride,
  type MaterialCategoryId,
} from "@/lib/admin/material-pricing";
import { getCurrentSession } from "@/lib/auth/session";

import { getPriceBoard } from "../_data/source";

export const metadata: Metadata = {
  title: "Материалы — Администрирование расчётов",
};
export const dynamic = "force-dynamic";

function categoryOf(value: string | string[] | undefined): MaterialCategoryId {
  const id = typeof value === "string" ? value : undefined;
  return MATERIAL_CATEGORIES.some((category) => category.id === id)
    ? (id as MaterialCategoryId)
    : "ldsp";
}

export default async function MaterialPricesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = await searchParams;
  const category = categoryOf(raw.category);
  const session = await getCurrentSession();
  const caps = priceCapabilities(session?.permissions ?? []);
  const board = await getPriceBoard();
  const version = board.draft ?? board.published;
  if (!version) notFound();
  const engineVersion = (version.rules as { engineVersion?: number }).engineVersion;
  const archivedKeys = await listArchivedMaterialKeys();
  const isArchived = (variant: { key: string }) => archivedKeys.has(variant.key);

  const categoryVariants =
    category === "archive"
      ? MATERIAL_PRICE_VARIANTS.filter(
          (variant) => variant.hidden || isArchived(variant),
        )
      : MATERIAL_PRICE_VARIANTS.filter(
          (variant) =>
            variant.category === category &&
            !variant.hidden &&
            !isArchived(variant),
        );

  const rows: MaterialPriceRow[] = categoryVariants.map((variant) => ({
    key: variant.key,
    group:
      category === "archive"
        ? `${MATERIAL_CATEGORIES.find((item) => item.id === variant.category)?.label ?? variant.materialLabel} · ${variant.group}`
        : variant.group,
    label: variant.label,
    materialLabel: variant.materialLabel,
    thickness: variant.thickness,
    unit:
      variant.category === "plinth" && engineVersion !== 2
        ? "RUB_PER_M"
        : variant.unit,
    base: amountInVersion(version, basePriceItemIdFor(variant, version)),
    published: board.published
      ? effectiveMaterialPrice(variant, board.published)
      : undefined,
    effective: effectiveMaterialPrice(variant, version),
    override: board.draft
      ? materialPriceOverride(board.draft, variant.key)
      : undefined,
    hidden: variant.hidden,
    archived: isArchived(variant),
  }));

  const counts = new Map(
    MATERIAL_CATEGORIES.map((item) => [
      item.id,
      item.id === "archive"
        ? MATERIAL_PRICE_VARIANTS.filter(
            (variant) => variant.hidden || isArchived(variant),
          ).length
        : MATERIAL_PRICE_VARIANTS.filter(
            (variant) =>
              variant.category === item.id &&
              !variant.hidden &&
              !isArchived(variant),
          ).length,
    ]),
  );

  return (
    <main className="space-y-5">
      <div className="max-w-4xl">
        <BackLink
          className="text-[0.7rem] text-ink/45 underline"
          fallbackHref="/admin/prices"
        >
          ← Назад
        </BackLink>
        <p className="eyebrow mt-3">Материалы</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">
          Материалы
        </h1>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-ink/55">
          Материалы и декоры, которые используются в калькуляторе. Выберите
          категорию, найдите нужный декор и задайте цену. Базовая цена
          используется, пока не задана своя цена для конкретного декора.
          Архивные материалы и декоры — на отдельной вкладке «Архив».
        </p>
      </div>

      <PriceWorkspaceTabs active="materials" />

      <div className="flex flex-wrap gap-2">
        {MATERIAL_CATEGORIES.map((item) => (
          <Link
            key={item.id}
            href={`/admin/prices/materials?category=${item.id}`}
            className={`chip ${category === item.id ? "chip-copper" : ""}`}
          >
            {item.label} · {counts.get(item.id) ?? 0}
          </Link>
        ))}
      </div>

      {category === "plinth" ? (
        <p className="rounded-xl border border-ink/10 bg-white/30 px-4 py-3 text-[0.76rem] text-ink/60">
          ЛДСП и МДФ ПВХ цоколь не имеют отдельной ставки: ЛДСП считается по
          выбранному декору корпуса и кромке 2 мм, МДФ ПВХ — по декору фасадов.
          Здесь остаются только ставки пластикового цоколя.
        </p>
      ) : null}

      {board.draft ? (
        <p className="text-[0.72rem] text-ink/50">
          Черновик: <code>{board.draft.id}</code> · цены сохраняются в черновик и
          попадают в публикацию.
        </p>
      ) : (
        <div className="notice-warning flex flex-wrap items-center gap-3 rounded-xl px-4 py-3 text-[0.76rem]">
          <span className="min-w-[14rem] flex-1">
            Черновика нет. Показаны цены опубликованной версии. Создайте
            черновик, чтобы изменить их.
          </span>
          {board.published ? (
            <CreateMaterialDraftButton
              publishedId={board.published.id}
              canWrite={caps.canWrite}
            />
          ) : null}
        </div>
      )}

      <MaterialPricesEditor
        key={category}
        draftId={board.draft?.id ?? null}
        rows={rows}
        canWrite={caps.canWrite}
        archivedView={category === "archive"}
      />
    </main>
  );
}
