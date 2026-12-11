import type { Metadata } from "next";
import { formatDateTime } from "@/lib/format/date";
import Link from "next/link";

import type { PricingVersion } from "@/lib/admin/schema";
import { readCollection } from "@/lib/server/store";
import { listQaRuns, summarizeRuns } from "@/lib/qa/store";
import { dataDir } from "@/lib/server/storage/paths";
import { readdir, stat } from "node:fs/promises";
import path from "node:path";

async function lastBackup(): Promise<{ name: string; ageHours: number } | null> {
  try {
    const dir = path.join(dataDir(), "backups");
    const names = await readdir(dir);
    const files = names.filter((name) => name.endsWith(".db") || name.endsWith(".zip"));
    if (files.length === 0) return null;
    let newest: { name: string; mtime: number } | null = null;
    for (const name of files) {
      const info = await stat(path.join(dir, name));
      if (!newest || info.mtimeMs > newest.mtime) newest = { name, mtime: info.mtimeMs };
    }
    if (!newest) return null;
    return {
      name: newest.name,
      ageHours: Math.max(0, Math.round((Date.now() - newest.mtime) / 36e5)),
    };
  } catch {
    return null;
  }
}

import { sectionMetadata } from "../_components/section-route";

export const metadata: Metadata = sectionMetadata("system");
export const dynamic = "force-dynamic";

const ENGINEERING = [
  { href: "/admin/versions", title: "История публикаций", note: "версии цен и журнал действий" },
  { href: "/admin/modules", title: "Модули и правила", note: "пресеты и состав кухни" },
  { href: "/admin/rules", title: "Правила комплектации", note: "нормы, черновики и снимки" },
  { href: "/admin/diagnostics", title: "Диагностика", note: "валидация, покрытие формул, проблемы" },
  { href: "/admin/qa", title: "Геометрическое QA", note: "прогоны проверок геометрии" },
  { href: "/admin/data-sources", title: "Источники данных", note: "происхождение значений" },
  { href: "/admin/formulas", title: "Формулы", note: "реестр формул и зависимостей" },
  { href: "/admin/parameters", title: "Параметры", note: "геометрические константы" },
  { href: "/admin/catalogs", title: "Каталоги", note: "материалы и справочники" },
  { href: "/admin/hardware", title: "Фурнитура", note: "ручки, опоры" },
  { href: "/admin/lighting", title: "Освещение", note: "ленты, профили, блоки" },
  { href: "/admin/calculations", title: "Инспектор расчётов", note: "разбор сохранённых расчётов" },
] as const;

export default async function SystemPage() {
  const versions = await readCollection<PricingVersion>("pricing-versions.json");
  const published = versions
    .filter((version) => version.status === "published")
    .sort((a, b) => (b.publishedSeq ?? 0) - (a.publishedSeq ?? 0))[0];
  const draft = versions.find((version) => version.status === "draft");
  const backup = await lastBackup();
  const qaRuns = await listQaRuns().catch(() => []);
  const lastQa = summarizeRuns(qaRuns)[0] ?? null;
  const alerts = [
    ...(published ? [] : ["Нет опубликованной версии цен"]),
    ...(draft ? ["Есть неопубликованные изменения цен"] : []),
    ...(backup && backup.ageHours <= 24 ? [] : ["Бэкап старше 24 часов или отсутствует"]),
    ...(lastQa && (lastQa.status === "failed" || lastQa.counts.error > 0)
      ? [`QA: ошибок ${lastQa.counts.error} в последнем прогоне`]
      : []),
  ];

  return (
    <main className="space-y-6">
      <header className="space-y-2">
        <p className="eyebrow">
          Настройки и система
        </p>
        <h1 className="font-display text-3xl leading-tight">
          Настройки и система
        </h1>
        <p className="max-w-3xl text-[0.8rem] leading-relaxed text-ink/60">
          Состояние расчёта, публикаций и инженерные инструменты. Владельцу
          достаточно верхнего блока; остальное — для диагностики.
        </p>
      </header>

      {alerts.length > 0 ? (
        <section className="rounded-2xl border border-copper/30 bg-copper/5 px-5 py-4">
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

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Версия цен</p>
          <p className="mt-2 text-lg font-semibold">{published?.id ?? "не опубликована"}</p>
          <p className="text-[0.72rem] text-ink/50">
            {published ? `${formatDateTime(published.publishedAt)} · ${published.publishedBy ?? ""}` : "нужна публикация"}
          </p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Черновик</p>
          <p className="mt-2 text-lg font-semibold">{draft ? draft.id : "нет"}</p>
          <p className="text-[0.72rem] text-ink/50">
            {draft ? "есть неопубликованные изменения" : "изменений нет"}
          </p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Версий в истории</p>
          <p className="mt-2 text-lg font-semibold">{versions.length}</p>
          <p className="text-[0.72rem] text-ink/50">опубликованные и заменённые</p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Последний QA</p>
          <p className="mt-2 text-lg font-semibold">
            {lastQa ? `${lastQa.status} · ${lastQa.passRate}%` : "не запускался"}
          </p>
          <p className="text-[0.72rem] text-ink/50">
            {lastQa
              ? `${formatDateTime(lastQa.createdAt)} · ошибок ${lastQa.counts.error}`
              : "прогонов нет"}
          </p>
        </div>
        <div className="card-surface px-4 py-4">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Последний бэкап</p>
          <p className="mt-2 text-lg font-semibold">
            {backup ? `${backup.ageHours} ч назад` : "нет данных"}
          </p>
          <p className="text-[0.72rem] text-ink/50">{backup?.name ?? "бэкапы не найдены"}</p>
        </div>
      </section>

      <section className="card-surface px-4 py-4">
        <h2 className="font-display text-lg">Инженерные разделы</h2>
        <p className="mt-1 text-[0.75rem] text-ink/55">
          Эти страницы не показываются в основном меню. Открывайте по необходимости.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ENGINEERING.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded border border-ink/10 px-3 py-2 transition hover:border-copper/40"
            >
              <div className="text-[0.82rem] font-semibold">{item.title}</div>
              <div className="text-[0.7rem] text-ink/50">{item.note}</div>
            </Link>
          ))}
        </div>
      </section>

      <p className="text-[0.72rem] text-ink/40">
        Публикация цен — в разделе «Цены и тарифы», история версий — в «Публикациях».
      </p>
    </main>
  );
}
