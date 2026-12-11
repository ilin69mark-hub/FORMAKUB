import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { GET, PATCH } from "@/app/api/projects/[id]/route";
import { POST } from "@/app/api/projects/route";
import { applyBootstrap } from "@/lib/admin/bootstrap";
import { seedDisplayMetadata } from "@/lib/admin/display-metadata";
import { defaultKitchen } from "@/lib/configurator/defaults";
import type {
  FurnitureConfig,
  ProjectPriceHistory,
  StoredProject,
} from "@/lib/configurator/types";
import { seedRulesSnapshotFixture } from "@/lib/server/rules-test-fixture";
import { readCollection, updateCollection } from "@/lib/server/store";
import { SUPPORTED_SCHEMA_VERSION } from "@/lib/configurator/versions";

let dir = "";

let createCounter = 0;
let patchCounter = 0;

/**
 * Каждый запрос — из своего IP: модульный rate-limit (6/10 мин) иначе
 * исчерпывается между независимыми тестами этого файла.
 */
function uniqueIp(prefix: string): string {
  patchCounter += 1;
  return `${prefix}.${Math.floor(patchCounter / 250)}.${patchCounter % 250}`;
}

function createRequest(config: FurnitureConfig = defaultKitchen()): Request {
  createCounter += 1;
  return new Request("http://localhost/api/projects", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": `rev-test-create-${createCounter}`,
      "x-forwarded-for": `10.10.${Math.floor(createCounter / 250)}.${createCounter % 250}`,
    },
    body: JSON.stringify({ config }),
  });
}

function patchRequest(
  id: string,
  body: unknown,
  key = `patch-${Math.random().toString(36).slice(2)}`,
  ip = uniqueIp("172.16"),
): Request {
  return new Request(`http://localhost/api/projects/${id}`, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

async function createProject(config: FurnitureConfig = defaultKitchen()) {
  const response = await POST(createRequest(config));
  const body = (await response.json()) as { ok: boolean; id: string };
  if (response.status !== 201 || !body.ok) {
    throw new Error(`create failed: ${response.status}`);
  }
  return body.id;
}

async function getRevisionId(id: string, ip = "198.51.100.10"): Promise<string> {
  const response = await GET(
    new Request(`http://localhost/api/projects/${id}`, {
      headers: { "x-forwarded-for": ip },
    }),
    params(id),
  );
  const body = (await response.json()) as {
    currentRevision?: { id: string };
  };
  if (!body.currentRevision?.id) throw new Error("no currentRevision");
  return body.currentRevision.id;
}

async function fetchProject(id: string): Promise<{
  project: {
    id: string;
    updatedAt: string;
    config: FurnitureConfig;
    price: { total: number };
  };
  currentRevision: { id: string; revisionNumber: number };
}> {
  const response = await GET(
    new Request(`http://localhost/api/projects/${id}`),
    params(id),
  );
  if (!response.ok) throw new Error(`GET failed: ${response.status}`);
  return (await response.json()) as {
    project: {
      id: string;
      updatedAt: string;
      config: FurnitureConfig;
      price: { total: number };
    };
    currentRevision: { id: string; revisionNumber: number };
  };
}

/** Убирает поля Project Lifecycle из истории — имитация legacy-проекта. */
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

beforeAll(async () => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-revision-route-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  await seedRulesSnapshotFixture();
  process.env.FORMAKUB_STORAGE = "sqlite";
  await applyBootstrap({
    pricingVersionId: "price-rev.1",
    pricingLabel: "revision route bootstrap",
    now: "2026-11-17T00:00:00.000Z",
  });
  await seedDisplayMetadata({ actorId: "test", actorRole: "system" });
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  delete process.env.FORMAKUB_STORAGE;
  rmSync(dir, { recursive: true, force: true });
});

describe("GET /api/projects/[id]: currentRevision (OQ-5)", () => {
  it("возвращает currentRevision без массива revisions[]", async () => {
    const id = await createProject();
    const response = await GET(
      new Request(`http://localhost/api/projects/${id}`),
      params(id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      project: { id: string; config: unknown };
      currentRevision: {
        id: string;
        revisionNumber: number;
        kind: string;
        synthetic: boolean;
        configFingerprint: string;
      };
      revisions?: unknown;
    };
    expect(body.ok).toBe(true);
    expect(body.revisions).toBeUndefined();
    expect(body.currentRevision.revisionNumber).toBe(1);
    expect(body.currentRevision.kind).toBe("config_revision");
    expect(body.currentRevision.synthetic).toBe(false);
    expect(body.currentRevision.configFingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(body.project.id).toBe(id);
  });
});

describe("PATCH /api/projects/[id]: ревизии и optimistic concurrency", () => {
  it("создаёт новую ревизию с монотонным номером (T-01)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);

    const response = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      revisionId: string;
      revisionNumber: number;
      total: number;
      noop?: boolean;
    };
    expect(body.ok).toBe(true);
    expect(body.revisionNumber).toBe(2);
    expect(body.revisionId).not.toBe(revisionId);
    expect(typeof body.total).toBe("number");
    expect(body.noop).toBeUndefined();

    const current = await GET(
      new Request(`http://localhost/api/projects/${id}`),
      params(id),
    );
    const currentBody = (await current.json()) as {
      currentRevision: { id: string; revisionNumber: number };
      project: { config: { promoCode?: string } };
    };
    expect(currentBody.currentRevision.revisionNumber).toBe(2);
    expect(currentBody.currentRevision.id).toBe(body.revisionId);
    expect(currentBody.project.config.promoCode).toBe("DEMO10");
  });

  it("идентичная конфигурация — no-op без новой ревизии (T-02)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);

    const response = await PATCH(
      patchRequest(id, {
        config: defaultKitchen(),
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      noop?: boolean;
      revisionId: string;
      revisionNumber: number;
    };
    expect(body.noop).toBe(true);
    expect(body.revisionId).toBe(revisionId);
    expect(body.revisionNumber).toBe(1);
  });

  it("устаревший expectedRevisionId → 409 с актуальной ревизией (T-04)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);
    const first = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    const firstBody = (await first.json()) as { revisionId: string };
    expect(first.status).toBe(200);

    const stale = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "WARDROBE7" },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(stale.status).toBe(409);
    const staleBody = (await stale.json()) as {
      ok: boolean;
      error: string;
      currentRevisionId: string;
      project?: unknown;
      price?: unknown;
    };
    expect(staleBody.ok).toBe(false);
    expect(staleBody.error).toBe("revision_conflict");
    expect(staleBody.currentRevisionId).toBe(firstBody.revisionId);
    expect(staleBody.project).toBeUndefined();
    expect(staleBody.price).toBeUndefined();
  });

  it("expectedRevisionId = null → 409, обход concurrency невозможен (T-22)", async () => {
    const id = await createProject();
    const response = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: null,
      }),
      params(id),
    );
    expect(response.status).toBe(409);
    const body = (await response.json()) as { error: string };
    expect(body.error).toBe("revision_conflict");
  });

  it("два параллельных PATCH: один успех, один 409 (T-03)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);

    const [a, b] = await Promise.all([
      PATCH(
        patchRequest(id, {
          config: { ...defaultKitchen(), promoCode: "DEMO10" },
          expectedRevisionId: revisionId,
        }),
        params(id),
      ),
      PATCH(
        patchRequest(id, {
          config: { ...defaultKitchen(), promoCode: "WARDROBE7" },
          expectedRevisionId: revisionId,
        }),
        params(id),
      ),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);

    const current = await GET(
      new Request(`http://localhost/api/projects/${id}`),
      params(id),
    );
    const body = (await current.json()) as {
      currentRevision: { revisionNumber: number };
    };
    expect(body.currentRevision.revisionNumber).toBe(2);
  });
});

describe("PATCH: legacy synthetic revision (T-21, T-23, T-30)", () => {
  it("synthetic id создаёт первую физическую ревизию №1", async () => {
    const id = await createProject();
    await makeLegacy(id);

    const legacy = await GET(
      new Request(`http://localhost/api/projects/${id}`),
      params(id),
    );
    const legacyBody = (await legacy.json()) as {
      currentRevision: { id: string; revisionNumber: number; synthetic: boolean };
    };
    expect(legacyBody.currentRevision.synthetic).toBe(true);
    expect(legacyBody.currentRevision.revisionNumber).toBe(0);
    expect(legacyBody.currentRevision.id).toMatch(/^synthetic:/);

    const patched = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: legacyBody.currentRevision.id,
      }),
      params(id),
    );
    expect(patched.status).toBe(200);
    const body = (await patched.json()) as {
      revisionNumber: number;
      revisionId: string;
    };
    expect(body.revisionNumber).toBe(1);
    expect(body.revisionId).not.toMatch(/^synthetic:/);
  });

  it("null на legacy-проекте → 409 (T-21)", async () => {
    const id = await createProject();
    await makeLegacy(id);
    const response = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: null,
      }),
      params(id),
    );
    expect(response.status).toBe(409);
  });

  it("два параллельных PATCH на legacy: ровно одна ревизия №1 (T-23)", async () => {
    const id = await createProject();
    await makeLegacy(id);
    const synthetic = await getRevisionId(id);

    const [a, b] = await Promise.all([
      PATCH(
        patchRequest(id, {
          config: { ...defaultKitchen(), promoCode: "DEMO10" },
          expectedRevisionId: synthetic,
        }),
        params(id),
      ),
      PATCH(
        patchRequest(id, {
          config: { ...defaultKitchen(), promoCode: "WARDROBE7" },
          expectedRevisionId: synthetic,
        }),
        params(id),
      ),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);

    const current = await GET(
      new Request(`http://localhost/api/projects/${id}`),
      params(id),
    );
    const body = (await current.json()) as {
      currentRevision: { revisionNumber: number };
    };
    expect(body.currentRevision.revisionNumber).toBe(1);
  });

  it("устаревший synthetic id при изменённой конфигурации → 409 (T-30)", async () => {
    const id = await createProject();
    await makeLegacy(id);
    const staleSynthetic = await getRevisionId(id);

    // Конфигурация проекта изменена в обход PATCH (другая вкладка/админ).
    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((project) =>
        project.id === id
          ? {
              ...project,
              config: {
                ...defaultKitchen(),
                promoCode: "DEMO10",
              },
              updatedAt: "2026-11-17T12:00:00.000Z",
            }
          : project,
      ),
      result: undefined,
    }));

    const fresh = await getRevisionId(id);
    expect(fresh).not.toBe(staleSynthetic);

    const response = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: staleSynthetic,
      }),
      params(id),
    );
    expect(response.status).toBe(409);
    const body = (await response.json()) as { currentRevisionId: string };
    expect(body.currentRevisionId).toBe(fresh);
  });
});

describe("PATCH: безопасные ошибки и защита", () => {
  it("неизвестный проект → 404 без данных проекта (T-27)", async () => {
    const response = await PATCH(
      patchRequest("zzzzzzzz", {
        config: defaultKitchen(),
        expectedRevisionId: "synthetic:zzzzzzzz@deadbeef",
      }),
      params("zzzzzzzz"),
    );
    expect(response.status).toBe(404);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.ok).toBe(false);
    expect(body.error).toBe("Проект не найден или недоступен.");
    expect(body.project).toBeUndefined();
    expect(body.config).toBeUndefined();
    expect(body.price).toBeUndefined();
  });

  it("невалидная конфигурация → 422 без данных проекта", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);
    const response = await PATCH(
      patchRequest(id, {
        config: { kind: "kitchen" },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(response.status).toBe(422);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.ok).toBe(false);
    expect(body.project).toBeUndefined();
    expect(body.price).toBeUndefined();
  });

  it("без Idempotency-Key → 400", async () => {
    const id = await createProject();
    const response = await PATCH(
      new Request(`http://localhost/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          config: defaultKitchen(),
          expectedRevisionId: "synthetic:x@y",
        }),
      }),
      params(id),
    );
    expect(response.status).toBe(400);
  });

  it("rate-limit 6 запросов / 10 минут (T-20)", async () => {
    const id = await createProject();
    const ip = "203.0.113.201";
    for (let index = 0; index < 6; index += 1) {
      const response = await PATCH(
        patchRequest(
          id,
          {
            config: { ...defaultKitchen(), promoCode: "DEMO10" },
            expectedRevisionId: `stale-${index}`,
          },
          `patch-limit-${index}`,
          ip,
        ),
        params(id),
      );
      expect(response.status).toBe(409);
    }
    const blocked = await PATCH(
      patchRequest(
        id,
        {
          config: { ...defaultKitchen(), promoCode: "DEMO10" },
          expectedRevisionId: "stale-final",
        },
        "patch-limit-final",
        ip,
      ),
      params(id),
    );
    expect(blocked.status).toBe(429);
    expect(blocked.headers.get("Retry-After")).toBeTruthy();
  });
});

describe("Post-audit remediation: F-02, F-04, F-07, F-12…F-15", () => {
  async function readStored(id: string): Promise<StoredProject> {
    const items = await readCollection<StoredProject>("projects.json");
    const project = items.find((item) => item.id === id);
    if (!project) throw new Error("project not found");
    return project;
  }

  it("недопустимая толщина фасада отклоняется до нормализации (F-02)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);
    const before = await readStored(id);

    const invalid = await PATCH(
      patchRequest(id, {
        config: {
          ...defaultKitchen(),
          facadeMaterial: "mdf",
          facadeThickness: 18,
          promoCode: "DEMO10",
        },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(invalid.status).toBe(422);
    /* Проект не изменён: ни config, ни история. */
    expect(JSON.stringify(await readStored(id))).toBe(JSON.stringify(before));

    /* Допустимое значение проходит и сохраняется без подмены. */
    const valid = await PATCH(
      patchRequest(id, {
        config: {
          ...defaultKitchen(),
          facadeMaterial: "mdf",
          facadeThickness: 19,
          promoCode: "DEMO10",
        },
        expectedRevisionId: revisionId,
      }),
      params(id),
    );
    expect(valid.status).toBe(200);
    const current = await fetchProject(id);
    expect(current.project.config.facadeThickness).toBe(19);
    expect(current.currentRevision.revisionNumber).toBe(2);
  });

  it("логический no-op не меняет updatedAt и историю (F-07)", async () => {
    const id = await createProject();
    const before = await fetchProject(id);
    const beforeStored = await readStored(id);

    const response = await PATCH(
      patchRequest(id, {
        config: defaultKitchen(),
        expectedRevisionId: before.currentRevision.id,
      }),
      params(id),
    );
    expect(response.status).toBe(200);
    expect(((await response.json()) as { noop?: boolean }).noop).toBe(true);

    const after = await fetchProject(id);
    const afterStored = await readStored(id);
    expect(after.project.updatedAt).toBe(before.project.updatedAt);
    expect(after.currentRevision.id).toBe(before.currentRevision.id);
    expect(afterStored.priceHistory).toHaveLength(1);
    expect(JSON.stringify(afterStored)).toBe(JSON.stringify(beforeStored));
  });

  it("rate-limit срабатывает до парсинга тела (F-12)", async () => {
    const id = await createProject();
    const ip = "203.0.113.240";
    for (let index = 0; index < 6; index += 1) {
      const malformed = await PATCH(
        new Request(`http://localhost/api/projects/${id}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": `malformed-${index}`,
            "x-forwarded-for": ip,
          },
          body: "{ not json",
        }),
        params(id),
      );
      expect(malformed.status).toBe(400);
    }
    const blocked = await PATCH(
      new Request(`http://localhost/api/projects/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "malformed-final",
          "x-forwarded-for": ip,
        },
        body: "{ not json",
      }),
      params(id),
    );
    expect(blocked.status).toBe(429);
  });

  it("недоступный проект не раскрывает состояние версии (F-13)", async () => {
    const id = await createProject();
    await updateCollection<StoredProject, void>("projects.json", (items) => ({
      items: items.map((project) =>
        project.id === id
          ? { ...project, schemaVersion: SUPPORTED_SCHEMA_VERSION + 1 }
          : project,
      ),
      result: undefined,
    }));

    const response = await PATCH(
      patchRequest(id, {
        config: defaultKitchen(),
        expectedRevisionId: "synthetic:unknown@deadbeef",
      }),
      params(id),
    );
    expect(response.status).toBe(404);
    const body = (await response.json()) as Record<string, unknown>;
    expect(body.error).toBe("Проект не найден или недоступен.");
    expect(body.issues).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain("новее");
  });

  it("operationId в теле не принимается (F-14)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);
    const response = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO10" },
        expectedRevisionId: revisionId,
        operationId: "body-operation-id",
      }),
      params(id),
    );
    expect(response.status).toBe(422);
    const current = await fetchProject(id);
    expect(current.currentRevision.revisionNumber).toBe(1);
  });

  it("replay по operationId не создаёт ревизию, иной fingerprint — 409 (F-04/F-15)", async () => {
    const id = await createProject();
    const revisionId = await getRevisionId(id);
    const key = "lifecycle-replay-key";
    const body = {
      config: { ...defaultKitchen(), promoCode: "DEMO10" },
      expectedRevisionId: revisionId,
    };

    const first = await PATCH(patchRequest(id, body, key), params(id));
    expect(first.status).toBe(200);
    const firstBody = (await first.json()) as {
      revisionId: string;
      revisionNumber: number;
    };
    expect(firstBody.revisionNumber).toBe(2);

    const replay = await PATCH(patchRequest(id, body, key), params(id));
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as {
      replay: boolean;
      revisionId: string;
      revisionNumber: number;
    };
    expect(replayBody.replay).toBe(true);
    expect(replayBody.revisionId).toBe(firstBody.revisionId);
    expect(replayBody.revisionNumber).toBe(2);

    const conflict = await PATCH(
      patchRequest(
        id,
        {
          config: { ...defaultKitchen(), promoCode: "WARDROBE7" },
          expectedRevisionId: firstBody.revisionId,
        },
        key,
      ),
      params(id),
    );
    expect(conflict.status).toBe(409);
    expect(((await conflict.json()) as { error: string }).error).toBe(
      "idempotency_conflict",
    );

    /* Ещё одна ревизия, затем replay старого ключа: ответ — текущее состояние. */
    const next = await PATCH(
      patchRequest(id, {
        config: { ...defaultKitchen(), promoCode: "DEMO5000" },
        expectedRevisionId: firstBody.revisionId,
      }),
      params(id),
    );
    expect(next.status).toBe(200);
    const nextBody = (await next.json()) as { total: number };
    const current = await fetchProject(id);
    expect(current.project.price.total).toBe(nextBody.total);

    const oldReplay = await PATCH(patchRequest(id, body, key), params(id));
    expect(oldReplay.status).toBe(200);
    const oldReplayBody = (await oldReplay.json()) as {
      replay: boolean;
      revisionId: string;
      total: number;
    };
    expect(oldReplayBody.replay).toBe(true);
    expect(oldReplayBody.revisionId).toBe(firstBody.revisionId);
    /* F-15: возвращается текущий price, а не снимок старого события. */
    expect(oldReplayBody.total).toBe(current.project.price.total);

    const stored = await readStored(id);
    expect(stored.priceHistory).toHaveLength(3);
  });
});
