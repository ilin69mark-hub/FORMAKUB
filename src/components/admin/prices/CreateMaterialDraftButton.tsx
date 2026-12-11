"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function CreateMaterialDraftButton({
  publishedId,
  canWrite,
}: {
  publishedId: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async () => {
    if (busy || !canWrite) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin/pricing-versions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fromVersionId: publishedId }),
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось создать черновик.");
        return;
      }
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <span className="inline-flex shrink-0 flex-wrap items-center gap-2">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        onClick={create}
        disabled={!canWrite || busy}
      >
        {busy ? "Создание…" : "Создать черновик"}
      </button>
      {error ? <span className="text-[0.7rem] text-red-900">{error}</span> : null}
    </span>
  );
}
