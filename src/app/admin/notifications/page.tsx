import Link from "next/link";
import { connection } from "next/server";

import { buildNotificationsView } from "@/lib/admin/notifications";
import {
  NOTIFICATION_CHANNEL_LABELS,
  OUTBOX_KIND_LABELS,
} from "@/lib/notifications/types";
import type { OutboxStatus } from "@/lib/notifications/types";
import { formatDateTime } from "@/lib/format/date";

import { NotificationsSettings } from "./_components/NotificationsSettings";
import { OutboxRetryButton } from "./_components/OutboxRetryButton";

export const dynamic = "force-dynamic";

type TabKey = "overdue" | "today" | "soon" | "all";

const TABS: Array<{ key: TabKey; label: string }> = [
  { key: "overdue", label: "Просрочено" },
  { key: "today", label: "Сегодня" },
  { key: "soon", label: "7 дней" },
  { key: "all", label: "Все" },
];

const OUTBOX_STATUS_LABELS: Record<OutboxStatus, string> = {
  pending: "Ожидает",
  sent: "Отправлено",
  simulated: "Тест",
  failed: "Ошибка",
  cancelled: "Отменено",
};

function isTab(value: string | undefined): value is TabKey {
  return value === "overdue" || value === "today" || value === "soon" || value === "all";
}

interface PageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function NotificationsPage({ searchParams }: PageProps) {
  await connection();
  const raw = await searchParams;
  const tab: TabKey = isTab(typeof raw.tab === "string" ? raw.tab : undefined)
    ? (raw.tab as TabKey)
    : "overdue";

  const view = await buildNotificationsView();
  const rows = tab === "all" ? view.rows : view.rows.filter((row) => row.bucket === tab);

  return (
    <main className="space-y-5">
      <header className="space-y-2">
        <p className="eyebrow">Уведомления</p>
        <h1 className="font-display text-3xl leading-tight">Уведомления и напоминания</h1>
        <p className="max-w-3xl text-[0.8rem] leading-relaxed text-ink/60">
          Просроченные действия по заявкам, ближайшие сроки и отправки по внешним
          каналам. Напоминание уходит за {view.runtime.leadMinutes} мин до срока,
          просрочка повторяется каждые {view.runtime.repeatMinutes} мин
          {view.runtime.repeatMinutes === 0 ? " (повтор выключен)" : ""}.
        </p>
        <div className="flex flex-wrap items-center gap-2 text-[0.7rem]">
          <span className={`chip ${view.runtime.dryRun ? "chip-copper" : ""}`}>
            {view.runtime.dryRun ? "Тестовый режим (без отправки)" : "Реальная отправка"}
          </span>
          <span className="chip">
            Фоновая отправка: {view.runtime.workerEnabled ? "включена" : "выключена"}
          </span>
          <span className="chip">Обновлено: {formatDateTime(view.generatedAt)}</span>
        </div>
      </header>

      <section className="grid gap-3 sm:grid-cols-3">
        {(
          [
            ["Просрочено", view.counts.overdue, "text-red-900"],
            ["Сегодня", view.counts.today, "text-copper"],
            ["Ближайшие 7 дней", view.counts.soon, "text-ink"],
          ] as const
        ).map(([label, value, tone]) => (
          <div key={label} className="card-surface px-5 py-4">
            <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/45">{label}</p>
            <p className={`mt-2 font-display text-3xl ${tone}`}>{value}</p>
          </div>
        ))}
      </section>

      <section className="card-surface overflow-x-auto px-4 py-4">
        <div className="mb-3 flex flex-wrap gap-2">
          {TABS.map((item) => (
            <Link
              key={item.key}
              href={`/admin/notifications?tab=${item.key}`}
              className={`chip ${tab === item.key ? "chip-copper" : ""}`}
            >
              {item.label} · {item.key === "all" ? view.counts.total : view.counts[item.key]}
            </Link>
          ))}
        </div>

        {rows.length === 0 ? (
          <p className="py-3 text-[0.8rem] text-ink/45">
            {tab === "overdue"
              ? "Просроченных действий нет."
              : "В этой группе пока пусто."}
          </p>
        ) : (
          <table className="w-full min-w-[64rem] text-left text-[0.76rem]">
            <thead className="text-[0.56rem] uppercase tracking-[0.12em] text-ink/42">
              <tr>
                <th className="px-3 py-2 font-semibold">Срок</th>
                <th className="px-3 py-2 font-semibold">Клиент</th>
                <th className="px-3 py-2 font-semibold">Статус</th>
                <th className="px-3 py-2 font-semibold">Ответственный</th>
                <th className="px-3 py-2 font-semibold">Контакт</th>
                <th className="px-3 py-2 font-semibold">Заявка</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-ink/7 align-top">
                  <td
                    className={`px-3 py-2 font-mono text-[0.7rem] ${
                      row.bucket === "overdue" ? "font-semibold text-red-900" : "text-ink/65"
                    }`}
                  >
                    {row.dueLabel}
                  </td>
                  <td className="px-3 py-2 font-semibold">{row.name}</td>
                  <td className="px-3 py-2">
                    <span className="chip">{row.statusLabel}</span>
                  </td>
                  <td className="px-3 py-2 text-ink/65">{row.assignedTo ?? "—"}</td>
                  <td className="px-3 py-2 text-ink/65">{row.contact ?? "—"}</td>
                  <td className="px-3 py-2">
                    <Link
                      className="link-line text-copper"
                      href={`/admin/leads/${row.leadId}`}
                    >
                      Открыть
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <NotificationsSettings
        settings={view.settings}
        channels={view.channels}
        runtime={view.runtime}
      />

      <section className="card-surface px-4 py-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 className="font-display text-xl">Последние отправки</h2>
          <span className="text-[0.7rem] text-ink/42">до 30 записей</span>
        </div>
        {view.outbox.length === 0 ? (
          <p className="mt-3 text-[0.78rem] text-ink/45">Отправок пока не было.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left text-[0.74rem]">
              <thead className="text-[0.55rem] uppercase tracking-[0.12em] text-ink/42">
                <tr>
                  <th className="px-3 py-2 font-semibold">Создано</th>
                  <th className="px-3 py-2 font-semibold">Тип</th>
                  <th className="px-3 py-2 font-semibold">Канал</th>
                  <th className="px-3 py-2 font-semibold">Получатель</th>
                  <th className="px-3 py-2 font-semibold">Статус</th>
                  <th className="px-3 py-2 font-semibold">Ошибка</th>
                  <th className="px-3 py-2 font-semibold" />
                </tr>
              </thead>
              <tbody>
                {view.outbox.map((item) => (
                  <tr key={item.id} className="border-t border-ink/7 align-top">
                    <td className="px-3 py-2 font-mono text-[0.66rem] text-ink/60">
                      {formatDateTime(item.createdAt)}
                    </td>
                    <td className="px-3 py-2">{OUTBOX_KIND_LABELS[item.kind]}</td>
                    <td className="px-3 py-2">{NOTIFICATION_CHANNEL_LABELS[item.channel]}</td>
                    <td className="px-3 py-2 text-ink/65">{item.recipient}</td>
                    <td className="px-3 py-2">
                      <span className={`chip ${item.status === "failed" ? "chip-copper" : ""}`}>
                        {OUTBOX_STATUS_LABELS[item.status]}
                      </span>
                      {item.attempts > 0 ? (
                        <span className="ml-2 text-[0.62rem] text-ink/40">
                          попыток: {item.attempts}
                        </span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2 text-[0.7rem] text-red-900">
                      {item.lastError ?? ""}
                    </td>
                    <td className="px-3 py-2">
                      {item.status === "failed" ? (
                        <OutboxRetryButton id={item.id} />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
