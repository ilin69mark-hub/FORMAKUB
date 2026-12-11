import { NextResponse } from "next/server";

import { checkRateLimit, clientKey } from "@/lib/server/rate-limit";
import { storeOrderCreateSchema } from "@/lib/store/schema";
import { createStoreOrder } from "@/lib/store/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === new URL(request.url).host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json(
      { ok: false, error: "Запрос отклонён." },
      { status: 403 },
    );
  }

  const limit = checkRateLimit(`store-order:${clientKey(request.headers)}`);
  if (!limit.allowed) {
    return NextResponse.json(
      {
        ok: false,
        error: "Слишком много попыток. Попробуйте позже или позвоните нам.",
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSeconds) },
      },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { ok: false, error: "Ожидается JSON-запрос." },
      { status: 415 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Некорректный запрос." },
      { status: 400 },
    );
  }

  const parsed = storeOrderCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Проверьте имя, телефон и согласие на обработку данных.",
      },
      { status: 422 },
    );
  }

  try {
    const order = await createStoreOrder(parsed.data, { source: "site" });
    return NextResponse.json(
      {
        ok: true,
        data: {
          id: order.id,
          number: order.number,
          total: order.total,
        },
      },
      {
        status: 201,
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  } catch (error) {
    return NextResponse.json(
      {
        ok: false,
        error:
          error instanceof Error
            ? error.message
            : "Не удалось создать заказ. Попробуйте ещё раз.",
      },
      { status: 422 },
    );
  }
}
