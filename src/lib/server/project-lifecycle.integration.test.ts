import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { applyBootstrap } from "@/lib/admin/bootstrap";
import { seedDisplayMetadata } from "@/lib/admin/display-metadata";
import { defaultKitchen } from "@/lib/configurator/defaults";
import type { PricingVersion } from "@/lib/admin/schema";
import type { ProjectPriceHistory, StoredProject } from "@/lib/configurator/types";
import { BUILD_CALC_VERSION } from "@/lib/configurator/versions";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { currentRevision, syntheticRevision } from "@/lib/server/project-revisions";
import {
  getProject,
  recalculateProject,
  saveProject,
  saveProjectRevision,
} from "@/lib/server/projects";
import { readCollection, updateCollection } from "@/lib/server/store";

let dir = "";

async function addPublishedVersion(id: string, seq: number): Promise<void> {
  const versions = await readCollection<PricingVersion>("pricing-versions.json");
  const base = versions.find((version) => version.status === "published") ?? versions[0];
  if (!base) throw new Error("нет базовой версии прайса");
  const snapshot = base.snapshot.map((item) => ({
    ...item,
    amount: item.amount + 1000,
  }));
  await updateCollection<PricingVersion, void>("pricing-versions.json", (items) => ({
    items: [
      ...items.map((version) =>
        version.status === "published"
          ? { ...version, status: "superseded" as const }
          : version,
      ),
      {
        ...base,
        id,
        label: id,
        status: "published" as const,
        snapshot,
        publishedSeq: seq,
        publishedAt: "2026-11-17T00:00:00.000Z",
        publishedBy: "test",
      },
    ],
    result: undefined,
  }));
}

async function makeLegacy(id: string): Promise<void> {
  await updateCollection<StoredProject, void>("projects.json", (items) => ({
    items: items.map((project) => {
      if (project.id !== id) return project;
      const history = (project.priceHistory ?? []).map((event) => {
        const copy = { ...event } as Record<string, unknown>;
        delete copy.kind;
        delete copy.revisionNumber;
        delete copy.config;
        delete copy.configFingerprint;
        return copy as unknown as ProjectPriceHistory;
      });
      return { ...project, priceHistory: history };
    }),
    result: undefined,
  }));
}

async function readProject(id: string): Promise<StoredProject> {
  const items = await readCollection<StoredProject>("projects.json");
  const project = items.find((item) => item.id === id);
  if (!project) throw new Error("проект не найден");
  return project;
}

function historyOf(project: StoredProject): ProjectPriceHistory[] {
  return project.priceHistory ?? [];
}

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-lifecycle-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-lifecycle.1",
    pricingLabel: "lifecycle bootstrap",
    now: "2026-11-17T00:00:00.000Z",
  });
  await seedDisplayMetadata({ actorId: "test", actorRole: "system" });
  await seedRulesSnapshotFixture();
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

describe("Project Lifecycle: price_event и неизменяемость (T-05, T-07)", () => {
  it("пересчёт создаёт price_event, а не config_revision", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lifecycle-recalc-save",
    });
    if (!saved.ok) throw new Error("save failed");
    const before = await readProject(saved.project.id);
    const revisionBefore = historyOf(before).length;

    await addPublishedVersion("price-lifecycle.2", 2);

    const recalculated = await recalculateProject({
      projectId: saved.project.id,
      operationId: "lifecycle-recalc-1",
      targetPriceVersionId: "price-lifecycle.2",
      expectedProjectCalcVersion: BUILD_CALC_VERSION,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: before.priceVersion ?? null,
    });
    expect(recalculated.ok).toBe(true);
    if (!recalculated.ok) return;

    const after = await readProject(saved.project.id);
    expect(historyOf(after)).toHaveLength(revisionBefore + 1);
    const event = historyOf(after)[historyOf(after).length - 1]!;
    expect(event.kind).toBe("price_event");
    expect(event.revisionNumber).toBeUndefined();
    expect(event.config).toBeUndefined();
    expect(after.config).toEqual(before.config);
    expect(currentRevision(after).revisionNumber).toBe(1);
  });

  it("прежний breakdown ревизии не перезаписывается (T-07)", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lifecycle-immutable-save",
    });
    if (!saved.ok) throw new Error("save failed");

    const before = await readProject(saved.project.id);
    const snapshot = JSON.stringify(historyOf(before)[0]!.breakdown);

    await addPublishedVersion("price-lifecycle.3", 3);

    const recalculated = await recalculateProject({
      projectId: saved.project.id,
      operationId: "lifecycle-immutable-1",
      targetPriceVersionId: "price-lifecycle.3",
      expectedProjectCalcVersion: BUILD_CALC_VERSION,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: before.priceVersion ?? null,
    });
    expect(recalculated.ok).toBe(true);

    const after = await readProject(saved.project.id);
    expect(JSON.stringify(historyOf(after)[0]!.breakdown)).toBe(snapshot);
  });
});

describe("Project Lifecycle: synthetic id устойчив (T-25, T-28)", () => {
  it("price_event и replay не меняют synthetic id legacy-проекта", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lifecycle-synthetic-save",
    });
    if (!saved.ok) throw new Error("save failed");
    await makeLegacy(saved.project.id);

    const legacy = await getProject(saved.project.id);
    expect(legacy.status).toBe("ok");
    if (legacy.status !== "ok") return;
    const syntheticBefore = syntheticRevision(legacy.project).id;
    expect(currentRevision(legacy.project).id).toBe(syntheticBefore);

    await addPublishedVersion("price-lifecycle.4", 4);

    const recalculated = await recalculateProject({
      projectId: saved.project.id,
      operationId: "lifecycle-synthetic-recalc",
      targetPriceVersionId: "price-lifecycle.4",
      expectedProjectCalcVersion: BUILD_CALC_VERSION,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: legacy.project.priceVersion ?? null,
    });
    expect(recalculated.ok).toBe(true);
    if (!recalculated.ok) return;

    const afterEvent = await readProject(saved.project.id);
    expect(syntheticRevision(afterEvent).id).toBe(syntheticBefore);
    expect(currentRevision(afterEvent).id).toBe(syntheticBefore);
    expect(afterEvent.updatedAt).not.toBe(legacy.project.updatedAt);

    /* Replay того же события: updatedAt берётся из события, id — стабилен. */
    const replay = await recalculateProject({
      projectId: saved.project.id,
      operationId: "lifecycle-synthetic-recalc",
      targetPriceVersionId: "price-lifecycle.4",
      expectedProjectCalcVersion: BUILD_CALC_VERSION,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: legacy.project.priceVersion ?? null,
    });
    expect(replay.ok).toBe(true);
    if (!replay.ok) return;
    expect(replay.replay).toBe(true);
    expect(syntheticRevision(replay.project).id).toBe(syntheticBefore);
  });
});

describe("Project Lifecycle: отказ PATCH не оставляет частичных изменений (T-19)", () => {
  it("409 по устаревшей ревизии не меняет проект и историю", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lifecycle-atomic-save",
    });
    if (!saved.ok) throw new Error("save failed");

    const before = JSON.stringify(await readProject(saved.project.id));
    const stale = await saveProjectRevision({
      projectId: saved.project.id,
      config: { ...defaultKitchen(), promoCode: "DEMO10" },
      expectedRevisionId: "synthetic:stale@deadbeef",
      operationId: "lifecycle-atomic-stale",
    });
    expect(stale.ok).toBe(false);
    if (stale.ok) return;
    expect(stale.status).toBe(409);

    expect(JSON.stringify(await readProject(saved.project.id))).toBe(before);
  });
});

describe("Project Lifecycle: сбой updater не оставляет частичных изменений (F-05)", () => {
  it("исключение внутри updateCollection не пишет проект", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "lifecycle-fault-save",
    });
    if (!saved.ok) throw new Error("save failed");
    const before = JSON.stringify(await readProject(saved.project.id));

    await expect(
      updateCollection<StoredProject, void>("projects.json", () => {
        throw new Error("simulated storage failure");
      }),
    ).rejects.toThrow("simulated storage failure");

    expect(JSON.stringify(await readProject(saved.project.id))).toBe(before);
  });
});

describe("Project Lifecycle: lineIds в истории (OQ-12)", () => {

  it("событие хранит стабильные id строк, выровненные с breakdown", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "oq12-save",
    });
    if (!saved.ok) throw new Error("save failed");
    const project = await readProject(saved.project.id);
    const event = project.priceHistory![0]!;
    expect(event.lineIds).toBeDefined();
    expect(event.lineIds).toHaveLength(event.breakdown.lines.length);
    expect(event.lineIds!.every((id) => id.length > 0)).toBe(true);
  });

  it("разные id строк при одинаковых суммах создают price_event", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "oq12-tamper-save",
    });
    if (!saved.ok) throw new Error("save failed");
    const before = await readProject(saved.project.id);

    /* Имитация иного набора строк с теми же суммами (id различаются). */
    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((project) => {
        if (project.id !== saved.project.id) return project;
        const history = (project.priceHistory ?? []).map((event, index) =>
          index === 0
            ? { ...event, lineIds: event.lineIds!.map((id) => `other:${id}`) }
            : event,
        );
        return { ...project, priceHistory: history };
      }),
      result: undefined,
    }));

    const recalculated = await recalculateProject({
      projectId: saved.project.id,
      operationId: "oq12-tamper-recalc",
      targetPriceVersionId: before.priceVersion!,
      expectedProjectCalcVersion: before.calcVersion!,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: before.priceVersion!,
    });
    expect(recalculated.ok).toBe(true);
    if (!recalculated.ok) return;
    expect(recalculated.noop).toBeUndefined();
    const after = await readProject(saved.project.id);
    expect(after.priceHistory).toHaveLength(2);
    expect(after.priceHistory![1]!.kind).toBe("price_event");
  });

  it("legacy-событие без lineIds сравнивается по суммам (no-op)", async () => {
    const saved = await saveProject({
      config: defaultKitchen(),
      operationId: "oq12-legacy-save",
    });
    if (!saved.ok) throw new Error("save failed");
    const before = await readProject(saved.project.id);

    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((project) => {
        if (project.id !== saved.project.id) return project;
        const history = (project.priceHistory ?? []).map((event) => {
          const copy = { ...event } as Record<string, unknown>;
          delete copy.lineIds;
          return copy as unknown as ProjectPriceHistory;
        });
        return { ...project, priceHistory: history };
      }),
      result: undefined,
    }));

    const recalculated = await recalculateProject({
      projectId: saved.project.id,
      operationId: "oq12-legacy-recalc",
      targetPriceVersionId: before.priceVersion!,
      expectedProjectCalcVersion: before.calcVersion!,
      requiredExecutedCalcVersion: BUILD_CALC_VERSION,
      expectedSourcePriceVersion: before.priceVersion!,
    });
    expect(recalculated.ok).toBe(true);
    if (!recalculated.ok) return;
    expect(recalculated.noop).toBe(true);
    expect((await readProject(saved.project.id)).priceHistory).toHaveLength(1);
  });
});
