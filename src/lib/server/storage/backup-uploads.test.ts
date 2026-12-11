import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { backupUploads } from "./backup";

let dir = "";

beforeEach(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), "formakub-uploads-backup-"));
  process.env.FORMAKUB_DATA_DIR = dir;
});

afterEach(() => {
  delete process.env.FORMAKUB_DATA_DIR;
  rmSync(dir, { recursive: true, force: true });
});

describe("backupUploads", () => {
  it("копирует документы в отдельный снимок", () => {
    const uploads = path.join(dir, "uploads", "proj0001");
    mkdirSync(uploads, { recursive: true });
    writeFileSync(path.join(uploads, "contract.pdf"), "data");

    const target = backupUploads(path.join(dir, "backups"));
    expect(target).not.toBeNull();
    expect(existsSync(path.join(target!, "proj0001", "contract.pdf"))).toBe(true);
  });

  it("без папки uploads возвращает null", () => {
    expect(backupUploads(path.join(dir, "backups"))).toBeNull();
  });
});
