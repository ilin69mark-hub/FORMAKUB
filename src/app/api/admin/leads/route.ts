import { NextResponse } from "next/server";

import { requireAdminApi } from "@/lib/admin/api-auth";
import { listLeads } from "@/lib/server/leads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAdminApi();
  if (!auth.ok) return auth.response;
  const leads = await listLeads();
  return NextResponse.json(
    {
      ok: true,
      data: leads.map((lead) => ({
        id: lead.id,
        status: lead.status,
        notes: lead.notes?.length ?? 0,
        updatedAt: lead.updatedAt ?? null,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
