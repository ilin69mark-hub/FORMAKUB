"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function DraftComment({
  versionId,
  comment,
  canWrite,
}: {
  versionId: string;
  comment?: string;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [value, setValue] = useState(comment ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!canWrite || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/pricing-versions/${encodeURIComponent(versionId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ comment: value }),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить комментарий.");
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
    <div className="mb-3 flex flex-wrap items-end gap-2">
      <label className="text-[0.62rem] font-semibold text-ink/45">
        Комментарий к версии
        <input
          className="input mt-1 w-[26rem] max-w-full"
          value={value}
          placeholder="что изменили и зачем"
          onChange={(event) => setValue(event.target.value)}
          disabled={!canWrite || busy}
        />
      </label>
      <button
        type="button"
        className="btn btn-glass btn-sm"
        onClick={save}
        disabled={!canWrite || busy}
      >
        {busy ? "Сохранение…" : "Сохранить комментарий"}
      </button>
      {error ? <span className="text-[0.68rem] text-red-900">{error}</span> : null}
    </div>
  );
}
