import type { StoredProject } from "@/lib/configurator/types";
import { appendAuditEvent } from "@/lib/server/audit";
import { readCollection, updateCollection } from "@/lib/server/store";

import type { ActorContext } from "./parameters";

export interface ProjectEconomicsPatch {
  customer?: { name: string; contact: string } | null;
  economics?: {
    costPrice?: number | null;
    salePrice?: number | null;
    comment?: string | null;
  };
  contract?: { number?: string | null; date?: string | null } | null;
  leadId?: string | null;
}

export async function getStoredProject(id: string): Promise<StoredProject | undefined> {
  const items = await readCollection<StoredProject>("projects.json");
  return items.find((item) => item.id === id);
}

export async function updateProjectEconomics(
  id: string,
  patch: ProjectEconomicsPatch,
  actor: ActorContext,
): Promise<StoredProject> {
  const now = new Date().toISOString();
  const updated = await updateCollection<StoredProject, StoredProject>(
    "projects.json",
    (items) => {
      const index = items.findIndex((item) => item.id === id);
      if (index < 0) throw new Error(`Проект "${id}" не найден.`);
      const current = items[index]!;
      const economics = {
        ...(current.economics ?? {}),
        ...(patch.economics?.costPrice === undefined
          ? {}
          : { costPrice: patch.economics.costPrice ?? undefined }),
        ...(patch.economics?.salePrice === undefined
          ? {}
          : { salePrice: patch.economics.salePrice ?? undefined }),
        ...(patch.economics?.comment === undefined
          ? {}
          : { comment: patch.economics.comment ?? undefined }),
      };
      for (const value of [economics.costPrice, economics.salePrice]) {
        if (value !== undefined && (!Number.isFinite(value) || value < 0)) {
          throw new Error("Суммы экономики должны быть неотрицательными числами.");
        }
      }
      const next: StoredProject = {
        ...current,
        ...(patch.customer === undefined
          ? {}
          : { customer: patch.customer ?? undefined }),
        economics,
        ...(patch.contract === undefined
          ? {}
          : {
              contract: patch.contract
                ? {
                    ...(patch.contract.number ? { number: patch.contract.number } : {}),
                    ...(patch.contract.date ? { date: patch.contract.date } : {}),
                  }
                : undefined,
            }),
        ...(patch.leadId === undefined ? {} : { leadId: patch.leadId ?? undefined }),
        updatedAt: now,
      };
      const copy = [...items];
      copy[index] = next;
      return { items: copy, result: next };
    },
  );

  await appendAuditEvent({
    action:
      patch.economics !== undefined
        ? "project.economics_update"
        : "project.update",
    entityType: "project",
    entityId: id,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: {
      economics: updated.economics ?? null,
    },
  });

  return updated;
}
