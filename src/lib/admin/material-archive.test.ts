import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  MATERIAL_PRICE_VARIANTS,
} from "./material-pricing";
import {
  archiveMaterialVariant,
  listArchivedMaterialKeys,
  restoreMaterialVariant,
} from "./material-archive";
import type { ActorContext } from "./parameters";

const ACTOR: ActorContext = { actorId: "admin-1", actorRole: "calc-admin" };

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-material-archive-"));
  process.env.FORMAKUB_DATA_DIR = dir;
});

afterEach(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

const visible = MATERIAL_PRICE_VARIANTS.find((variant) => !variant.hidden)!;
const hidden = MATERIAL_PRICE_VARIANTS.find((variant) => variant.hidden);

describe("архив вариантов материалов", () => {
  it("архивирует выбранный декор и возвращает его", async () => {
    const record = await archiveMaterialVariant(visible.key, ACTOR);
    expect(record.key).toBe(visible.key);
    expect(record.archivedBy).toBe(ACTOR.actorId);
    expect([...(await listArchivedMaterialKeys())]).toEqual([visible.key]);

    await restoreMaterialVariant(visible.key, ACTOR);
    expect((await listArchivedMaterialKeys()).size).toBe(0);
  });

  it("повторное архивирование идемпотентно", async () => {
    const first = await archiveMaterialVariant(visible.key, ACTOR);
    const second = await archiveMaterialVariant(visible.key, ACTOR);
    expect(second).toEqual(first);
    expect((await listArchivedMaterialKeys()).size).toBe(1);
  });

  it("неизвестный ключ отклоняется", async () => {
    await expect(
      archiveMaterialVariant("v2.unknown.variant", ACTOR),
    ).rejects.toThrow(/не найден/);
  });

  it("вариант, скрытый контентом, не архивируется", async () => {
    if (!hidden) return;
    await expect(archiveMaterialVariant(hidden.key, ACTOR)).rejects.toThrow(
      /скрыт/,
    );
  });

  it("возврат неархивного варианта отклоняется", async () => {
    await expect(restoreMaterialVariant(visible.key, ACTOR)).rejects.toThrow(
      /не находится в архиве/,
    );
  });
});
