"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function OutboxRetryButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const retry = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/notifications/${id}/retry`, {
        method: "POST",
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { error?: string | null };
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? payload.data?.error ?? "Не удалось повторить.");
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
    <span className="inline-flex flex-col gap-1">
      <button type="button" className="chip" disabled={busy} onClick={() => void retry()}>
        {busy ? "…" : "Повторить"}
      </button>
      {error ? <span className="text-[0.62rem] text-red-900">{error}</span> : null}
    </span>
  );
}
