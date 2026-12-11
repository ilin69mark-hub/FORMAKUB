import { NextResponse, type NextRequest } from "next/server";

import {
  adminApiError,
  guardAdminMutation,
  mutationErrorResponse,
  readJsonBody,
} from "@/lib/admin/api-auth";
import { actorFromSession } from "@/lib/auth/session";
import {
  createStoreProduct,
  storeProductInputSchema,
} from "@/lib/store/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const guard = await guardAdminMutation(request, "catalog.write");
  if (!guard.ok) return guard.response;

  const body = await readJsonBody(request);
  if (!body.ok) return body.response;
  const parsed = storeProductInputSchema.safeParse(body.value);
  if (!parsed.success) {
    return adminApiError(422, "Проверьте название, цену и категорию товара.");
  }

  try {
    const data = await createStoreProduct(
      parsed.data,
      actorFromSession(guard.session),
    );
    return NextResponse.json(
      { ok: true, data },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return mutationErrorResponse(error);
  }
}
