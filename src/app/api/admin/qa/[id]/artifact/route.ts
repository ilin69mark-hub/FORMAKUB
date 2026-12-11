import { readFile } from "node:fs/promises";
import path from "node:path";

import { NextResponse, type NextRequest } from "next/server";

import { adminApiError, requireAdminApi } from "@/lib/admin/api-auth";
import { dataDir } from "@/lib/server/storage/paths";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".json": "application/json; charset=utf-8",
};

/**
 * Отдача сохранённых артефактов QA (screenshots).
 * Доступ только с сессией админки; путь ограничен каталогом запуска.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const relative = request.nextUrl.searchParams.get("path") ?? "";
  const expectedPrefix = `qa-artifacts/${id}/`;
  if (!relative.startsWith(expectedPrefix) || relative.includes("..")) {
    return adminApiError(400, "Некорректный путь артефакта.");
  }
  const absolute = path.resolve(dataDir(), relative);
  const root = path.resolve(dataDir(), "qa-artifacts", id);
  if (!absolute.startsWith(root + path.sep)) {
    return adminApiError(400, "Некорректный путь артефакта.");
  }
  try {
    const content = await readFile(absolute);
    const contentType = CONTENT_TYPES[path.extname(absolute)] ?? "application/octet-stream";
    return new NextResponse(new Uint8Array(content), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return adminApiError(404, "Артефакт не найден.");
  }
}
