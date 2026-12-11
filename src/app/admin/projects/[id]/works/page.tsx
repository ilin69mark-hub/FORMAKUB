import { notFound } from "next/navigation";

import { PRODUCTION_WORKS } from "@/content/production";

import { BackLink } from "@/components/admin/BackLink";
import { getStoredProject } from "@/lib/admin/project-economics";
import { calculateBreakdown } from "@/lib/configurator/engine";
import { resolveCalculationInputs } from "@/lib/server/data-resolver";

export const dynamic = "force-dynamic";

function money(value: number): string {
  return `${value.toLocaleString("ru-RU")} ₽`;
}

function workLabel(label: string): string {
  return label.replace(/,\s*₽[^,]*$/, "");
}

function unitShort(id: string, unit: string): string {
  if (id.includes("slide")) return "комплект";
  if (unit === "RUB") return "проект";
  if (unit === "RUB_PER_M") return "м";
  if (unit === "RUB_PER_SQM") return "м²";
  return "шт";
}

function groupOf(id: string): string {
  if (id.includes("cut") || id.includes("drill") || id.includes("edge")) return "Подготовка";
  if (id.includes("countertop") || id.includes("bracket")) return "Столешница";
  if (id.includes("oven") || id.includes("microwave") || id.includes("hob") || id.includes("sink") || id.includes("hood")) return "Техника";
  if (id.includes("lighting")) return "Подсветка";
  if (id.includes("packing") || id.includes("loading") || id.includes("delivery")) return "Финиш";
  if (id.includes("hinge") || id.includes("door") || id.includes("facade") || id.includes("handle") || id.includes("push")) return "Фасады";
  if (id.includes("shelf") || id.includes("drawer") || id.includes("bottle") || id.includes("dish")) return "Наполнение";
  return "Сборка корпуса";
}

const GROUP_ORDER = [
  "Подготовка",
  "Сборка корпуса",
  "Наполнение",
  "Фасады",
  "Столешница",
  "Техника",
  "Подсветка",
  "Финиш",
] as const;

export default async function ProjectWorksPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const project = await getStoredProject(id);
  if (!project) notFound();
  const line = project.price.lines.find((item) => item.label === "Работы");

  let workLines = project.price.workLines ?? [];
  let computed = false;
  if (workLines.length === 0) {
    try {
      const resolved = await resolveCalculationInputs({
        operation: "create",
        config: project.config,
      });
      if (resolved.ok) {
        const breakdown = calculateBreakdown(
          project.config,
          resolved.value.request.inputs,
        );
        workLines = breakdown.workLines ?? [];
        computed = workLines.length > 0;
      }
    } catch {
      // остаётся каталожный вид
    }
  }

  const groups = GROUP_ORDER.map((group) => ({
    group,
    items: PRODUCTION_WORKS.filter((work) => groupOf(work.id) === group),
  })).filter((entry) => entry.items.length > 0);

  return (
    <main className="space-y-6">
      <header>
        <BackLink
          className="text-[0.72rem] text-copper underline"
          fallbackHref={`/admin/projects/${id}`}
        >
          ← Назад в проект
        </BackLink>
        <h1 className="font-display mt-2 text-3xl leading-tight">Работы проекта</h1>
        <p className="mt-1 text-[0.78rem] text-ink/55">
          Производственные операции и ставки. Итог блока в проекте: <strong>{money(line?.amount ?? 0)}</strong>.
        </p>
      </header>

      {workLines.length > 0 ? (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
          {Array.from(new Set(workLines.map((line) => line.group))).map((group) => {
            const items = workLines.filter((line) => line.group === group);
            const subtotal = items.reduce((sum, line) => sum + line.amount, 0);
            return (
              <section key={group} className="card-surface px-5 py-5">
                <div className="flex items-baseline justify-between gap-3 border-b border-ink/12 pb-3">
                  <h2 className="font-display text-lg">{group}</h2>
                  <p className="text-[0.8rem] font-semibold tabular-nums">{money(subtotal)}</p>
                </div>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full table-auto text-left text-[0.8rem]">
                    <thead className="text-ink/45">
                      <tr>
                        <th className="py-1 pr-3 font-medium">Операция</th>
                        <th className="py-1 pr-3 text-right font-medium">Кол-во</th>
                        <th className="py-1 pr-3 text-right font-medium">Ставка</th>
                        <th className="py-1 text-right font-medium">Итого</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((line) => (
                        <tr key={line.id} className="border-t border-ink/8">
                          <td className="py-2 pr-3">{line.label}</td>
                          <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                            {line.quantity} {line.unit}
                          </td>
                          <td className="py-2 pr-3 text-right tabular-nums whitespace-nowrap">
                            {money(line.rate)}/{line.unit}
                          </td>
                          <td className="py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                            {money(line.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            );
          })}
          </div>
          <p className="text-[0.85rem] font-semibold">
            Итого работы: {money(workLines.reduce((sum, line) => sum + line.amount, 0))}
          </p>
          {computed ? (
            <p className="text-[0.68rem] text-ink/45">
              Детализация посчитана по текущей версии цен: у проекта не было сохранённого списка работ.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <p className="text-[0.78rem] text-ink/55">
            У этого проекта ещё нет сохранённой детализации работ. Пересчитайте проект, чтобы увидеть количества.
          </p>
          {groups.map((entry) => (
            <section key={entry.group} className="card-surface px-5 py-5">
              <h2 className="font-display border-b border-ink/12 pb-3 text-lg">{entry.group}</h2>
              <ul className="mt-2 divide-y divide-ink/8">
                {entry.items.map((work) => (
                  <li key={work.id} className="flex flex-wrap items-baseline justify-between gap-3 py-2.5">
                    <span className="text-[0.84rem]">{workLabel(work.label)}</span>
                    <span className="text-[0.84rem] font-semibold tabular-nums">
                      {money(work.value)}/{unitShort(work.id, work.unit)}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </main>
  );
}
