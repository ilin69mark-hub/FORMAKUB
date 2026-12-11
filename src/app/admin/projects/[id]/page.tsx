import Link from "next/link";
import { formatDateTime } from "@/lib/format/date";
import { notFound } from "next/navigation";

import { ProjectEconomicsForm } from "@/components/admin/projects/ProjectEconomicsForm";
import { ProjectFiles } from "@/components/admin/projects/ProjectFiles";
import { BackLink } from "@/components/admin/BackLink";
import { listProjectFiles } from "@/lib/admin/project-files";
import { getStoredProject } from "@/lib/admin/project-economics";
import {
  loadProjectLeadStatusMap,
  projectStatusLabel,
  resolveProjectCustomer,
} from "@/lib/admin/project-status";
import { KITCHEN_MODULES } from "@/content/catalog";

export const dynamic = "force-dynamic";

function money(value: number | undefined): string {
  if (value === undefined) return "—";
  return `${new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value)} ₽`;
}

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const project = await getStoredProject(id);
  if (!project) notFound();

  const files = await listProjectFiles(id);
  const lead = (await loadProjectLeadStatusMap()).get(project.id);
  const status = lead?.status;
  const customer = resolveProjectCustomer(project, lead);
  const economics = project.economics ?? {};
  const margin =
    economics.costPrice !== undefined && economics.salePrice !== undefined
      ? economics.salePrice - economics.costPrice
      : undefined;
  const modules = project.config.kind === "kitchen" ? project.config.modules : [];

  return (
    <main className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackLink
            className="text-[0.7rem] text-ink/45 underline"
            fallbackHref="/admin/projects"
          >
            ← Назад
          </BackLink>
          <h1 className="font-display mt-2 text-3xl leading-tight">
            {customer.name ?? project.id}
          </h1>
          <p className="mt-1 text-[0.78rem] text-ink/55">
            Проект от {formatDateTime(project.createdAt)} ·{" "}
            <span className="chip">{projectStatusLabel(status)}</span>
            {lead ? (
              <>
                {" · "}
                <Link
                  className="text-copper underline"
                  href={`/admin/leads/${lead.leadId}`}
                >
                  Заявка
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <div className="text-right">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">
            Предварительный расчёт
          </p>
          <p className="font-display text-2xl">{money(project.price?.total)}</p>
          <div className="mt-1 flex flex-wrap justify-end gap-3 text-[0.72rem]">
            <Link
              className="text-copper underline"
              href={`/admin/calculations/${project.id}`}
            >
              Проверить расчёт
            </Link>
            <a
              className="text-copper underline"
              href={`/configurator/${project.config.kind}?project=${project.id}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Визуальный просмотр
            </a>
          </div>
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Фактическая экономика</h2>
          <p className="mt-1 text-[0.72rem] text-ink/50">
            Заполняется вручную после замера и договора. Предварительная цена —{" "}
            {money(project.price?.total)}.
          </p>
          <div className="mt-3">
            <ProjectEconomicsForm
              projectId={project.id}
              customerName={customer.name}
              customerContact={customer.contact}
              costPrice={economics.costPrice}
              salePrice={economics.salePrice}
              comment={economics.comment}
              contractNumber={project.contract?.number}
              contractDate={project.contract?.date}
            />
          </div>
          {(() => {
            const marginValue = margin ?? project.price?.marginAmount;
            const total = economics.salePrice ?? project.price?.total;
            const materials = project.price?.materialsCost;
            if (marginValue === undefined || total === undefined) return null;
            const share = total > 0 ? (marginValue / total) * 100 : 0;
            const markup = materials && materials > 0 ? (marginValue / materials) * 100 : 0;
            const tone = share >= 15 ? "text-emerald-700" : share >= 10 ? "text-amber-700" : "text-red-800";
            return (
              <div className="mt-3 rounded-xl border border-ink/10 px-3 py-2">
                <p className={`text-[0.9rem] font-semibold ${tone}`}>
                  Маржа {money(marginValue)} · {share.toFixed(1)} % в цене
                </p>
                <p className="text-[0.7rem] text-ink/50">
                  наценка {markup.toFixed(1)} % на материалы
                </p>
                <p className="mt-1 text-[0.66rem] text-ink/40">
                  «В цене» = маржа / итог клиента. «На материалы» = маржа / материалы.
                </p>
              </div>
            );
          })()}
        </div>

        <div className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Состав</h2>
          <dl className="mt-2 space-y-1 text-[0.78rem]">
            <div className="flex justify-between gap-3">
              <dt className="text-ink/50">Тип</dt>
              <dd>{project.config.kind === "kitchen" ? "Кухня" : "Шкаф"}</dd>
            </div>
            {project.config.kind === "kitchen" ? (
              <>
                <div className="flex justify-between gap-3">
                  <dt className="text-ink/50">Модулей</dt>
                  <dd>{modules.length}</dd>
                </div>
                <div className="text-ink/60">
                  {modules
                    .map((module) => KITCHEN_MODULES[module.type]?.shortLabel ?? module.type)
                    .join(", ")}
                </div>
              </>
            ) : null}
            <div className="flex justify-between gap-3">
              <dt className="text-ink/50">Материалы</dt>
              <dd>{money(project.price?.materialsCost)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink/50">Работы</dt>
              <dd>{money(project.price?.worksCost)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-ink/50">Маржа в расчёте</dt>
              <dd>{money(project.price?.marginAmount)}</dd>
            </div>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link className="chip" href={`/admin/projects/${project.id}/materials`}>Материалы</Link>
            <Link className="chip" href={`/admin/projects/${project.id}/works`}>Работы</Link>
            <Link className="chip" href={`/admin/projects/${project.id}/facades`}>Фасады</Link>
            <Link className="chip" href={`/admin/projects/${project.id}/countertop`}>Столешница</Link>
          </div>
        </div>
      </section>

      <section className="card-surface px-4 py-4">
        <h2 className="font-display text-lg">Документы</h2>
        <p className="mt-1 text-[0.72rem] text-ink/50">
          Договор, согласованный проект, чертежи, замер, спецификация. Файлы хранятся в томе данных.
        </p>
        <div className="mt-3">
          <ProjectFiles
            projectId={project.id}
            files={files.map((file) => ({
              id: file.id,
              kind: file.kind,
              name: file.name,
              size: file.size,
              version: file.version,
              uploadedAt: file.uploadedAt,
            }))}
          />
        </div>
      </section>
    </main>
  );
}
