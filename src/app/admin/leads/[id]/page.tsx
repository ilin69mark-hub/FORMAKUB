import Link from "next/link";
import { formatDateTime } from "@/lib/format/date";
import { notFound } from "next/navigation";
import { connection } from "next/server";

import { LeadCustomerForm } from "@/components/admin/leads/LeadCustomerForm";
import { LeadEditor } from "@/components/admin/leads/LeadEditor";
import { BackLink } from "@/components/admin/BackLink";
import { getLead } from "@/lib/admin/leads";
import {
  LEAD_STATUS_LABELS,
  statusOf,
} from "@/lib/configurator/lead-status";

export const dynamic = "force-dynamic";

function money(value: number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(value);
}

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const lead = await getLead(id);
  if (!lead) notFound();

  return (
    <main className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackLink
            className="text-[0.7rem] text-ink/45 underline"
            fallbackHref="/admin/leads"
          >
            ← Назад
          </BackLink>
          <h1 className="font-display mt-2 text-3xl leading-tight">{lead.customer.name}</h1>
          <p className="mt-1 text-[0.78rem] text-ink/55">
            Заявка от {formatDateTime(lead.createdAt)} ·{" "}
            <span className="chip">{LEAD_STATUS_LABELS[statusOf(lead.status)]}</span>
          </p>
        </div>
        <div className="text-right">
          <p className="text-[0.6rem] uppercase tracking-[0.12em] text-ink/40">Сумма</p>
          <p className="font-display text-2xl">
            {money(lead.dealAmount ?? lead.price?.total ?? null)} ₽
          </p>
        </div>
      </div>

      <section className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Клиент</h2>
          <div className="mt-2">
            <LeadCustomerForm
              leadId={lead.id}
              customer={lead.customer}
              source={lead.source}
              sourceManual={lead.sourceManual}
            />
          </div>
          {lead.projectId ? (
            <Link
              className="mt-3 inline-block text-[0.78rem] text-copper underline"
              href={`/admin/projects/${lead.projectId}`}
            >
              Открыть карточку проекта
            </Link>
          ) : null}
        </div>

        <div className="card-surface px-4 py-4">
          <h2 className="font-display text-lg">Ведение заявки</h2>
          <div className="mt-2">
            <LeadEditor
              leadId={lead.id}
              status={statusOf(lead.status)}
              assignedTo={lead.assignedTo}
              nextActionAt={lead.nextActionAt}
              lostReason={lead.lostReason}
              dealAmount={lead.dealAmount}
            />
          </div>
        </div>
      </section>

      <section className="card-surface px-4 py-4">
        <h2 className="font-display text-lg">История заметок</h2>
        {lead.notes && lead.notes.length > 0 ? (
          <ul className="mt-2 space-y-2">
            {[...lead.notes].reverse().map((note) => (
              <li key={note.id} className="rounded border border-ink/10 px-3 py-2">
                <div className="text-[0.66rem] text-ink/45">
                  {formatDateTime(note.createdAt)} · {note.authorId}
                </div>
                <div className="mt-1 whitespace-pre-wrap text-[0.8rem]">{note.text}</div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-2 text-[0.78rem] text-ink/45">Заметок пока нет.</p>
        )}
      </section>
    </main>
  );
}
