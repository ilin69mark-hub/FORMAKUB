import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import { countertopLabel } from "@/lib/configurator/display-labels";
import { getStoredProject } from "@/lib/admin/project-economics";

export const dynamic = "force-dynamic";

function plural(value: number, one: string, few: string, many: string): string {
  const mod10 = value % 10;
  const mod100 = value % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}

function money(value: number): string {
  return `${value.toLocaleString("ru-RU")} ₽`;
}

export default async function ProjectCountertopPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getStoredProject(id);
  if (!project) notFound();
  const config = project.config;
  const line = project.price.lines.find((item) => item.label === "Столешница");
  const modules = project.config.kind === "kitchen" ? project.config.modules : [];
  const pieces = modules.some((unit) => unit.type === "corner") ? 2 : 1;
  const cuts = modules.length > 0 ? pieces * 2 : 0;
  const cutouts = modules.filter(
    (unit) => unit.type === "sink" || unit.type === "hob" || unit.type === "hobOven",
  ).length;
  const meters = line?.detail?.split("·")[0]?.trim() ?? "—";

  return (
    <main className="space-y-6">
      <header>
        <BackLink
          className="text-[0.72rem] text-copper underline"
          fallbackHref={`/admin/projects/${id}`}
        >
          ← Назад в проект
        </BackLink>
        <h1 className="font-display mt-2 text-3xl leading-tight">Столешница проекта</h1>
      </header>

      <section className="card-surface px-5 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink/12 pb-3">
          <h2 className="font-display text-lg">Параметры столешницы</h2>
          <p className="font-display text-xl tabular-nums">{money(line?.amount ?? 0)}</p>
        </div>
        {config.kind === "kitchen" ? (
          <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
            <div className="border-b border-ink/8 pb-3">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ink/40">Материал</dt>
              <dd className="mt-1 text-[0.86rem] font-medium">
                {countertopLabel(config.countertop, config.countertopFinish, config.countertopThickness)}
              </dd>
            </div>
            <div className="border-b border-ink/8 pb-3">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ink/40">Детализация</dt>
              <dd className="mt-1 text-[0.86rem] font-medium">
                {meters} · {cuts} {plural(cuts, "рез", "реза", "резов")} · {cutouts} {plural(cutouts, "вырез", "выреза", "вырезов")}
              </dd>
            </div>
          </dl>
        ) : (
          <p className="mt-3 text-[0.8rem] text-ink/50">У шкафа столешницы нет.</p>
        )}
      </section>
    </main>
  );
}
