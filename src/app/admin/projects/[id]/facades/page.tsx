import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import {
  facadeMaterialLabel,
  handleLabel,
  hingeLabel,
} from "@/lib/configurator/display-labels";
import { getStoredProject } from "@/lib/admin/project-economics";

export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${value.toLocaleString("ru-RU")} ₽`;
}

export default async function ProjectFacadesPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getStoredProject(id);
  if (!project) notFound();
  const config = project.config;
  const line = project.price.lines.find((item) => item.label === "Фасады");
  const isKitchen = config.kind === "kitchen";

  const parameters = [
    ["Материал фасада", facadeMaterialLabel(config.facadeMaterial, isKitchen ? config.facadeFinish : undefined, config.facadeThickness)],
    ...(isKitchen
      ? [
          ["Ручки", handleLabel(config.handle)],
          ["Петли", hingeLabel(config.hinge)],
        ]
      : []),
  ];

  return (
    <main className="space-y-6">
      <header>
        <BackLink
          className="text-[0.72rem] text-copper underline"
          fallbackHref={`/admin/projects/${id}`}
        >
          ← Назад в проект
        </BackLink>
        <h1 className="font-display mt-2 text-3xl leading-tight">Фасады проекта</h1>
      </header>

      <section className="card-surface px-5 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-ink/12 pb-3">
          <h2 className="font-display text-lg">Параметры фасадов</h2>
          <p className="font-display text-xl tabular-nums">{money(line?.amount ?? 0)}</p>
        </div>
        <dl className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
          {parameters.map(([label, value]) => (
            <div key={label} className="border-b border-ink/8 pb-3">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ink/40">{label}</dt>
              <dd className="mt-1 text-[0.86rem] font-medium">{value}</dd>
            </div>
          ))}
        </dl>
        {line?.detail ? (
          <p className="mt-4 border-l-2 border-copper/40 pl-3 text-[0.82rem] leading-relaxed text-ink/65">
            {line.detail}
          </p>
        ) : null}
      </section>
    </main>
  );
}
