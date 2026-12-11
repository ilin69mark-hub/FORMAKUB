"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface Norms {
  shelfHolders: number;
  drawerConfirmats: number;
  drawerScrews: number;
  applianceShelfConfirmats: number;
  countertopBracketsPerM: number;
  hingeTo900: number;
  hingeTo1500: number;
  hingeTo2000: number;
}

const DEFAULTS: Norms = {
  shelfHolders: 4,
  drawerConfirmats: 8,
  drawerScrews: 20,
  applianceShelfConfirmats: 4,
  countertopBracketsPerM: 3,
  hingeTo900: 900,
  hingeTo1500: 1500,
  hingeTo2000: 2000,
};

const LABELS: Record<keyof Norms, string> = {
  shelfHolders: "Полкодержателей на полку",
  drawerConfirmats: "Конфирматов на ящик",
  drawerScrews: "Саморезов 4×15 на ящик",
  applianceShelfConfirmats: "Конфирматов на полку под технику",
  countertopBracketsPerM: "Уголков столешницы на метр",
  hingeTo900: "Петли: до, мм (2 шт)",
  hingeTo1500: "Петли: до, мм (3 шт)",
  hingeTo2000: "Петли: до, мм (4 шт)",
};

export function NormsEditor({
  versionId,
  norms,
  canWrite,
}: {
  versionId: string;
  norms?: Partial<Norms>;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Norms>({ ...DEFAULTS, ...norms });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!canWrite || busy) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(
        `/api/admin/pricing-versions/${encodeURIComponent(versionId)}/norms`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(form),
        },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось сохранить нормы.");
        return;
      }
      setMessage("Сохранено");
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {(Object.keys(LABELS) as Array<keyof Norms>).map((key) => (
          <label key={key} className="text-[0.62rem] font-semibold text-ink/45">
            {LABELS[key]}
            <input
              type="number"
              min={0}
              className="input mt-1 w-full"
              value={form[key]}
              onChange={(event) =>
                setForm((current) => ({ ...current, [key]: Number(event.target.value) }))
              }
              disabled={!canWrite || busy}
            />
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn btn-primary btn-sm" onClick={save} disabled={!canWrite || busy}>
          {busy ? "Сохранение…" : "Сохранить нормы"}
        </button>
        <span className="text-[0.66rem] text-ink/45">применяются к новым расчётам после публикации</span>
        {message ? <span className="text-[0.68rem] text-emerald-800">{message}</span> : null}
        {error ? <span className="text-[0.68rem] text-red-900">{error}</span> : null}
      </div>
    </div>
  );
}
