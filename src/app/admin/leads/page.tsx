import Link from "next/link";
import { formatDateTime } from "@/lib/format/date";
import { connection } from "next/server";

import {
  LEAD_STATUSES,
  LEAD_STATUS_LABELS,
  statusOf,
} from "@/lib/configurator/lead-status";
import { listLeads } from "@/lib/server/leads";
import type { LeadStatus } from "@/lib/configurator/types";
import { formatNextActionAt, getActionBucket } from "@/lib/notifications/schedule";

export const dynamic = "force-dynamic";

function money(value: number | null): string {
  if (value === null) return "—";
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value);
}

const INTEREST_LABELS: Record<string, string> = {
  kitchen: "Кухня",
  wardrobe: "Шкаф",
  dressing: "Гардеробная",
  dressers: "Комоды",
  other: "Другое",
};

function isStatus(value: string | undefined): value is LeadStatus {
  return Boolean(value) && (LEAD_STATUSES as readonly string[]).includes(value!);
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function AdminLeadsPage({ searchParams }: PageProps) {
  await connection();
  const raw = await searchParams;
  const filter = typeof raw.status === "string" && isStatus(raw.status) ? raw.status : undefined;
  const action =
    raw.action === "overdue" || raw.action === "today" ? raw.action : undefined;
  const view = raw.view === "table" ? "table" : "board";
  const now = new Date();
  const leads = await listLeads();
  const visible = leads.filter((lead) => {
    if (filter && statusOf(lead.status) !== filter) return false;
    if (action && getActionBucket(lead, now) !== action) return false;
    return true;
  });
  const counts = Object.fromEntries(
    LEAD_STATUSES.map((status) => [
      status,
      leads.filter((lead) => statusOf(lead.status) === status).length,
    ]),
  ) as Record<LeadStatus, number>;
  const actionCounts = {
    overdue: leads.filter((lead) => getActionBucket(lead, now) === "overdue").length,
    today: leads.filter((lead) => getActionBucket(lead, now) === "today").length,
  };

  const buildHref = (next: {
    status?: LeadStatus;
    action?: "overdue" | "today";
    view?: "board" | "table";
  }) => {
    const params = new URLSearchParams();
    if (next.status) params.set("status", next.status);
    if (next.action) params.set("action", next.action);
    if (next.view === "table") params.set("view", "table");
    const query = params.toString();
    return query ? `/admin/leads?${query}` : "/admin/leads";
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-2xl text-ink">Заявки</h1>
        <p className="mt-1 text-[0.78rem] text-ink/55">
          {leads.length === 0
            ? "Заявок пока нет."
            : `Всего заявок: ${leads.length}. Новые сверху.`}
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        <Link
          className={`chip ${filter === undefined && action === undefined ? "chip-copper" : ""}`}
          href={buildHref({})}
        >
          Все · {leads.length}
        </Link>
        {LEAD_STATUSES.map((status) => (
          <Link
            key={status}
            className={`chip ${filter === status ? "chip-copper" : ""}`}
            href={buildHref({ status, ...(action ? { action } : {}) })}
          >
            {LEAD_STATUS_LABELS[status]} · {counts[status]}
          </Link>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ink/40">
          Действия:
        </span>
        <Link
          className={`chip ${action === undefined ? "chip-copper" : ""}`}
          href={buildHref({ ...(filter ? { status: filter } : {}) })}
        >
          Все
        </Link>
        <Link
          className={`chip ${action === "overdue" ? "chip-copper" : ""}`}
          href={buildHref({ ...(filter ? { status: filter } : {}), action: "overdue" })}
        >
          Просрочено · {actionCounts.overdue}
        </Link>
        <Link
          className={`chip ${action === "today" ? "chip-copper" : ""}`}
          href={buildHref({ ...(filter ? { status: filter } : {}), action: "today" })}
        >
          Сегодня · {actionCounts.today}
        </Link>
        <Link className="link-line text-copper text-[0.72rem]" href="/admin/notifications">
          Все уведомления
        </Link>
        <span className="ml-auto flex gap-1">
          <Link
            href={buildHref({
              ...(filter ? { status: filter } : {}),
              ...(action ? { action } : {}),
            })}
            className={`chip ${view === "board" ? "chip-copper" : ""}`}
          >
            Воронка
          </Link>
          <Link
            href={buildHref({
              ...(filter ? { status: filter } : {}),
              ...(action ? { action } : {}),
              view: "table",
            })}
            className={`chip ${view === "table" ? "chip-copper" : ""}`}
          >
            Таблица
          </Link>
        </span>
      </div>

      {view === "board" ? (
        <section className="flex gap-3 overflow-x-auto pb-2">
          {LEAD_STATUSES.map((status) => {
            const cards = visible.filter((lead) => statusOf(lead.status) === status);
            return (
              <div
                key={status}
                className="min-w-[15.5rem] flex-1 rounded-2xl border border-ink/10 bg-white/25 p-3"
              >
                <div className="flex items-center justify-between gap-2 px-1">
                  <h2 className="text-[0.72rem] font-bold uppercase tracking-[0.08em] text-ink/55">
                    {LEAD_STATUS_LABELS[status]}
                  </h2>
                  <span className="text-[0.7rem] font-semibold text-ink/40">
                    {cards.length}
                  </span>
                </div>
                <div className="mt-2 space-y-2">
                  {cards.map((lead) => {
                    const overdue = getActionBucket(lead, now) === "overdue";
                    return (
                      <Link
                        key={lead.id}
                        href={`/admin/leads/${lead.id}`}
                        className="block rounded-xl border border-ink/10 bg-cream/80 px-3 py-2.5 transition-colors hover:border-copper/40"
                      >
                        <p className="text-[0.8rem] font-semibold leading-tight">
                          {lead.customer.name}
                        </p>
                        <p className="mt-1 text-[0.68rem] text-ink/50">
                          {INTEREST_LABELS[lead.interest ?? ""] ??
                            (lead.config?.kind === "wardrobe" ? "Шкаф" : lead.config ? "Кухня" : "—")}
                          {" · "}
                          {money(lead.dealAmount ?? lead.price?.total ?? null)}
                        </p>
                        <p
                          className={`mt-1 text-[0.66rem] ${
                            overdue ? "font-semibold text-red-900" : "text-ink/45"
                          }`}
                        >
                          {lead.nextActionAt
                            ? formatNextActionAt(lead.nextActionAt)
                            : "Без следующего действия"}
                        </p>
                        <p className="mt-0.5 text-[0.64rem] text-ink/40">
                          {lead.assignedTo ?? "Без ответственного"}
                        </p>
                      </Link>
                    );
                  })}
                  {cards.length === 0 ? (
                    <p className="px-1 py-3 text-[0.68rem] text-ink/35">Пусто</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </section>
      ) : (
      <section className="card-surface overflow-x-auto px-4 py-4">
        <table className="w-full min-w-[70rem] text-left text-[0.76rem]">
          <thead className="text-[0.56rem] uppercase tracking-[0.12em] text-ink/42">
            <tr>
              <th className="px-3 py-2 font-semibold">Дата</th>
              <th className="px-3 py-2 font-semibold">Клиент</th>
              <th className="px-3 py-2 font-semibold">Контакты</th>
              <th className="px-3 py-2 font-semibold">Статус</th>
              <th className="px-3 py-2 font-semibold">Сумма</th>
              <th className="px-3 py-2 font-semibold">Ответственный</th>
              <th className="px-3 py-2 font-semibold">След. действие</th>
              <th className="px-3 py-2 font-semibold">Проект</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((lead) => {
              const status = statusOf(lead.status);
              const overdue = getActionBucket(lead, now) === "overdue";
              return (
                <tr key={lead.id} className="border-t border-ink/7 align-top">
                  <td className="px-3 py-2 text-[0.72rem] text-ink/60">
                    {formatDateTime(lead.createdAt)}
                  </td>
                  <td className="px-3 py-2">
                    <Link
                      className="font-semibold underline decoration-ink/20 underline-offset-2"
                      href={`/admin/leads/${lead.id}`}
                    >
                      {lead.customer.name}
                    </Link>
                    <div className="text-[0.66rem] text-ink/45">
                      {INTEREST_LABELS[lead.interest ?? ""] ??
                        (lead.config?.kind === "wardrobe" ? "Шкаф" : lead.config ? "Кухня" : "—")}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-ink/65">
                    {lead.customer.contact}
                    {lead.customer.email ? ` · ${lead.customer.email}` : ""}
                  </td>
                  <td className="px-3 py-2">
                    <span className="chip">{LEAD_STATUS_LABELS[status]}</span>
                  </td>
                  <td className="px-3 py-2 font-semibold">
                    {money(lead.dealAmount ?? lead.price?.total ?? null)}
                  </td>
                  <td className="px-3 py-2 text-ink/65">{lead.assignedTo ?? "—"}</td>
                  <td className={`px-3 py-2 ${overdue ? "font-semibold text-red-900" : "text-ink/65"}`}>
                    {lead.nextActionAt ? formatNextActionAt(lead.nextActionAt) : "—"}
                  </td>
                  <td className="px-3 py-2">
                    {lead.projectId ? (
                      <Link
                        className="link-line text-copper"
                        href={`/admin/projects/${lead.projectId}`}
                      >
                        Открыть
                      </Link>
                    ) : (
                      <span className="text-ink/40">нет</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>
      )}
    </div>
  );
}
