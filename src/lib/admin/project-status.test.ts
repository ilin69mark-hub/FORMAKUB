import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { defaultKitchen } from "@/lib/configurator/defaults";
import type { StoredLead } from "@/lib/configurator/types";
import { leadStatusOf } from "@/lib/configurator/lead-status";
import { applyBootstrap } from "@/lib/admin/bootstrap";
import { seedDisplayMetadata } from "@/lib/admin/display-metadata";
import { updateLead } from "@/lib/admin/leads";
import { createLead } from "@/lib/server/leads";
import { saveProject } from "@/lib/server/projects";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";

import {
  buildProjectLeadStatusMap,
  loadProjectLeadStatusMap,
  projectStatusLabel,
  resolveProjectCustomer,
} from "./project-status";

function lead(overrides: Partial<StoredLead> & { id: string }): StoredLead {
  return {
    customer: {
      name: "Клиент",
      contact: "+79990000000",
      preferredContact: "phone",
      consent: true,
    },
    createdAt: "2026-11-01T00:00:00.000Z",
    status: "new",
    price: null,
    ...overrides,
  };
}

describe("статус проекта = статус связанной заявки", () => {
  it("берёт статус заявки по projectId", () => {
    const map = buildProjectLeadStatusMap([
      lead({ id: "FK-1", projectId: "p0000001", status: "estimate" }),
    ]);

    expect(map.get("p0000001")).toMatchObject({
      leadId: "FK-1",
      status: "estimate",
    });
    expect(projectStatusLabel(map.get("p0000001")?.status)).toBe("Смета");
  });

  it("без заявки проект показывает «Новая»", () => {
    const map = buildProjectLeadStatusMap([]);
    expect(map.get("p0000001")).toBeUndefined();
    expect(projectStatusLabel(undefined)).toBe("Новая");
  });

  it("несколько заявок на проект: остаётся самая свежая (первая в списке)", () => {
    const map = buildProjectLeadStatusMap([
      lead({ id: "FK-new", projectId: "p0000001", status: "completed" }),
      lead({ id: "FK-old", projectId: "p0000001", status: "estimate" }),
    ]);

    expect(map.get("p0000001")).toMatchObject({
      leadId: "FK-new",
      status: "completed",
    });
    expect(projectStatusLabel(map.get("p0000001")?.status)).toBe("Закрыта");
  });

  it("legacy-статус won читается как «Закрыта»", () => {
    expect(leadStatusOf("won")).toBe("completed");
    expect(projectStatusLabel(leadStatusOf("won"))).toBe("Закрыта");
  });

  it("заявки без projectId не попадают в карту", () => {
    const map = buildProjectLeadStatusMap([lead({ id: "FK-1", status: "new" })]);
    expect(map.size).toBe(0);
  });

  it("resolveProjectCustomer: имя и телефон из заявки, если в проекте пусто", () => {
    const info = buildProjectLeadStatusMap([
      lead({
        id: "FK-1",
        projectId: "p0000001",
        customer: {
          name: "Анна",
          contact: "anna_tg",
          phone: "+79990001122",
          preferredContact: "phone",
          consent: true,
        },
      }),
    ]).get("p0000001");

    expect(resolveProjectCustomer({ customer: undefined }, info)).toEqual({
      name: "Анна",
      contact: "+79990001122",
    });
  });

  it("resolveProjectCustomer: снимок проекта имеет приоритет над заявкой", () => {
    const info = buildProjectLeadStatusMap([
      lead({
        id: "FK-1",
        projectId: "p0000001",
        customer: {
          name: "Анна",
          contact: "anna_tg",
          phone: "+79990001122",
          preferredContact: "phone",
          consent: true,
        },
      }),
    ]).get("p0000001");

    expect(
      resolveProjectCustomer(
        { customer: { name: "Снимок", contact: "+70000000000" } },
        info,
      ),
    ).toEqual({ name: "Снимок", contact: "+70000000000" });
  });
});

describe("loadProjectLeadStatusMap на реальном хранилище", () => {
  let dir = "";

  const CUSTOMER = {
    name: "Клиент статуса",
    contact: "+79990002233",
    email: "status@test.local",
    preferredContact: "phone" as const,
    consent: true as const,
  };

  beforeAll(async () => {
    dir = mkdtempSync(path.join(os.tmpdir(), "formakub-project-status-"));
    process.env.FORMAKUB_DATA_DIR = dir;
    process.env.FORMAKUB_STORAGE = "sqlite";
    await applyBootstrap({
      pricingVersionId: "price-project-status.1",
      now: "2026-11-16T00:00:00.000Z",
    });
    await seedDisplayMetadata({ actorId: "test", actorRole: "system" });
    await seedRulesSnapshotFixture();
  });

  afterAll(() => {
    delete process.env.FORMAKUB_DATA_DIR;
    delete process.env.FORMAKUB_STORAGE;
    rmSync(dir, { recursive: true, force: true });
  });

  it("статус проекта следует за статусом связанной заявки", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "project-status-save-1",
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;

    const created = await createLead({
      config: saved.project.config,
      customer: CUSTOMER,
      source: "configurator-kitchen",
      interest: "kitchen",
      projectId: saved.project.id,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    await updateLead(
      created.lead.id,
      { status: "estimate" },
      { actorId: "test", actorRole: "admin" },
    );

    const map = await loadProjectLeadStatusMap();
    expect(map.get(saved.project.id)).toMatchObject({
      leadId: created.lead.id,
      status: "estimate",
      customer: CUSTOMER,
    });
    expect(
      projectStatusLabel(map.get(saved.project.id)?.status),
    ).toBe("Смета");
  });
});
