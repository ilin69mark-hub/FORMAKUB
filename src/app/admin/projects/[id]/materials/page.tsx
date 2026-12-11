import { notFound } from "next/navigation";

import { BackLink } from "@/components/admin/BackLink";
import {
  bodyMaterialLabel,
  countertopLabel,
  facadeMaterialLabel,
  handleLabel,
  hingeLabel,
  plinthLabel,
} from "@/lib/configurator/display-labels";
import { getStoredProject } from "@/lib/admin/project-economics";

export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${value.toLocaleString("ru-RU")} ₽`;
}

function detailParts(detail?: string): string[] {
  if (!detail) return [];
  return detail
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean);
}

export default async function ProjectMaterialsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getStoredProject(id);
  if (!project) notFound();
  const config = project.config;
  const lines = project.price.lines.filter((line) =>
    ["Корпус", "Задняя стенка", "Кромка", "Крепёж", "Полки", "Ящики"].some((label) =>
      line.label.includes(label),
    ),
  );

  const parameters =
    config.kind === "kitchen"
      ? [
          ["Корпус", bodyMaterialLabel(config.bodyFinish)],
          ["Фасады", facadeMaterialLabel(config.facadeMaterial, config.facadeFinish, config.facadeThickness)],
          ["Столешница", countertopLabel(config.countertop, config.countertopFinish, config.countertopThickness)],
          ["Цоколь", config.plinth ? plinthLabel(config.plinthMaterial, config.plinthFinish, config.plinthThickness) : "не выбран"],
          ["Ручки", handleLabel(config.handle)],
          ["Петли", hingeLabel(config.hinge)],
        ]
      : [
          ["Корпус", bodyMaterialLabel(config.bodyFinish)],
          ["Фасады", facadeMaterialLabel(config.facadeMaterial, undefined, config.facadeThickness)],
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
        <h1 className="font-display mt-2 text-3xl leading-tight">Материалы проекта</h1>
        <p className="mt-1 max-w-3xl text-[0.78rem] text-ink/55">
          Точные материалы, декоры и фурнитура из конфигурации, плюс сохранённая детализация по блокам корпуса.
        </p>
      </header>

      <section className="card-surface max-w-[1100px] px-5 py-5">
        <h2 className="font-display text-lg">Параметры материалов</h2>
        <dl className="mt-4 grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
          {parameters.map(([label, value]) => (
            <div key={label} className="border-b border-ink/8 pb-3">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-ink/40">{label}</dt>
              <dd className="mt-1 text-[0.86rem] font-medium">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="grid max-w-[1100px] gap-4 md:grid-cols-2">
        {lines.map((line) => (
          <article key={line.label} className="card-surface px-4 py-4">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-ink/12 pb-2.5">
              <h2 className="font-display text-[1.02rem]">{line.label}</h2>
              <p className="font-display text-lg tabular-nums">{money(line.amount)}</p>
            </div>
            <ul className="mt-2 space-y-1">
              {detailParts(line.detail).map((part, index) => (
                <li
                  key={`${part}-${index}`}
                  className="border-l-2 border-copper/40 pl-2.5 text-[0.78rem] leading-relaxed"
                >
                  {part}
                </li>
              ))}
            </ul>
          </article>
        ))}
        {lines.length === 0 ? (
          <p className="text-[0.8rem] text-ink/50">В сохранённом расчёте нет детализации материалов.</p>
        ) : null}
      </section>
    </main>
  );
}
