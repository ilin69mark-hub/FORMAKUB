import { NextResponse } from "next/server";

import { buildNotificationsView } from "@/lib/admin/notifications";
import { requireAdminApi } from "@/lib/admin/api-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const guard = await requireAdminApi();
  if (!guard.ok) return guard.response;

  const view = await buildNotificationsView();
  return NextResponse.json(
    { ok: true, data: view },
    { headers: { "Cache-Control": "no-store" } },
  );
}
