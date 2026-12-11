import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { seedDisplayMetadata } from "@/lib/admin/display-metadata";
import { defaultKitchen } from "@/lib/configurator/defaults";
import type { ProjectPriceHistory, StoredProject } from "@/lib/configurator/types";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { getProject, saveProject, saveProjectRevision } from "@/lib/server/projects";
import { createLead, listLeads } from "@/lib/server/leads";
import { updateCollection } from "@/lib/server/store";

let dir = "";

const CUSTOMER = {
  name: "Интеграция Клиент",
  contact: "+79990001122",
  email: "client@test.local",
  preferredContact: "phone" as const,
  consent: true as const,
};

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-lead-project-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-lead.1",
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

describe("CA-GL-25 end-to-end (server path)", () => {
  it("проект сохраняется, заявка создаётся и читается с корректным projectId", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lead-project-save-1",
    });
    expect(saved.ok).toBe(true);
    if (!saved.ok) return;
    const projectId = saved.project.id;
    expect(projectId).toMatch(/^[a-z0-9]{8}$/);

    const read = await getProject(projectId);
    expect(read.status).toBe("ok");

    const created = await createLead({
      config: saved.project.config,
      customer: CUSTOMER,
      source: "configurator-kitchen",
      interest: "kitchen",
      projectId,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    expect(created.lead.projectId).toBe(projectId);
    expect(created.lead.customer).toEqual(CUSTOMER);
    expect(created.lead.price?.total).toBe(saved.project.price.total);
    expect(created.lead.config?.kind).toBe("kitchen");

    const leads = await listLeads();
    expect(leads).toHaveLength(1);
    expect(leads[0]?.id).toBe(created.lead.id);
    expect(leads[0]?.projectId).toBe(projectId);
    expect(leads[0]?.createdAt).toBe(created.lead.createdAt);

    /* Связанный проект по-прежнему открывается. */
    const reopened = await getProject(leads[0]!.projectId!);
    expect(reopened.status).toBe("ok");
    if (reopened.status === "ok") {
      expect(reopened.project.price.total).toBe(saved.project.price.total);
    }
  });

  it("несуществующий и некорректный projectId отклоняются", async () => {
    const missing = await createLead({
      customer: CUSTOMER,
      projectId: "zzzzzzzz",
    });
    expect(missing.ok).toBe(false);

    const malformed = await createLead({
      customer: CUSTOMER,
      projectId: "BAD",
    });
    expect(malformed.ok).toBe(false);
  });

  it("legacy-заявка без projectId по-прежнему создаётся", async () => {
    const before = (await listLeads()).length;
    const legacy = await createLead({ customer: CUSTOMER });
    expect(legacy.ok).toBe(true);
    if (!legacy.ok) return;
    expect(legacy.lead.projectId).toBeUndefined();
    expect((await listLeads()).length).toBe(before + 1);
  });
});

describe("Project Lifecycle: привязка заявки к ревизии (T-10…T-13)", () => {
  async function saveKitchen(operationId: string) {
    const saved = await saveProject({ config: defaultKitchen(), operationId });
    expect(saved.ok).toBe(true);
    if (!saved.ok) throw new Error("save failed");
    return saved.project;
  }

  function physicalRevisionId(project: { priceHistory?: ProjectPriceHistory[] }): string {
    const revision = (project.priceHistory ?? []).find(
      (event) => event.kind === "config_revision" && event.revisionNumber === 1,
    );
    if (!revision) throw new Error("revision 1 not found");
    return revision.id;
  }

  it("заявка хранит переданный revisionId (T-10)", async () => {
    const project = await saveKitchen("lead-rev-save-1");
    const revisionId = physicalRevisionId(project);

    const created = await createLead({
      config: project.config,
      customer: CUSTOMER,
      projectId: project.id,
      revisionId,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.lead.revisionId).toBe(revisionId);

    const leads = await listLeads();
    const stored = leads.find((lead) => lead.id === created.lead.id);
    expect(stored?.revisionId).toBe(revisionId);
  });

  it("без revisionId — fallback на текущую физическую ревизию (T-11)", async () => {
    const project = await saveKitchen("lead-rev-save-2");
    const revisionId = physicalRevisionId(project);

    const created = await createLead({
      customer: CUSTOMER,
      projectId: project.id,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.lead.revisionId).toBe(revisionId);
  });

  it("legacy-проект без ревизий → revisionId = null (T-12)", async () => {
    const project = await saveKitchen("lead-rev-save-3");
    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((item) => {
        if (item.id !== project.id) return item;
        const history = (item.priceHistory ?? []).map((event) => {
          const copy = { ...event } as Record<string, unknown>;
          delete copy.kind;
          delete copy.revisionNumber;
          delete copy.config;
          delete copy.configFingerprint;
          return copy as unknown as ProjectPriceHistory;
        });
        return { ...item, priceHistory: history };
      }),
      result: undefined,
    }));

    const created = await createLead({
      customer: CUSTOMER,
      projectId: project.id,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.lead.revisionId).toBeNull();
  });

  it("чужая и несуществующая ревизия → отказ (T-13)", async () => {
    const a = await saveKitchen("lead-rev-save-4a");
    const b = await saveKitchen("lead-rev-save-4b");
    const foreign = physicalRevisionId(b);

    const foreignResult = await createLead({
      customer: CUSTOMER,
      projectId: a.id,
      revisionId: foreign,
    });
    expect(foreignResult.ok).toBe(false);
    if (foreignResult.ok) return;
    expect(foreignResult.issues[0]?.path).toBe("revisionId");

    const missing = await createLead({
      customer: CUSTOMER,
      projectId: a.id,
      revisionId: "00000000-0000-4000-8000-000000000000",
    });
    expect(missing.ok).toBe(false);

    /* price_event не является ревизией конфигурации. */
    const priceEventId = "price-event-not-a-revision";
    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((item) =>
        item.id === a.id
          ? {
              ...item,
              priceHistory: [
                ...(item.priceHistory ?? []),
                {
                  id: priceEventId,
                  projectId: item.id,
                  operationId: "lead-rev-price-event",
                  reason: "manual_recalc" as const,
                  kind: "price_event" as const,
                  fromPriceVersionId: item.priceVersion ?? null,
                  toPriceVersionId: item.priceVersion ?? "price",
                  schemaVersion: 1,
                  calcVersion: "calc-2026.1.0",
                  oldPrice: item.price.total,
                  newPrice: item.price.total,
                  delta: 0,
                  breakdown: item.price,
                  breakdownVersion: 1,
                  requestFingerprint: "b".repeat(64),
                  requestFingerprintVersion: "sha256-canonical-json-v1",
                  computedAt: new Date().toISOString(),
                },
              ],
            }
          : item,
      ),
      result: undefined,
    }));

    const priceEventResult = await createLead({
      customer: CUSTOMER,
      projectId: a.id,
      revisionId: priceEventId,
    });
    expect(priceEventResult.ok).toBe(false);
  });

  it("изменение проекта позже не меняет revisionId заявки (T-10)", async () => {
    const project = await saveKitchen("lead-rev-save-5");
    const revisionId = physicalRevisionId(project);

    const created = await createLead({
      customer: CUSTOMER,
      projectId: project.id,
      revisionId,
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const next = await saveProjectRevision({
      projectId: project.id,
      config: { ...project.config, promoCode: "DEMO10" },
      expectedRevisionId: revisionId,
      operationId: "lead-rev-save-5-update",
    });
    expect(next.ok).toBe(true);

    const leads = await listLeads();
    const stored = leads.find((lead) => lead.id === created.lead.id);
    expect(stored?.revisionId).toBe(revisionId);
  });
});
