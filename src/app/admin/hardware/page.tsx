import type { Metadata } from "next";

import { PriceArchiveSwitch } from "@/components/admin/prices/PriceArchiveSwitch";
import { PriceItemsEditor, type PriceItemPriceRow } from "@/components/admin/prices/PriceItemsEditor";
import { PriceWorkspaceTabs } from "@/components/admin/prices/PriceWorkspaceTabs";
import { getCurrentSession } from "@/lib/auth/session";
import { amountInVersion, priceCapabilities } from "@/lib/admin/prices-ui";
import type { PriceItem } from "@/lib/admin/schema";

import { sectionMetadata } from "../_components/section-route";
import { getPriceBoard } from "../prices/_data/source";

export const metadata: Metadata = sectionMetadata("hardware");
export const dynamic = "force-dynamic";

const PREFIXES = [
  "v2.hardware.",
  "v2.fastener.",
  "v2.option.",
  "v2.bottle.",
  "v2.equipment.",
  "catalog.handle.",
  "catalog.support.",
];

const GROUPS: ReadonlyArray<{ label: string; test: (id: string) => boolean }> = [
  { label: "Ручки", test: (id) => id.startsWith("v2.hardware.handle") || id.startsWith("catalog.handle") },
  { label: "Петли и доводчики", test: (id) => id.startsWith("v2.hardware.hinge") || id === "v2.hardware.pushToOpen" },
  { label: "Ящики", test: (id) => id === "v2.hardware.slide" || id === "v2.hardware.drawerSoftClose" },
  { label: "Опоры и подвесы", test: (id) => id === "v2.hardware.shelfSupport" || id.startsWith("v2.hardware.hanger") || id.startsWith("catalog.support") },
  { label: "Крепёж", test: (id) => id.startsWith("v2.fastener") },
  { label: "Комплектующие", test: (id) => id.startsWith("v2.bottle") || id.startsWith("v2.option") },
  { label: "Техника", test: (id) => id.startsWith("v2.equipment") },
];

function matches(item: PriceItem): boolean {
  return PREFIXES.some((prefix) => item.id.startsWith(prefix));
}

function groupOf(id: string): string {
  return GROUPS.find((group) => group.test(id))?.label ?? "Прочее";
}

function sortRows(rows: PriceItemPriceRow[]): PriceItemPriceRow[] {
  return rows.sort(
    (a, b) =>
      GROUPS.findIndex((group) => group.label === a.group) -
        GROUPS.findIndex((group) => group.label === b.group) ||
      a.label.localeCompare(b.label, "ru"),
  );
}

export default async function AdminHardwarePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const view = (await searchParams).view === "archive" ? "archive" : "active";
  const session = await getCurrentSession();
  const caps = priceCapabilities(session?.permissions ?? []);
  const board = await getPriceBoard();
  const version = board.draft ?? board.published;

  const scoped = board.items.filter(matches);
  const activeItems = scoped.filter((item) => item.status === "active");
  const archivedItems = scoped.filter((item) => item.status === "archived");

  const rows: PriceItemPriceRow[] =
    view === "archive"
      ? sortRows(
          archivedItems.map((item) => ({
            id: item.id,
            label: item.label,
            group: groupOf(item.id),
            unit: item.unit,
            published: board.published
              ? amountInVersion(board.published, item.id)
              : undefined,
            returnAmount:
              (version ? amountInVersion(version, item.id) : undefined) ??
              (board.published
                ? amountInVersion(board.published, item.id)
                : undefined),
            editable: item.editable,
            updatedAt: item.updatedAt,
          })),
        )
      : version
        ? sortRows(
            activeItems
              .filter((item) => amountInVersion(version, item.id) !== undefined)
              .map((item) => ({
                id: item.id,
                label: item.label,
                group: groupOf(item.id),
                unit: item.unit,
                current: amountInVersion(version, item.id),
                published: board.published
                  ? amountInVersion(board.published, item.id)
                  : undefined,
                updatedAt: item.updatedAt,
              })),
          )
        : [];

  return (
    <main className="space-y-5">
      <div className="max-w-3xl">
        <p className="eyebrow">Фурнитура и крепёж</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">
          Фурнитура и крепёж
        </h1>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-ink/55">
          Ручки, петли, доводчики, направляющие, опоры, подвесы, крепёж,
          комплектующие и техника. Суммы меняются только в черновике прайса.
          Архивные позиции исключаются из черновика и не попадут в следующую
          публикацию; опубликованные версии не меняются.
        </p>
      </div>

      <PriceWorkspaceTabs active="hardware" />
      <PriceArchiveSwitch
        basePath="/admin/hardware"
        activeCount={activeItems.length}
        archivedCount={archivedItems.length}
        archived={view === "archive"}
      />

      <PriceItemsEditor
        draftId={board.draft?.id ?? null}
        publishedId={board.published?.id ?? null}
        rows={rows}
        canWrite={caps.canWrite}
        canPublish={caps.canPublish}
        archivedView={view === "archive"}
      />
    </main>
  );
}
