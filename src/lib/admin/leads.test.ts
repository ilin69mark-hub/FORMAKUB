import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { StoredLead } from "@/lib/configurator/types";
import {
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  leadStatusOf,
} from "@/lib/configurator/lead-status";
import { readCollection, updateCollection } from "@/lib/server/store";

import { getLead, updateLead } from "./leads";

let dir = "";

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-leads-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  delete process.env.FORMAKUB_STORAGE;
  const lead: StoredLead = {
    id: "lead-test",
    createdAt: "2026-12-03T00:00:00.000Z",
    status: "new",
    customer: {
      name: "Тест",
      contact: "+7 900 000-00-00",
      preferredContact: "phone",
      consent: true,
    },
    price: null,
  };
  await updateCollection<StoredLead, void>("leads.json", (items) => ({
    items: [...items, lead],
    result: undefined,
  }));
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

describe("lead CRM update", () => {
  it("меняет статус, ответственного и добавляет заметку", async () => {
    const updated = await updateLead(
      "lead-test",
      {
        status: "contacted",
        assignedTo: "Иван",
        nextActionAt: "2026-12-05",
        note: "Перезвонить после замера",
      },
      { actorId: "admin", actorRole: "calc-admin" },
    );
    expect(updated.status).toBe("contacted");
    expect(updated.assignedTo).toBe("Иван");
    expect(updated.notes).toHaveLength(1);
    expect(updated.notes?.[0]?.text).toContain("Перезвонить");
  });

  it("требует причину для «отказа»", async () => {
    await expect(
      updateLead(
        "lead-test",
        { status: "lost" },
        { actorId: "admin", actorRole: "calc-admin" },
      ),
    ).rejects.toThrow(/причину/i);
    const lead = await getLead("lead-test");
    expect(lead?.status).toBe("contacted");
  });

  it("фиксирует сумму сделки и причину отказа", async () => {
    const updated = await updateLead(
      "lead-test",
      { status: "lost", lostReason: "Дорого", dealAmount: 45000 },
      { actorId: "admin", actorRole: "calc-admin" },
    );
    expect(updated.status).toBe("lost");
    expect(updated.lostReason).toBe("Дорого");
    expect(updated.dealAmount).toBe(45000);
    const stored = await readCollection<StoredLead>("leads.json");
    expect(stored[0]?.updatedBy).toBe("admin");
  });

  it("жизненный цикл: от новой до закрытой; «Выиграна» отсутствует", async () => {
    expect(LEAD_STATUSES).toEqual([
      "new",
      "contacted",
      "measurement",
      "estimate",
      "negotiation",
      "contract",
      "production",
      "installation",
      "completed",
      "lost",
      "spam",
    ]);
    expect(LEAD_STATUS_LABELS.completed).toBe("Закрыта");
    expect(LEAD_STATUS_LABELS.lost).toBe("Отказ");
    expect(LEAD_STATUSES).not.toContain("won");
    expect(leadStatusOf("won")).toBe("completed");
    expect(leadStatusOf("toString")).toBe("new");

    let lead: StoredLead;
    for (const status of ["contract", "production", "installation", "completed"] as const) {
      lead = await updateLead(
        "lead-test",
        { status },
        { actorId: "admin", actorRole: "calc-admin" },
      );
      expect(lead.status).toBe(status);
    }
  });
});
