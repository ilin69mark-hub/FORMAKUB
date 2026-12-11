import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  deleteProjectFile,
  listProjectFiles,
  readProjectFileContent,
  saveProjectFile,
} from "./project-files";

let dir = "";

beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-files-"));
  process.env.FORMAKUB_DATA_DIR = dir;
  delete process.env.FORMAKUB_STORAGE;
});

afterAll(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

describe("project files", () => {
  it("сохраняет файл, читает содержимое и мягко удаляет", async () => {
    const actor = { actorId: "admin", actorRole: "calc-admin" };
    const saved = await saveProjectFile({
      projectId: "proj0001",
      kind: "contract",
      name: "Договор №1.pdf",
      mime: "application/pdf",
      buffer: Buffer.from("contract"),
      actor,
    });
    const files = await listProjectFiles("proj0001");
    expect(files).toHaveLength(1);
    expect(files[0]?.name).toContain("Договор");
    const content = await readProjectFileContent(saved);
    expect(content.toString()).toBe("contract");

    await deleteProjectFile("proj0001", saved.id, actor);
    expect(await listProjectFiles("proj0001")).toHaveLength(0);
  });

  it("отклоняет пустой файл и недопустимый тип", async () => {
    const actor = { actorId: "admin", actorRole: "calc-admin" };
    await expect(
      saveProjectFile({
        projectId: "proj0001",
        kind: "contract",
        name: "empty.pdf",
        mime: "application/pdf",
        buffer: Buffer.alloc(0),
        actor,
      }),
    ).rejects.toThrow(/пустой/i);

    await expect(
      saveProjectFile({
        projectId: "proj0001",
        kind: "contract",
        name: "virus.exe",
        mime: "application/x-msdownload",
        buffer: Buffer.from("x"),
        actor,
      }),
    ).rejects.toThrow(/Недопустимый тип/i);
  });
});
