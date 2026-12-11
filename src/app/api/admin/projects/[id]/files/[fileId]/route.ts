import { NextResponse, type NextRequest } from "next/server";

import {
  guardAdminMutation,
  mutationErrorResponse,
  requireAdminApi,
} from "@/lib/admin/api-auth";
import {
  deleteProjectFile,
  getProjectFile,
  readProjectFileContent,
} from "@/lib/admin/project-files";
import { actorFromSession } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string; fileId: string }> },
) {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const { id, fileId } = await context.params;
  const file = await getProjectFile(id, fileId);
  if (!file) return NextResponse.json({ ok: false, error: "Файл не найден." }, { status: 404 });
  const content = await readProjectFileContent(file);
  return new NextResponse(new Uint8Array(content), {
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      "Cache-Control": "no-store",
    },
  });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string; fileId: string }> },
) {
  const guard = await guardAdminMutation(request, "catalog.write");
  if (!guard.ok) return guard.response;
  const { id, fileId } = await context.params;
  try {
    await deleteProjectFile(id, fileId, actorFromSession(guard.session));
    return NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
