import type { Metadata } from "next";
import { formatDateTime } from "@/lib/format/date";
import Link from "next/link";

import { RollbackButton } from "@/components/admin/versions/RollbackButton";
import type { PricingVersion } from "@/lib/admin/schema";
import { listAuditEvents } from "@/lib/server/audit";
import { readCollection } from "@/lib/server/store";
import { getPriceBoard } from "@/app/admin/prices/_data/source";

import { sectionMetadata } from "../_components/section-route";

export const metadata: Metadata = sectionMetadata("versions");
export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export default async function PublicationsPage() {
  const [versions, board, audit] = await Promise.all([
    readCollection<PricingVersion>("pricing-versions.json"),
    getPriceBoard(),
    listAuditEvents(),
  ]);

  const published = versions
    .filter((version) => version.status === "published")
    .sort((a, b) => (b.publishedSeq ?? 0) - (a.publishedSeq ?? 0))[0];
  const draft = versions.find((version) => version.status === "draft");
  const labels = new Map(board.items.map((item) => [item.id, item.label]));

  const changes = draft
    ? draft.snapshot
        .map((entry) => {
          const old = published?.snapshot.find(
            (item) => item.priceItemId === entry.priceItemId,
          )?.amount;
          if (old === entry.amount) return null;
          const delta = old === undefined || old === 0 ? null : ((entry.amount - old) / old) * 100;
          return {
            id: entry.priceItemId,
            label: labels.get(entry.priceItemId) ?? entry.priceItemId,
            old,
            next: entry.amount,
            delta,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
    : [];

  const priceAudit = audit
    .filter((event) => event.action.startsWith("pricing.") || event.action.startsWith("price."))
    .slice(-10)
    .reverse();

  return (
    <main className="space-y-6">
      <header className="space-y-2">
        <p className="eyebrow">
          История публикаций
        </p>
        <h1 className="font-display text-3xl leading-tight">Публикации</h1>
        <p className="max-w-3xl text-[0.8rem] leading-relaxed text-ink/60">
          Что работает у клиентов, что изменено и когда. Публикация — в разделе
          «Цены», здесь — история, изменения и откат.
        </p>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Сейчас в работе</p>
          <p className="mt-2 text-lg font-semibold">{published?.id ?? "нет публикации"}</p>
          <p className="text-[0.72rem] text-ink/50">
            {published ? `${formatDateTime(published.publishedAt)} · ${published.publishedBy ?? ""}` : "нужна публикация"}
          </p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Черновик</p>
          <p className="mt-2 text-lg font-semibold">{draft ? draft.id : "нет"}</p>
          <p className="text-[0.72rem] text-ink/50">
            {draft ? `изменений: ${changes.length}` : "изменений нет"}
          </p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Версий в истории</p>
          <p className="mt-2 text-lg font-semibold">{versions.length}</p>
          <p className="text-[0.72rem] text-ink/50">
            <Link className="text-copper underline" href="/admin/prices">
              Перейти к публикации
            </Link>
          </p>
        </div>
      </section>

      <section className="card-surface overflow-x-auto px-4 py-4">
        <h2 className="font-display text-lg">Что изменится при публикации</h2>
        {changes.length === 0 ? (
          <p className="mt-2 text-[0.78rem] text-ink/50">Изменений в черновике нет.</p>
        ) : (
          <table className="mt-3 w-full min-w-[640px] text-left text-[0.76rem]">
            <thead className="text-ink/45">
              <tr>
                <th className="py-1 pr-4 font-medium">Ставка</th>
                <th className="py-1 pr-4 font-medium">Было</th>
                <th className="py-1 pr-4 font-medium">Станет</th>
                <th className="py-1 font-medium">Изменение</th>
              </tr>
            </thead>
            <tbody>
              {changes.slice(0, 20).map((change) => (
                <tr key={change.id} className="border-t border-ink/10">
                  <td className="py-1.5 pr-4">{change.label}</td>
                  <td className="py-1.5 pr-4 tabular-nums">{change.old === undefined ? "—" : money(change.old)}</td>
                  <td className="py-1.5 pr-4 tabular-nums">{money(change.next)}</td>
                  <td className={`py-1.5 tabular-nums ${change.delta !== null && change.delta > 0 ? "text-red-900" : "text-emerald-800"}`}>
                    {change.delta === null ? "новая" : `${change.delta > 0 ? "+" : ""}${change.delta.toFixed(1)} %`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {changes.length > 20 ? (
          <p className="mt-2 text-[0.68rem] text-ink/45">Показаны первые 20 из {changes.length}.</p>
        ) : null}
      </section>

      <section className="card-surface overflow-hidden">
        <h2 className="border-b border-ink/8 px-4 py-3 font-display text-lg">История версий</h2>
        <ul className="divide-y divide-ink/8">
          {versions
            .slice()
            .sort((a, b) => (b.publishedSeq ?? 0) - (a.publishedSeq ?? 0))
            .slice(0, 10)
            .map((version) => (
              <li key={version.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                <div>
                  <p className="text-[0.78rem] font-semibold">{version.id}</p>
                  <p className="text-[0.66rem] text-ink/45">
                    {version.status} · {formatDateTime(version.publishedAt ?? version.createdAt)} · ставок {version.snapshot.length}
                  </p>
                </div>
                {version.status !== "draft" && version.id !== published?.id ? (
                  <RollbackButton versionId={version.id} />
                ) : (
                  <span className="text-[0.66rem] text-ink/40">
                    {version.id === published?.id ? "текущая" : "черновик"}
                  </span>
                )}
              </li>
            ))}
        </ul>
      </section>

      <section className="card-surface px-4 py-4">
        <h2 className="font-display text-lg">Журнал действий</h2>
        {priceAudit.length === 0 ? (
          <p className="mt-2 text-[0.78rem] text-ink/50">Событий публикации пока нет.</p>
        ) : (
          <ul className="mt-2 space-y-1 text-[0.72rem] text-ink/65">
            {priceAudit.map((event) => (
              <li key={event.id} className="flex justify-between gap-3 border-t border-ink/8 py-1.5">
                <span>{event.action} · {event.entityId}</span>
                <span className="text-ink/40">{formatDateTime(event.createdAt)} · {event.actorId}</span>
              </li>
            ))}
          </ul>
        )}
        <Link className="mt-3 inline-block text-[0.72rem] text-copper underline" href="/admin/versions">
          Полный журнал
        </Link>
      </section>
    </main>
  );
}
