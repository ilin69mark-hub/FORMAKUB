"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function BulkPriceChange({
  ids,
  canWrite,
}: {
  ids: readonly string[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [percent, setPercent] = useState("5");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const apply = async () => {
    if (!canWrite || busy || ids.length === 0) return;
    const value = Number(percent);
    if (!Number.isFinite(value) || value <= -100 || value > 200) {
      setError("Процент должен быть больше -100 и не больше 200.");
      return;
    }
    if (
      !window.confirm(
        `Изменить ${ids.length} ставок на ${value > 0 ? "+" : ""}${value} % в черновике?`,
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/admin/price-items/bulk-draft", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ percent: value, ids }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        updated?: number;
        error?: string;
      };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось изменить ставки.");
        return;
      }
      setMessage(`Обновлено ставок: ${payload.updated ?? 0}`);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-end gap-2 rounded-xl border border-ink/10 bg-white/30 px-3 py-2">
      <label className="text-[0.62rem] font-semibold text-ink/45">
        Массовое изменение, %
        <input
          type="number"
          step="0.5"
          className="input ml-2 w-24"
          value={percent}
          onChange={(event) => setPercent(event.target.value)}
          disabled={!canWrite || busy}
        />
      </label>
      <button
        type="button"
        className="btn btn-glass btn-sm"
        onClick={apply}
        disabled={!canWrite || busy || ids.length === 0}
      >
        {busy ? "Применение…" : `Применить к ${ids.length}`}
      </button>
      <span className="text-[0.66rem] text-ink/45">
        только черновик; каждая ставка попадёт в аудит
      </span>
      {message ? <span className="text-[0.68rem] text-emerald-800">{message}</span> : null}
      {error ? <span className="text-[0.68rem] text-red-900">{error}</span> : null}
    </div>
  );
}
