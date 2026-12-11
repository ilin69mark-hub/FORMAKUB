import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

import { appendAuditEvent } from "@/lib/server/audit";
import { readCollection, updateCollection } from "@/lib/server/store";
import { dataDir } from "@/lib/server/storage/paths";

import type { ActorContext } from "./parameters";
import {
  PROJECT_FILE_KINDS,
  type ProjectFileKind,
} from "@/lib/configurator/project-files-meta";

export const PROJECT_FILE_MAX_BYTES = 50 * 1024 * 1024;

export const PROJECT_FILE_MIME = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/zip",
  "application/x-zip-compressed",
  "application/acad",
  "application/x-acad",
  "application/dwg",
  "image/vnd.dwg",
  "application/dxf",
  "image/vnd.dxf",
  "application/octet-stream",
]);

export interface ProjectFile {
  id: string;
  projectId: string;
  kind: ProjectFileKind;
  name: string;
  mime: string;
  size: number;
  storedName: string;
  version: number;
  uploadedAt: string;
  uploadedBy: string;
  deletedAt?: string;
}

const COLLECTION = "project-files.json";

function safeFileName(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}._\-() ]+/gu, "_")
    .replace(/\s+/g, " ")
    .slice(0, 160);
}

function uploadsDir(projectId: string): string {
  return path.join(dataDir(), "uploads", projectId);
}

export async function listProjectFiles(projectId: string): Promise<ProjectFile[]> {
  const items = await readCollection<ProjectFile>(COLLECTION);
  return items
    .filter((item) => item.projectId === projectId && !item.deletedAt)
    .sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
}

export async function getProjectFile(
  projectId: string,
  fileId: string,
): Promise<ProjectFile | undefined> {
  const items = await readCollection<ProjectFile>(COLLECTION);
  return items.find(
    (item) => item.projectId === projectId && item.id === fileId && !item.deletedAt,
  );
}

export async function readProjectFileContent(file: ProjectFile): Promise<Buffer> {
  return readFile(path.join(uploadsDir(file.projectId), file.storedName));
}

export async function saveProjectFile(input: {
  projectId: string;
  kind: ProjectFileKind;
  name: string;
  mime: string;
  buffer: Buffer;
  actor: ActorContext;
}): Promise<ProjectFile> {
  if (!PROJECT_FILE_KINDS.includes(input.kind)) {
    throw new Error("Неизвестный тип документа.");
  }
  if (input.buffer.byteLength === 0) throw new Error("Файл пустой.");
  if (input.buffer.byteLength > PROJECT_FILE_MAX_BYTES) {
    throw new Error("Файл больше 50 МБ.");
  }
  const mime = input.mime || "application/octet-stream";
  if (!PROJECT_FILE_MIME.has(mime)) {
    throw new Error("Недопустимый тип файла. Разрешены PDF, JPG, PNG, WEBP, DWG, DXF, ZIP.");
  }

  const id = randomUUID();
  const cleanName = safeFileName(input.name || "document");
  const storedName = `${id}-${cleanName}`;
  await mkdir(uploadsDir(input.projectId), { recursive: true });
  await writeFile(path.join(uploadsDir(input.projectId), storedName), input.buffer);

  const now = new Date().toISOString();
  const file: ProjectFile = {
    id,
    projectId: input.projectId,
    kind: input.kind,
    name: cleanName,
    mime,
    size: input.buffer.byteLength,
    storedName,
    version: 1,
    uploadedAt: now,
    uploadedBy: input.actor.actorId,
  };

  await updateCollection<ProjectFile, void>(COLLECTION, (items) => {
    const sameKind = items.filter(
      (item) => item.projectId === input.projectId && item.kind === input.kind && !item.deletedAt,
    );
    const version = sameKind.reduce((max, item) => Math.max(max, item.version), 0) + 1;
    return { items: [...items, { ...file, version }], result: undefined };
  });

  await appendAuditEvent({
    action: "project.file_upload",
    entityType: "project",
    entityId: input.projectId,
    actorId: input.actor.actorId,
    actorRole: input.actor.actorRole,
    result: "ok",
    newValue: { fileId: id, kind: input.kind, name: cleanName, size: file.size },
  });

  return file;
}

export async function deleteProjectFile(
  projectId: string,
  fileId: string,
  actor: ActorContext,
): Promise<void> {
  const now = new Date().toISOString();
  let found = false;
  await updateCollection<ProjectFile, void>(COLLECTION, (items) => ({
    items: items.map((item) => {
      if (item.projectId !== projectId || item.id !== fileId) return item;
      found = true;
      return { ...item, deletedAt: now };
    }),
    result: undefined,
  }));
  if (!found) throw new Error("Документ не найден.");
  await appendAuditEvent({
    action: "project.file_delete",
    entityType: "project",
    entityId: projectId,
    actorId: actor.actorId,
    actorRole: actor.actorRole,
    result: "ok",
    newValue: { fileId },
  });
}
