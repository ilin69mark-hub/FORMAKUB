import Link from "next/link";
import { formatDateTime } from "@/lib/format/date";
import { connection } from "next/server";
import { ArrowUpRight } from "lucide-react";

import {
  ActivityChart,
  RevenueChart,
  StatusBars,
  type MonthPoint,
} from "@/components/admin/DashboardCharts";
import { getAdminOverview } from "@/app/admin/_data/source";
import { listLeads } from "@/lib/server/leads";
import { readCollection } from "@/lib/server/store";
import { statusOf, LEAD_STATUS_LABELS } from "@/lib/configurator/lead-status";
import {
  buildProjectLeadStatusMap,
  projectStatusLabel,
} from "@/lib/admin/project-status";
import { classifyLeadActions, countActions } from "@/lib/admin/notifications";
import { listStoreOrders } from "@/lib/store/service";

function formatRub(value: number): string {
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

function last30DaysCutoff(): number {
  return Date.now() - 30 * 24 * 60 * 60 * 1000;
}

function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function lastMonths(count: number): Array<{ key: string; label: string }> {
  const now = new Date();
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(now.getFullYear(), now.getMonth() - (count - 1 - index), 1);
    return {
      key: monthKey(date),
      label: date.toLocaleDateString("ru-RU", { month: "short" }),
    };
  });
}

export async function OverviewScreen() {
  await connection();
  const overview = await getAdminOverview();
  const [leads, projects, orders] = await Promise.all([
    listLeads(),
    readCollection<{
      id?: string;
      createdAt?: string;
      config?: { kind?: string };
      price?: { total?: number; marginAmount?: number };
    }>("projects.json"),
    listStoreOrders(),
  ]);
  const cutoff = last30DaysCutoff();
  const recentLeads = leads.filter(
    (lead) => Date.parse(lead.createdAt) >= cutoff,
  );
  const recentProjects = projects.filter(
    (project) => project.createdAt !== undefined && Date.parse(project.createdAt) >= cutoff,
  );
  const newLeads = leads.filter((lead) => statusOf(lead.status) === "new").length;
  const closed = recentLeads.filter((lead) => statusOf(lead.status) === "completed").length;
  const projectsSum = recentProjects.reduce(
    (sum, project) => sum + (project.price?.total ?? 0),
    0,
  );
  const marginSum = recentProjects.reduce(
    (sum, project) => sum + (project.price?.marginAmount ?? 0),
    0,
  );
  const average = recentProjects.length > 0 ? Math.round(projectsSum / recentProjects.length) : 0;
  const conversion =
    recentLeads.length > 0 ? Math.round((closed / recentLeads.length) * 1000) / 10 : 0;
  const actionRows = classifyLeadActions(leads);
  const actionCounts = countActions(actionRows);
  const alerts = [
    ...(overview.currentPriceVersion ? [] : ["Нет опубликованной версии цен"]),
    ...(overview.pricing.draftVersions > 0 ? ["Есть неопубликованные изменения цен"] : []),
    ...(newLeads > 0 ? [`Новых заявок без ответа: ${newLeads}`] : []),
    ...(actionCounts.overdue > 0
      ? [`Просроченных действий по заявкам: ${actionCounts.overdue}`]
      : []),
  ];
  const lastLeads = leads.slice(0, 5);
  const projectLeadStatuses = buildProjectLeadStatusMap(leads);
  const lastProjects = [...projects]
    .filter((project) => project.createdAt !== undefined)
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
    .slice(0, 5);

  const months = lastMonths(6);
  const monthly: MonthPoint[] = months.map((month) => {
    const monthLeads = leads.filter(
      (lead) => lead.createdAt.slice(0, 7) === month.key,
    );
    const monthProjects = projects.filter(
      (project) => project.createdAt?.slice(0, 7) === month.key,
    );
    const monthOrders = orders.filter(
      (order) => order.createdAt.slice(0, 7) === month.key,
    );
    return {
      label: month.label,
      leads: monthLeads.length,
      orders: monthOrders.length,
      revenue: monthOrders
        .filter((order) => order.paymentStatus === "paid")
        .reduce((sum, order) => sum + order.total, 0),
      margin: monthProjects.reduce(
        (sum, project) => sum + (project.price?.marginAmount ?? 0),
        0,
      ),
    };
  });

  const paidRevenue = orders
    .filter((order) => order.paymentStatus === "paid")
    .reduce((sum, order) => sum + order.total, 0);
  const newOrders = orders.filter((order) => order.status === "new").length;
  const unpaidOrders = orders.filter(
    (order) => order.paymentStatus === "unpaid" && order.status !== "cancelled",
  ).length;
  const statusItems = [
    { label: "Новые", value: leads.filter((lead) => statusOf(lead.status) === "new").length, tone: "bg-[#b8794a]" },
    { label: "В работе", value: leads.filter((lead) => ["contacted", "measurement", "estimate", "negotiation"].includes(statusOf(lead.status))).length, tone: "bg-[#8b7355]" },
    { label: "Договор", value: leads.filter((lead) => statusOf(lead.status) === "contract").length, tone: "bg-[#4f6b57]" },
    { label: "Производство", value: leads.filter((lead) => ["production", "installation"].includes(statusOf(lead.status))).length, tone: "bg-[#3f5a48]" },
    { label: "Закрыты", value: leads.filter((lead) => statusOf(lead.status) === "completed").length, tone: "bg-emerald-600" },
  ];

  return (
    <>
      <header className="mb-6 max-w-3xl">
        <p className="eyebrow">Обзор</p>
        <h1 className="font-display mt-2 text-3xl leading-tight">Обзор</h1>
        <p className="mt-2 text-[0.84rem] leading-relaxed text-ink/55">
          Заявки, проекты и заказы в одном месте. Сначала — то, что требует
          внимания, затем динамика и последние записи.
        </p>
      </header>

      {alerts.length > 0 ? (
        <section className="mb-4 rounded-2xl border border-copper/30 bg-copper/5 px-5 py-4">
          <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-copper">
            Требует внимания
          </p>
          <ul className="mt-2 list-disc pl-5 text-[0.8rem] text-ink/75">
            {alerts.map((alert) => (
              <li key={alert}>{alert}</li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mb-4">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { label: "Заявки за 30 дней", value: String(recentLeads.length), hint: `без ответа: ${newLeads}` },
            { label: "Проекты за 30 дней", value: String(recentProjects.length), hint: `на сумму ${formatRub(projectsSum)}` },
            { label: "Заказы магазина", value: String(orders.length), hint: `новых: ${newOrders} · не оплачено: ${unpaidOrders}` },
            { label: "Оплачено в магазине", value: formatRub(paidRevenue), hint: "по отмеченным вручную заказам" },
            { label: "Средний чек", value: formatRub(average), hint: "по проектам за 30 дней" },
            { label: "Маржа", value: formatRub(marginSum), hint: projectsSum > 0 ? `${Math.round((marginSum / projectsSum) * 1000) / 10} % от суммы` : "нет данных" },
            { label: "Конверсия", value: `${conversion} %`, hint: "закрыто / заявки за 30 дней" },
            { label: "Закрыто", value: String(closed), hint: "заявок за 30 дней" },
          ].map((card) => (
            <div key={card.label} className="card-surface px-5 py-5">
              <p className="text-[0.62rem] font-bold uppercase tracking-[0.16em] text-ink/42">
                {card.label}
              </p>
              <p className="mt-2 font-display text-3xl text-ink">{card.value}</p>
              <p className="mt-1 text-[0.7rem] text-ink/45">{card.hint}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-4 grid gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="card-surface px-5 py-5">
          <h2 className="font-display text-xl">Заявки и заказы</h2>
          <p className="mt-1 text-[0.72rem] text-ink/45">Последние 6 месяцев</p>
          <ActivityChart data={monthly} />
        </div>
        <div className="card-surface px-5 py-5">
          <h2 className="font-display text-xl">Выручка и маржа</h2>
          <p className="mt-1 text-[0.72rem] text-ink/45">
            Оплаченные заказы и расчётная маржа проектов
          </p>
          <RevenueChart data={monthly} />
        </div>
      </section>

      <section className="mb-4 grid gap-4 lg:grid-cols-2">
        <div className="card-surface px-5 py-5">
          <h2 className="font-display text-xl">Заявки по этапам</h2>
          <div className="mt-3">
            <StatusBars items={statusItems} />
          </div>
        </div>
        <div className="card-surface px-5 py-5">
          <h2 className="font-display text-xl">Что сделать сегодня</h2>
          <ul className="mt-3 space-y-2 text-[0.8rem] text-ink/65">
            <li className="flex items-center justify-between gap-3 border-b border-ink/8 pb-2">
              <span>Новые заявки без ответа</span>
              <span className="font-semibold">{newLeads}</span>
            </li>
            <li className="flex items-center justify-between gap-3 border-b border-ink/8 pb-2">
              <span>Просроченные действия</span>
              <span className="font-semibold">{actionCounts.overdue}</span>
            </li>
            <li className="flex items-center justify-between gap-3 border-b border-ink/8 pb-2">
              <span>Заказы без оплаты</span>
              <span className="font-semibold">{unpaidOrders}</span>
            </li>
            <li className="flex items-center justify-between gap-3">
              <span>Неопубликованные цены</span>
              <span className="font-semibold">
                {overview.pricing.draftVersions > 0 ? "есть черновик" : "нет"}
              </span>
            </li>
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link href="/admin/leads?status=new" className="chip chip-copper">
              Открыть новые заявки
            </Link>
            <Link href="/admin/store" className="chip">
              Заказы магазина
            </Link>
          </div>
        </div>
      </section>

      {overview.errors.length > 0 && (
        <div className="mb-4 rounded-2xl border border-red-700/20 bg-red-600/8 px-5 py-4 text-[0.78rem] text-red-900">
          <p className="font-semibold">Часть источников недоступна</p>
          <ul className="mt-2 list-disc pl-5">
            {overview.errors.map((error) => (
              <li key={error}>{error}</li>
            ))}
          </ul>
        </div>
      )}

      {actionRows.length > 0 ? (
        <section className="card-surface mb-4 px-5 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-xl">Просроченные и ближайшие действия</h2>
            <Link href="/admin/notifications" className="link-line text-copper">
              Все уведомления
            </Link>
          </div>
          <ul className="mt-3 divide-y divide-ink/8">
            {actionRows.slice(0, 5).map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-3 py-2">
                <div>
                  <Link
                    href={`/admin/leads/${row.leadId}`}
                    className="text-[0.84rem] font-semibold underline decoration-ink/20 underline-offset-2"
                  >
                    {row.name}
                  </Link>
                  <div className="text-[0.68rem] text-ink/45">
                    {row.bucket === "overdue"
                      ? "Просрочено"
                      : row.bucket === "today"
                        ? "Сегодня"
                        : "Скоро"}{" "}
                    · {row.assignedTo ?? "без ответственного"}
                  </div>
                </div>
                <div
                  className={`text-[0.78rem] font-semibold ${
                    row.bucket === "overdue" ? "text-red-900" : "text-ink/70"
                  }`}
                >
                  {row.dueLabel}
                </div>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <section className="card-surface px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl">Последние заявки</h2>
            <Link href="/admin/leads" className="link-line text-copper">Все</Link>
          </div>
          <ul className="mt-3 divide-y divide-ink/8">
            {lastLeads.length === 0 ? (
              <li className="py-3 text-[0.78rem] text-ink/45">Заявок пока нет.</li>
            ) : (
              lastLeads.map((lead) => (
                <li key={lead.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <Link
                      href={`/admin/leads/${lead.id}`}
                      className="text-[0.84rem] font-semibold underline decoration-ink/20 underline-offset-2"
                    >
                      {lead.customer.name}
                    </Link>
                    <div className="text-[0.68rem] text-ink/45">
                      {LEAD_STATUS_LABELS[statusOf(lead.status)]} · {formatDateTime(lead.createdAt)}
                    </div>
                  </div>
                  <div className="text-[0.8rem] font-semibold">
                    {formatRub(lead.dealAmount ?? lead.price?.total ?? 0)}
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="card-surface px-5 py-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl">Последние проекты</h2>
            <Link href="/admin/projects" className="link-line text-copper">Все</Link>
          </div>
          <ul className="mt-3 divide-y divide-ink/8">
            {lastProjects.length === 0 ? (
              <li className="py-3 text-[0.78rem] text-ink/45">Проектов пока нет.</li>
            ) : (
              lastProjects.map((project) => (
                <li key={project.id} className="flex items-center justify-between gap-3 py-2">
                  <div>
                    <Link
                      href={`/admin/projects/${project.id}`}
                      className="text-[0.84rem] font-semibold underline decoration-ink/20 underline-offset-2"
                    >
                      {projectLeadStatuses.get(project.id ?? "")?.customer.name ??
                        "Клиент не указан"}
                    </Link>
                    <div className="text-[0.68rem] text-ink/45">
                      {project.config?.kind === "wardrobe" ? "Шкаф" : "Кухня"} ·{" "}
                      {projectStatusLabel(
                        project.id
                          ? projectLeadStatuses.get(project.id)?.status
                          : undefined,
                      )}{" "}
                      · {formatDateTime(project.createdAt)}
                    </div>
                  </div>
                  <div className="text-[0.8rem] font-semibold">
                    {formatRub(project.price?.total ?? 0)}
                  </div>
                </li>
              ))
            )}
          </ul>
        </section>
      </div>

      <section className="card-surface mt-4 px-5 py-5">
        <h2 className="font-display text-xl">Быстрые действия</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link className="chip chip-copper" href="/admin/store">
            Заказы магазина
          </Link>
          <Link className="chip" href="/admin/store/products/new">
            Добавить товар
          </Link>
          <Link className="chip" href="/admin/leads?status=new">
            Новые заявки
          </Link>
          <Link className="chip" href="/admin/projects">
            Проекты
          </Link>
          <Link className="chip" href="/admin/prices">
            Цены
          </Link>
          <Link className="chip" href="/admin/system">
            Настройки и система
          </Link>
        </div>
        <p className="mt-3 text-[0.72rem] text-ink/45">
          Цены: {overview.currentPriceVersion ? "опубликованы" : "не опубликованы"} ·{" "}
          {overview.pricing.draftVersions > 0
            ? "есть неопубликованные изменения"
            : "черновика нет"}
        </p>
      </section>

      <Link
        href="/admin/leads"
        className="mt-4 flex items-center justify-between rounded-2xl border border-ink/10 px-5 py-4 text-[0.8rem] font-semibold text-ink/60 transition-colors hover:bg-ink/5"
      >
        Все заявки и клиенты
        <ArrowUpRight size={15} />
      </Link>
    </>
  );
}

