"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function RollbackButton({ versionId }: { versionId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async () => {
    if (busy) return;
    if (!window.confirm(`Откатиться на версию ${versionId}? Будет создана новая публикация.`)) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/pricing-versions/${encodeURIComponent(versionId)}/rollback`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmed: true, expectedVersion: versionId }),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось откатиться.");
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
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        className="text-[0.68rem] text-copper underline"
        onClick={run}
        disabled={busy}
      >
        {busy ? "Откат…" : "Откатиться"}
      </button>
      {error ? <span className="text-[0.64rem] text-red-900">{error}</span> : null}
    </span>
  );
}
