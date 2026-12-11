import type { Metadata } from "next";

import { PriceArchiveSwitch } from "@/components/admin/prices/PriceArchiveSwitch";
import { PriceItemsEditor, type PriceItemPriceRow } from "@/components/admin/prices/PriceItemsEditor";
import { PriceWorkspaceTabs } from "@/components/admin/prices/PriceWorkspaceTabs";
import { KITCHEN_RULES, MODULE_RECIPES } from "@/content/module-recipes";
import { getCurrentSession } from "@/lib/auth/session";
import { amountInVersion, priceCapabilities } from "@/lib/admin/prices-ui";
import type { PriceItem } from "@/lib/admin/schema";

import { sectionMetadata } from "../_components/section-route";
import { getPriceBoard } from "../prices/_data/source";

export const metadata: Metadata = sectionMetadata("production");
export const dynamic = "force-dynamic";

const PREFIXES = ["v2.work.", "v2.countertop.work."];

function matches(item: PriceItem): boolean {
  return PREFIXES.some((prefix) => item.id.startsWith(prefix));
}

function groupOf(id: string): string {
  return id.startsWith("v2.countertop.work.")
    ? "Операции по столешницам"
    : "Работы";
}

export default async function ProductionPricesPage({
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
      ? archivedItems
          .map((item) => ({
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
          }))
          .sort(
            (a, b) =>
              a.group.localeCompare(b.group, "ru") ||
              a.label.localeCompare(b.label, "ru"),
          )
      : version
        ? activeItems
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
            }))
            .sort(
              (a, b) =>
                a.group.localeCompare(b.group, "ru") ||
                a.label.localeCompare(b.label, "ru"),
            )
        : [];

  return (
    <main className="space-y-6">
      <div className="max-w-3xl">
        <p className="eyebrow">Работы и правила</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">
          Работы и правила
        </h1>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-ink/55">
          Производственные работы и операции по столешницам. Суммы меняются
          только в черновике прайса; правила и состав модулей — справочно.
          Архивные работы исключаются из черновика и не попадут в следующую
          публикацию; опубликованные версии не меняются.
        </p>
      </div>

      <PriceWorkspaceTabs active="production" />
      <PriceArchiveSwitch
        basePath="/admin/production"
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

      <section className="card-surface overflow-x-auto px-4 py-4">
        <h2 className="font-display mb-3 text-lg">Состав модулей</h2>
        <table className="w-full min-w-[720px] text-left text-[0.78rem]">
          <thead className="text-ink/45">
            <tr>
              <th className="py-1 pr-4 font-medium">Модуль</th>
              <th className="py-1 pr-4 font-medium">Детали</th>
              <th className="py-1 font-medium">Правило</th>
            </tr>
          </thead>
          <tbody>
            {MODULE_RECIPES.map((recipe) => (
              <tr key={recipe.type} className="border-t border-ink/10 align-top">
                <td className="py-2 pr-4">
                  <div className="font-semibold">{recipe.title}</div>
                  <div className="text-ink/40">{recipe.type}</div>
                </td>
                <td className="py-2 pr-4">
                  <ul className="space-y-0.5">
                    {recipe.parts.map((part) => (
                      <li key={part}>{part}</li>
                    ))}
                  </ul>
                </td>
                <td className="py-2 text-ink/60">{recipe.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card-surface px-4 py-4">
        <h2 className="font-display mb-3 text-lg">Правила расчёта</h2>
        <ol className="grid gap-2 text-[0.78rem] md:grid-cols-2">
          {KITCHEN_RULES.map((rule) => (
            <li key={rule.id} className="rounded border border-ink/10 px-3 py-2">
              <div className="font-semibold">{rule.title}</div>
              <div className="text-ink/60">{rule.text}</div>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
