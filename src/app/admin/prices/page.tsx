import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";

import { formatDateTime } from "@/lib/format/date";
import { ConfirmPublish } from "@/components/admin/prices/ConfirmPublish";
import { CreateMaterialDraftButton } from "@/components/admin/prices/CreateMaterialDraftButton";
import { DraftComment } from "@/components/admin/prices/DraftComment";
import { NormsEditor } from "@/components/admin/prices/NormsEditor";
import { PriceWorkspaceTabs } from "@/components/admin/prices/PriceWorkspaceTabs";
import { PromoEditor } from "@/components/admin/prices/PromoEditor";
import { getCurrentSession } from "@/lib/auth/session";
import { priceCapabilities } from "@/lib/admin/prices-ui";
import {
  amountInVersion,
  formatDiffValue,
  summarizeDiff,
} from "@/lib/admin/prices-ui";
import { priceImpact, type PriceImpact } from "@/lib/admin/price-impact";
import { listArchivedMaterialKeys } from "@/lib/admin/material-archive";

import { sectionMetadata } from "../_components/section-route";
import { getPriceBoard, type PriceBoard } from "./_data/source";

export const metadata: Metadata = sectionMetadata("prices");
export const dynamic = "force-dynamic";

function VersionCard({
  title,
  badge,
  rows,
}: {
  title: string;
  badge: React.ReactNode;
  rows: [string, React.ReactNode][];
}) {
  return (
    <section className="card-surface px-5 py-5">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-ink/52">
          {title}
        </h2>
        {badge}
      </div>
      <dl className="mt-4 grid gap-3 sm:grid-cols-2">
        {rows.map(([label, value]) => (
          <div
            key={label}
            className="rounded-xl border border-ink/8 bg-white/30 px-4 py-3"
          >
            <dt className="text-[0.6rem] font-bold uppercase tracking-[0.14em] text-ink/42">
              {label}
            </dt>
            <dd className="mt-1 break-words text-[0.78rem] text-ink/78">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Board({
  board,
  impact,
  caps,
}: {
  board: PriceBoard;
  impact: PriceImpact | null;
  caps: { canWrite: boolean; canPublish: boolean };
}) {
  if (!board.published) {
    return (
      <section className="card-surface px-6 py-8">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 shrink-0 text-copper" size={20} />
          <div>
            <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-copper">
              Нет опубликованной версии
            </p>
            <h2 className="mt-2 text-lg font-semibold">Прайс ещё не опубликован</h2>
            <p className="mt-2 text-[0.78rem] text-ink/62">
              Публичный калькулятор и пересчёт проектов не могут работать без
              опубликованной PricingVersion.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const summary = summarizeDiff(board.diff);
  const amountOf = (itemId: string) => amountInVersion(board.published!, itemId);
  const missingUsed = board.items.filter(
    (item) => item.usage === "used" && amountOf(item.id) === undefined,
  );
  const zeroUsed = board.items.filter(
    (item) =>
      item.usage === "used" &&
      amountOf(item.id) === 0 &&
      !item.id.startsWith("v2.equipment") &&
      item.id !== "v2.option.dishRack" &&
      item.id !== "v2.option.hood",
  );

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <span className="chip chip-copper">PricingVersion</span>
        <span className="chip">
          черновик: {board.draft?.id ?? "нет"} · изменений {summary.total}
        </span>
        {missingUsed.length > 0 ? (
          <span className="chip">нет тарифа: {missingUsed.length}</span>
        ) : null}
      </div>

      {missingUsed.length > 0 ? (
        <div className="rounded-2xl border border-red-700/20 bg-red-600/8 px-5 py-4 text-[0.76rem] text-red-900">
          <p className="font-semibold">
            У {missingUsed.length} действующих ставок нет значения в опубликованной
            версии
          </p>
          <p className="mt-1 text-[0.72rem]">
            Отсутствующие ставки не подставляются как 0 ₽:{" "}
            {missingUsed.slice(0, 8).map((item) => item.id).join(", ")}
            {missingUsed.length > 8 ? " …" : ""}
          </p>
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <VersionCard
          title="Опубликованная версия"
          badge={
            <span className="chip chip-copper">
              {board.published.publishedSeq !== undefined
                ? `seq ${board.published.publishedSeq}`
                : "опубликована"}
            </span>
          }
          rows={[
            ["id", <code key="id">{board.published.id}</code>],
            ["label", board.published.label],
            ["status", board.published.status],
            ["publishedAt", board.published.publishedAt ? formatDateTime(board.published.publishedAt) : "—"],
            ["publishedBy", board.published.publishedBy ?? "—"],
            ["ставок в снимке", board.published.snapshot.length],
          ]}
        />
        <VersionCard
          title="Черновик"
          badge={
            <span className="chip">{board.draft ? "черновик" : "не создан"}</span>
          }
          rows={
            board.draft
              ? [
                  ["id", <code key="id">{board.draft.id}</code>],
                  ["label", board.draft.label],
                  ["status", board.draft.status],
                  ["createdAt", formatDateTime(board.draft.createdAt)],
                  ["createdBy", board.draft.createdBy],
                  ["ставок в снимке", board.draft.snapshot.length],
                ]
              : [["id", "—"]]
          }
        />
      </div>

      {impact ? (
        <div className="rounded-2xl border border-ink/10 bg-white/35 px-5 py-3 text-[0.78rem]">
          Типовая кухня (база + мойка + верх): было{" "}
          <strong>{impact.before.toLocaleString("ru-RU")} ₽</strong> → станет{" "}
          <strong>{impact.after.toLocaleString("ru-RU")} ₽</strong>{" "}
          <span className={impact.delta > 0 ? "text-red-900" : "text-emerald-800"}>
            ({impact.delta > 0 ? "+" : ""}
            {impact.delta.toLocaleString("ru-RU")} ₽ · {impact.deltaPercent} %)
          </span>
        </div>
      ) : null}

      {zeroUsed.length > 0 ? (
        <div className="notice-warning rounded-2xl px-5 py-3 text-[0.76rem]">
          У {zeroUsed.length} используемых ставок цена 0. Проверьте перед
          публикацией:{" "}
          {zeroUsed.slice(0, 5).map((item) => item.label).join(", ")}
          {zeroUsed.length > 5 ? "…" : ""}
        </div>
      ) : null}

      {board.draft ? (
        <section className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Нормы расчёта</h2>
          <p className="mb-2 mt-1 text-[0.7rem] text-ink/50">
            Числовые нормы корпуса, ящиков и столешницы. Действуют после
            публикации версии.
          </p>
          <NormsEditor
            versionId={board.draft.id}
            norms={(board.draft.rules as { norms?: Record<string, number> }).norms}
            canWrite={caps.canWrite}
          />
        </section>
      ) : null}

      {board.draft ? (
        <section className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Промокоды</h2>
          <p className="mb-2 mt-1 text-[0.7rem] text-ink/50">
            Меняются в черновике и попадают в публикацию. Демо-флаг сохраняется.
          </p>
          <PromoEditor
            versionId={board.draft.id}
            promos={board.draft.promos}
            canWrite={caps.canWrite}
          />
        </section>
      ) : null}

      {board.draft ? (
        <DraftComment
          versionId={board.draft.id}
          comment={board.draft.comment}
          canWrite={caps.canWrite}
        />
      ) : null}

      <section className="card-surface overflow-hidden">
        <div className="border-b border-ink/8 px-5 py-4">
          <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-ink/62">
            Diff: опубликованная ↔ черновик
          </h2>
        </div>
        {board.diff.length === 0 ? (
          <p className="px-6 py-8 text-[0.78rem] text-ink/55">
            Изменений между версиями нет.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[52rem] text-left text-[0.76rem]">
              <thead className="bg-white/25 text-[0.6rem] uppercase tracking-[0.12em] text-ink/42">
                <tr>
                  <th className="px-5 py-3 font-semibold">Тип</th>
                  <th className="px-4 py-3 font-semibold">Ключ</th>
                  <th className="px-4 py-3 font-semibold">Поле</th>
                  <th className="px-4 py-3 font-semibold">Было</th>
                  <th className="px-5 py-3 font-semibold">Стало</th>
                </tr>
              </thead>
              <tbody>
                {board.diff.map((change) => (
                  <tr
                    key={`${change.targetType}:${change.targetKey}:${change.field}`}
                    className="border-t border-ink/7 align-top"
                  >
                    <td className="px-5 py-3 text-ink/55">{change.targetType}</td>
                    <td className="px-4 py-3">
                      <code className="break-all">{change.targetKey}</code>
                    </td>
                    <td className="px-4 py-3 text-ink/62">{change.field}</td>
                    <td className="max-w-[16rem] break-words px-4 py-3 text-ink/62">
                      {formatDiffValue(change.oldValue)}
                    </td>
                    <td className="max-w-[16rem] break-words px-5 py-3 font-medium">
                      {formatDiffValue(change.newValue)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card-surface px-5 py-5 sm:px-6">
        <h2 className="text-[0.78rem] font-bold uppercase tracking-[0.14em] text-ink/62">
          Подтверждение публикации
        </h2>
        <p className="mt-2 max-w-3xl text-[0.78rem] leading-relaxed text-ink/62">
          Публикация выполняется защищённым admin-API с отдельным правом
          `price.publish`; diff ({summary.total} изменений) и число затронутых
          проектов ({board.affectedProjects.length}) показаны до подтверждения.
        </p>
        <div className="mt-4">
          {board.draft ? (
            <ConfirmPublish
              canPublish={caps.canPublish}
              publishedId={board.published.id}
              draftId={board.draft.id}
              draftExpectedVersion={board.draft.createdAt}
              changes={board.diff}
              summary={summary}
              projects={board.affectedProjects}
            />
          ) : board.published ? (
            <CreateMaterialDraftButton
              publishedId={board.published.id}
              canWrite={caps.canWrite}
            />
          ) : (
            <p className="text-[0.78rem] text-ink/55">
              Опубликованной версии нет — создать черновик невозможно.
            </p>
          )}
        </div>
      </section>
    </>
  );
}

export default async function AdminPricesPage() {
  const session = await getCurrentSession();
  const caps = priceCapabilities(session?.permissions ?? []);

  let board: PriceBoard | null = null;
  let impact: PriceImpact | null = null;
  let loadError: string | null = null;
  let archivedMaterials = 0;
  try {
    board = await getPriceBoard();
    if (board.draft && board.published) {
      impact = await priceImpact(board.published, board.draft);
    }
    archivedMaterials = (await listArchivedMaterialKeys()).size;
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Неизвестная ошибка.";
  }

  const archivedHardware = board
    ? board.items.filter(
        (item) =>
          item.status === "archived" &&
          (item.id.startsWith("v2.hardware.") ||
            item.id.startsWith("v2.fastener.") ||
            item.id.startsWith("v2.option.") ||
            item.id.startsWith("v2.bottle.") ||
            item.id.startsWith("v2.equipment.") ||
            item.id.startsWith("catalog.handle.") ||
            item.id.startsWith("catalog.support.")),
      ).length
    : 0;
  const archivedLighting = board
    ? board.items.filter(
        (item) =>
          item.status === "archived" &&
          (item.id.startsWith("lighting.") || item.id.startsWith("v2.lighting.")),
      ).length
    : 0;
  const archivedWork = board
    ? board.items.filter(
        (item) =>
          item.status === "archived" &&
          (item.id.startsWith("v2.work.") ||
            item.id.startsWith("v2.countertop.work.")),
      ).length
    : 0;

  return (
    <main className="space-y-4">
      <div className="max-w-3xl">
        <p className="eyebrow">Цены</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">Цены</h1>
        <p className="body-copy mt-3">
          Опубликованные цены и черновик: что изменится после публикации.
          Материалы, фурнитура, освещение и работы — в отдельных вкладках.
        </p>
      </div>

      <PriceWorkspaceTabs active="versions" />

      {board ? (
        <section className="card-surface px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-[0.7rem] font-bold uppercase tracking-[0.14em] text-ink/52">
                Архив
              </h2>
              <p className="mt-1 text-[0.72rem] text-ink/50">
                Архивные позиции исключаются из черновика и не попадут в
                следующую публикацию; опубликованные версии и сохранённые
                проекты не меняются.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/admin/hardware?view=archive"
                className="chip"
              >
                Фурнитура и крепёж · {archivedHardware}
              </Link>
              <Link href="/admin/lighting?view=archive" className="chip">
                Освещение · {archivedLighting}
              </Link>
              <Link href="/admin/production?view=archive" className="chip">
                Работы · {archivedWork}
              </Link>
              <Link
                href="/admin/prices/materials?category=archive"
                className="chip"
              >
                Материалы · {archivedMaterials}
              </Link>
            </div>
          </div>
        </section>
      ) : null}

      {loadError ? (
        <section className="card-surface px-6 py-8">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 shrink-0 text-copper" size={20} />
            <div>
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.18em] text-copper">
                Ошибка чтения
              </p>
              <h2 className="mt-2 text-lg font-semibold">
                Не удалось загрузить прайс-борд
              </h2>
              <p className="mt-2 break-words text-[0.78rem] text-ink/62">
                {loadError}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {board ? <Board board={board} impact={impact} caps={caps} /> : null}
    </main>
  );
}
