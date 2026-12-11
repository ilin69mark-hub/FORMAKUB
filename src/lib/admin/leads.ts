import { randomUUID } from "node:crypto";

import type { LeadCustomer, LeadNote, LeadStatus, StoredLead } from "@/lib/configurator/types";
import { leadStatusOf } from "@/lib/configurator/lead-status";
import { appendAuditEvent } from "@/lib/server/audit";
import { readCollection, updateCollection } from "@/lib/server/store";

import type { ActorContext } from "./parameters";

export interface LeadPatch {
  status?: LeadStatus;
  assignedTo?: string | null;
  nextActionAt?: string | null;
  lostReason?: string | null;
  dealAmount?: number | null;
  note?: string;
  source?: string | null;
  sourceManual?: boolean;
  customer?: Partial<
    Pick<
      LeadCustomer,
      | "lastName"
      | "firstName"
      | "middleName"
      | "phone"
      | "contact"
      | "email"
      | "preferredContact"
      | "comment"
    >
  >;
}

export async function getLead(id: string): Promise<StoredLead | undefined> {
  const items = await readCollection<StoredLead>("leads.json");
  return items.find((item) => item.id === id);
}

export function statusOf(lead: StoredLead): LeadStatus {
  return leadStatusOf(lead.status);
}

export async function updateLead(
  id: string,
  patch: LeadPatch,
  actor: ActorContext,
): Promise<StoredLead> {
  const now = new Date().toISOString();

  const updated = await updateCollection<StoredLead, StoredLead>(
    "leads.json",
    (items) => {
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) throw new Error(`Заявка "${id}" не найдена.`);
      const current = items[index]!;
      const nextStatus = patch.status ?? statusOf(current);
      const lostReason =
        patch.lostReason === undefined ? current.lostReason : patch.lostReason ?? undefined;
      if (nextStatus === "lost" && !lostReason?.trim()) {
        throw new Error("Для статуса «Отказ» укажите причину.");
      }
      if (patch.dealAmount !== undefined && patch.dealAmount !== null) {
        if (!Number.isFinite(patch.dealAmount) || patch.dealAmount < 0) {
          throw new Error("Сумма сделки должна быть неотрицательным числом.");
        }
      }

      const notes: LeadNote[] = [...(current.notes ?? [])];
      if (patch.note?.trim()) {
        notes.push({
          id: randomUUID(),
          authorId: actor.actorId,
          text: patch.note.trim(),
          createdAt: now,
        });
      }

      let customer = current.customer;
      if (patch.customer) {
        const merged: LeadCustomer = { ...current.customer, ...patch.customer } as LeadCustomer;
        const fio = [merged.lastName, merged.firstName, merged.middleName]
          .filter((part) => part?.trim())
          .join(" ")
          .trim();
        customer = { ...merged, name: fio || merged.name };
      }

      const next: StoredLead = {
        ...current,
        status: nextStatus,
        ...(customer === undefined ? {} : { customer }),
        ...(patch.source === undefined
          ? {}
          : { source: patch.source?.trim() || undefined }),
        ...(patch.sourceManual === undefined
          ? {}
          : { sourceManual: patch.sourceManual || undefined }),
        ...(patch.assignedTo === undefined
          ? {}
          : { assignedTo: patch.assignedTo ?? undefined }),
        ...(patch.nextActionAt === undefined
          ? {}
          : { nextActionAt: patch.nextActionAt ?? null }),
        ...(lostReason === undefined ? {} : { lostReason }),
        ...(patch.dealAmount === undefined
          ? {}
          : { dealAmount: patch.dealAmount ?? undefined }),
        notes,
        updatedAt: now,
        updatedBy: actor.actorId,
      };

      const copy = [...items];
      copy[index] = next;
      return { items: copy, result: next };
    },
  );

  await appendAuditEvent({
    action: patch.note?.trim() ? "lead.note" : "lead.update",
    entityType: "lead",
    entityId: id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      status: updated.status,
      assignedTo: updated.assignedTo ?? null,
      dealAmount: updated.dealAmount ?? null,
      lostReason: updated.lostReason ?? null,
    },
  });

  return updated;
}
