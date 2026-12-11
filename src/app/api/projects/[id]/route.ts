import { NextResponse } from "next/server";
import {
  projectIdSchema,
  projectRevisionPayloadSchema,
} from "@/lib/configurator/schema";
import { currentRevision } from "@/lib/server/project-revisions";
import { getProject, saveProjectRevision } from "@/lib/server/projects";
import { checkRateLimit, clientKey } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Безопасный ответ для всех случаев недоступности (OQ-8): не различает
 * «нет проекта», «нет доступа» и «проект повреждён» и не содержит данных.
 */
const UNAVAILABLE = "Проект не найден или недоступен.";

function unavailable() {
  return NextResponse.json(
    { ok: false, error: UNAVAILABLE },
    { status: 404, headers: { "Cache-Control": "no-store" } },
  );
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const parsed = projectIdSchema.safeParse(id);
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, error: "Проект не найден." },
      { status: 404 },
    );
  }

  try {
    const result = await getProject(parsed.data);

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Проект не найден или больше недоступен." },
        { status: 404 },
      );
    }

    if (result.status === "quarantined") {
      // Квартирование вместо 500 (CA-T-106, дизайн §12 S6): файл не меняется.
      return NextResponse.json(
        {
          ok: false,
          error: "Данные проекта повреждены и помещены на карантин.",
          reason: result.reason,
        },
        { status: 409 },
      );
    }

    if (result.status === "unsupported") {
      // Проект отдаётся в raw-режиме с пометкой, а не теряется (OI-064).
      return NextResponse.json(
        {
          ok: true,
          project: {
            id: result.project.id,
            config: result.project.config,
            price: result.project.price,
            updatedAt: result.project.updatedAt,
            compatibility: "unsupported",
            reason: result.reason,
          },
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    /*
     * OQ-5: клиенту нужны только текущая ревизия и минимальные метаданные
     * для PATCH и привязки заявки. Полный массив `revisions[]` не отдаётся.
     */
    const revision = currentRevision(result.project);
    return NextResponse.json(
      {
        ok: true,
        project: {
          id: result.project.id,
          config: result.project.config,
          price: result.project.price,
          updatedAt: result.project.updatedAt,
          versionsInferred: result.versionsInferred,
          calcVersionUnknown: result.calcVersionUnknown,
          priceVersionUnknown: result.priceVersionUnknown,
          priceRecalculated: result.priceRecalculated,
          pinsInferred: result.pinsInferred,
        },
        currentRevision: {
          id: revision.id,
          revisionNumber: revision.revisionNumber,
          kind: revision.kind,
          computedAt: revision.computedAt,
          synthetic: revision.synthetic,
          ...(revision.configFingerprint === undefined
            ? {}
            : { configFingerprint: revision.configFingerprint }),
        },
      },
      {
        headers: {
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
        },
      },
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Не удалось загрузить проект." },
      { status: 500 },
    );
  }
}

/**
 * ADR §10.3: сохранение изменённой конфигурации как новой `config_revision`.
 *
 * `expectedRevisionId` обязателен; `null` не позволяет обойти optimistic
 * concurrency (OQ-3). Ошибки не раскрывают содержимое проекта (OQ-8).
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const operationId = request.headers.get("idempotency-key")?.trim();
  if (!operationId) {
    return NextResponse.json(
      { ok: false, error: "Заголовок Idempotency-Key обязателен." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json(
      { ok: false, error: "Ожидается JSON-запрос." },
      { status: 415, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { id } = await context.params;
  const parsedId = projectIdSchema.safeParse(id);
  if (!parsedId.success) {
    return unavailable();
  }

  /*
   * F-12: rate-limit до чтения/парсинга тела — поток некорректных запросов
   * тоже ограничен (ключ строится только по заголовкам).
   */
  const limit = checkRateLimit(`project-revision:${clientKey(request.headers)}`);
  if (!limit.allowed) {
    return NextResponse.json(
      { ok: false, error: "Слишком много сохранений подряд. Подождите немного." },
      {
        status: 429,
        headers: {
          "Retry-After": String(limit.retryAfterSeconds),
          "Cache-Control": "no-store",
        },
      },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Некорректный запрос." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const parsed = projectRevisionPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: "Конфигурация не прошла проверку.",
        issues: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
      { status: 422, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const saved = await saveProjectRevision({
      projectId: parsedId.data,
      config: parsed.data.config,
      expectedRevisionId: parsed.data.expectedRevisionId,
      operationId,
    });

    if (!saved.ok) {
      if (saved.issues.some((issue) => issue.code === "REVISION_CONFLICT")) {
        return NextResponse.json(
          {
            ok: false,
            error: "revision_conflict",
            message:
              "Проект изменён в другой вкладке или на другом устройстве. Загрузите актуальную версию.",
            ...(saved.currentRevisionId === undefined
              ? {}
              : { currentRevisionId: saved.currentRevisionId }),
          },
          { status: 409, headers: { "Cache-Control": "no-store" } },
        );
      }
      if (saved.issues.some((issue) => issue.code === "IDEMPOTENCY_CONFLICT")) {
        return NextResponse.json(
          {
            ok: false,
            error: "idempotency_conflict",
            message: "Ключ идемпотентности уже использован с другим запросом.",
          },
          { status: 409, headers: { "Cache-Control": "no-store" } },
        );
      }
      // 404/409 quarantine/422: единый безопасный текст без данных проекта.
      if (saved.status === 404 || saved.status === 409) {
        return NextResponse.json(
          { ok: false, error: UNAVAILABLE },
          { status: saved.status, headers: { "Cache-Control": "no-store" } },
        );
      }
      /*
       * F-13: состояние сервера (версия структуры проекта, статус состава)
       * не раскрывается. Ошибки конфигурации/покрытия состава остаются
       * полезными и возвращаются как есть.
       */
      const serverStateIssue = saved.issues.some(
        (issue) =>
          issue.code === "PROJECT_UNSUPPORTED" ||
          issue.code === "PROJECT_QUARANTINED" ||
          issue.code === "COMPOSITION_VERSION_UNKNOWN" ||
          issue.code === "COMPOSITION_VERSION_CORRUPT" ||
          (issue.code === "COMPOSITION_VERSION_INVALID" &&
            issue.path === "inputs.composition"),
      );
      if (serverStateIssue) {
        return NextResponse.json(
          { ok: false, error: UNAVAILABLE },
          { status: 404, headers: { "Cache-Control": "no-store" } },
        );
      }
      return NextResponse.json(
        {
          ok: false,
          error: "Не удалось сохранить изменения конфигурации.",
          issues: saved.issues,
        },
        { status: saved.status ?? 422, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      {
        ok: true,
        projectId: saved.project.id,
        revisionId: saved.revisionId,
        revisionNumber: saved.revisionNumber,
        total: saved.project.price.total,
        price: saved.project.price,
        replay: saved.replay,
        ...(saved.noop ? { noop: true } : {}),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error(
      "Failed to save project revision",
      error instanceof Error ? error.message : error,
    );
    return NextResponse.json(
      { ok: false, error: "Не удалось сохранить проект. Попробуйте ещё раз." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
