import { NextResponse, type NextRequest } from "next/server";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  requireAdminApi,
} from "@/lib/admin/api-auth";
import {
  listProjectFiles,
  saveProjectFile,
} from "@/lib/admin/project-files";
import {
  PROJECT_FILE_KINDS,
  type ProjectFileKind,
} from "@/lib/configurator/project-files-meta";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const { id } = await context.params;
  const files = await listProjectFiles(id);
  return NextResponse.json(
    { ok: true, data: files },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const guard = await guardAdminMutation(request, "catalog.write");
  if (!guard.ok) return guard.response;
  const { id } = await context.params;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return adminApiError(400, "Ожидалась multipart-форма.");
  }
  const file = form.get("file");
  const kindValue = form.get("kind");
  if (!(file instanceof File)) return adminApiError(422, "Файл не передан.");
  const kind = String(kindValue ?? "") as ProjectFileKind;
  if (!PROJECT_FILE_KINDS.includes(kind)) {
    return adminApiError(422, "Неизвестный тип документа.");
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const saved = await saveProjectFile({
      projectId: id,
      kind,
      name: file.name,
      mime: file.type,
      buffer,
      actor: actorFromSession(guard.session),
    });
    return NextResponse.json(
      { ok: true, data: saved },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
