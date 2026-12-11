"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { GROUP_LABELS, STATUS_LABELS, formatDate, formatDuration, percent, statusClass } from "./format";
import type { QaGroupId, QaIntensity, QaRunSummary } from "@/lib/qa/types";

export interface QaListPayload {
  runs: QaRunSummary[];
  activeRunId: string | null;
  moduleTypes: string[];
  defaults: {
    groups: QaGroupId[];
    intensity: QaIntensity;
    randomConfigs: number;
    seed: number | null;
    moduleTypes: string[];
    maxTestsPerGroup: number;
  };
}

const ALL_GROUPS: QaGroupId[] = ["geometry", "combination", "stress", "visual"];

async function apiGet<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: "no-store" });
  const payload = (await response.json().catch(() => null)) as
    | { ok?: boolean; data?: T; error?: string }
    | null;
  if (!response.ok || !payload?.ok || payload.data === undefined) {
    throw new Error(payload?.error ?? `HTTP ${response.status}`);
  }
  return payload.data;
}

function Metric({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2.5">
      <p className="text-[0.55rem] font-bold uppercase tracking-[0.12em] text-ink/40">{label}</p>
      <p className="mt-1 text-lg font-semibold text-ink">{value}</p>
      {hint ? <p className="text-[0.6rem] text-ink/40">{hint}</p> : null}
    </div>
  );
}

export function GeometryQaDashboard({ initial }: { initial: QaListPayload }) {
  const [data, setData] = useState<QaListPayload>(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [groups, setGroups] = useState<QaGroupId[]>(initial.defaults.groups);
  const [intensity, setIntensity] = useState<QaIntensity>(initial.defaults.intensity);
  const [randomConfigs, setRandomConfigs] = useState(initial.defaults.randomConfigs);
  const [seed, setSeed] = useState("");
  const [maxTestsPerGroup, setMaxTestsPerGroup] = useState(initial.defaults.maxTestsPerGroup);
  const [selectedTypes, setSelectedTypes] = useState<string[]>(initial.moduleTypes);

  const refresh = useCallback(async () => {
    try {
      const payload = await apiGet<QaListPayload>("/api/admin/qa");
      setData(payload);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось загрузить историю запусков.");
    }
  }, []);

  const hasActive =
    Boolean(data.activeRunId) ||
    Boolean(data.runs.some((run) => run.status === "running" || run.status === "queued"));

  useEffect(() => {
    if (!hasActive) return;
    const timer = window.setInterval(() => {
      void refresh();
    }, 2000);
    return () => window.clearInterval(timer);
  }, [hasActive, refresh]);

  const latest = data.runs[0];
  const previous = data.runs[1];

  const delta = useMemo(() => {
    if (!latest || !previous) return null;
    return {
      passRate: Math.round((latest.passRate - previous.passRate) * 10) / 10,
      errors: latest.counts.error - previous.counts.error,
    };
  }, [latest, previous]);

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/admin/qa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groups,
          intensity,
          randomConfigs,
          seed: seed.trim() === "" ? null : Number(seed),
          maxTestsPerGroup,
          moduleTypes: selectedTypes.length > 0 ? selectedTypes : undefined,
        }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string }
        | null;
      if (!response.ok || !payload?.ok) {
        throw new Error(payload?.error ?? `HTTP ${response.status}`);
      }
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось запустить проверки.");
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    const id = data.activeRunId;
    if (!id) return;
    setBusy(true);
    try {
      await fetch(`/api/admin/qa/${id}/cancel`, { method: "POST" });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось остановить запуск.");
    } finally {
      setBusy(false);
    }
  };

  const toggleGroup = (group: QaGroupId) => {
    setGroups((current) =>
      current.includes(group) ? current.filter((item) => item !== group) : [...current, group],
    );
  };

  const toggleType = (type: string) => {
    setSelectedTypes((current) =>
      current.includes(type) ? current.filter((item) => item !== type) : [...current, type],
    );
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.6rem] font-bold uppercase tracking-[0.16em] text-copper">
            Контроль и диагностика
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-ink">Геометрическое QA</h1>
          <p className="mt-1 max-w-3xl text-[0.72rem] leading-relaxed text-ink/50">
            Автоматические проверки геометрии кухонного калькулятора на production-функциях:
            модули, сочетания, seeded stress и визуальные сценарии KitchenScene.
          </p>
        </div>
        <Link href="/admin/diagnostics" className="btn btn-sm btn-glass">
          Диагностика системы
        </Link>
      </header>

      {error ? (
        <div className="rounded-xl border border-red-700/20 bg-red-500/[0.06] px-3.5 py-2.5 text-[0.7rem] text-red-900">
          {error}
        </div>
      ) : null}

      <section className="card-surface p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex rounded-full border px-2.5 py-1 text-[0.58rem] font-bold uppercase tracking-[0.08em] ${
                latest ? statusClass(latest.status) : "border-ink/15 bg-ink/5 text-ink/60"
              }`}
            >
              {latest ? STATUS_LABELS[latest.status] : "Нет запусков"}
            </span>
            {latest ? (
              <span className="text-[0.66rem] text-ink/45">
                {formatDate(latest.createdAt)} · {formatDuration(latest.durationMs)} · seed {latest.seed} · набор {latest.suiteVersion}
              </span>
            ) : (
              <span className="text-[0.66rem] text-ink/45">Запустите первый набор проверок.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {latest && (latest.status === "running" || latest.status === "queued") ? (
              <span className="text-[0.64rem] font-semibold text-sky-900">
                {latest.progress.done} / {latest.progress.total || "?"}
                {latest.progress.current ? ` · ${latest.progress.current}` : ""}
              </span>
            ) : null}
            {data.activeRunId ? (
              <button type="button" className="btn btn-sm btn-glass" onClick={() => void cancel()} disabled={busy}>
                Остановить
              </button>
            ) : null}
          </div>
        </div>

        {latest && latest.status === "running" && latest.progress.total > 0 ? (
          <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-ink/10">
            <div
              className="h-full rounded-full bg-sky-600/70 transition-[width]"
              style={{ width: `${Math.min(100, (latest.progress.done / latest.progress.total) * 100)}%` }}
            />
          </div>
        ) : null}

        {latest ? (
          <>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              <Metric label="Прохождение" value={percent(latest.passRate)} hint={delta ? `${delta.passRate >= 0 ? "+" : ""}${delta.passRate}% к пред.` : undefined} />
              <Metric label="Модулей" value={latest.modulesChecked} />
              <Metric label="Конфигураций" value={latest.configurations} />
              <Metric label="Сочетаний" value={latest.combinations} />
              <Metric label="Пересечений" value={latest.intersections} />
              <Metric label="Визуальных" value={latest.visualScenarios} />
              <Metric label="Пройдено" value={latest.groups.geometry.passed + latest.groups.combination.passed + latest.groups.stress.passed + latest.groups.visual.passed} />
              <Metric label="ОШИБКИ" value={latest.counts.error} hint={delta ? `${delta.errors >= 0 ? "+" : ""}${delta.errors} к пред.` : undefined} />
              <Metric label="ПРЕДУПРЕЖДЕНИЯ" value={latest.counts.warning} />
              <Metric label="НЕВАЛИДНО" value={latest.counts.invalid} />
              <Metric label="ПРОПУЩЕНЫ" value={latest.groups.geometry.skipped + latest.groups.combination.skipped + latest.groups.stress.skipped + latest.groups.visual.skipped} />
              <Metric label="Тестов" value={latest.progress.total} />
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {ALL_GROUPS.map((group) => {
                const summary = latest.groups[group];
                return (
                  <div key={group} className="rounded-xl border border-ink/10 bg-white/30 px-3 py-2.5">
                    <p className="text-[0.6rem] font-bold uppercase tracking-[0.1em] text-ink/45">
                      {GROUP_LABELS[group]}
                    </p>
                    <p className="mt-1 text-[0.66rem] text-ink/60">
                      {summary.tests} тестов · {summary.passed} OK · {summary.failed} ошибок · {summary.warnings} предупр. · {summary.invalid} invalid · {summary.skipped} skipped
                    </p>
                    <p className="text-[0.6rem] text-ink/35">{formatDuration(summary.durationMs)}</p>
                  </div>
                );
              })}
            </div>
          </>
        ) : null}
      </section>

      <section className="card-surface p-4">
        <h2 className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-ink/45">
          Запуск проверок
        </h2>
        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <div className="space-y-3">
            <div>
              <p className="text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-ink/40">Группы</p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {ALL_GROUPS.map((group) => (
                  <button
                    key={group}
                    type="button"
                    onClick={() => toggleGroup(group)}
                    disabled={Boolean(data.activeRunId)}
                    className={`rounded-full border px-2.5 py-1 text-[0.62rem] font-semibold transition-colors disabled:opacity-40 ${
                      groups.includes(group)
                        ? "border-copper bg-copper/10 text-copper"
                        : "border-ink/12 bg-white/40 text-ink/50 hover:bg-white"
                    }`}
                  >
                    {GROUP_LABELS[group]}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="text-[0.6rem] font-semibold text-ink/45">
                Интенсивность
                <select
                  className="input mt-1 w-full py-1.5 text-[0.66rem]"
                  value={intensity}
                  onChange={(event) => setIntensity(event.target.value as QaIntensity)}
                  disabled={Boolean(data.activeRunId)}
                >
                  <option value="quick">быстро</option>
                  <option value="standard">стандартно</option>
                  <option value="deep">глубоко</option>
                </select>
              </label>
              <label className="text-[0.6rem] font-semibold text-ink/45">
                Случайных конфигураций
                <input
                  type="number"
                  min={0}
                  max={1000}
                  className="input mt-1 w-full py-1.5 text-[0.66rem]"
                  value={randomConfigs}
                  onChange={(event) => setRandomConfigs(Number(event.target.value))}
                  disabled={Boolean(data.activeRunId)}
                />
              </label>
              <label className="text-[0.6rem] font-semibold text-ink/45">
                Seed (пусто — случайный)
                <input
                  type="number"
                  className="input mt-1 w-full py-1.5 text-[0.66rem]"
                  value={seed}
                  placeholder="напр. 20261118"
                  onChange={(event) => setSeed(event.target.value)}
                  disabled={Boolean(data.activeRunId)}
                />
              </label>
              <label className="text-[0.6rem] font-semibold text-ink/45">
                Макс. тестов на группу
                <input
                  type="number"
                  min={10}
                  max={2000}
                  className="input mt-1 w-full py-1.5 text-[0.66rem]"
                  value={maxTestsPerGroup}
                  onChange={(event) => setMaxTestsPerGroup(Number(event.target.value))}
                  disabled={Boolean(data.activeRunId)}
                />
              </label>
            </div>
          </div>

          <div>
            <p className="text-[0.6rem] font-semibold uppercase tracking-[0.1em] text-ink/40">
              Типы модулей
            </p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(data.moduleTypes ?? []).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => toggleType(type)}
                  disabled={Boolean(data.activeRunId)}
                  className={`rounded-full border px-2.5 py-1 text-[0.62rem] font-semibold transition-colors disabled:opacity-40 ${
                    selectedTypes.includes(type)
                      ? "border-ink/40 bg-ink/5 text-ink/70"
                      : "border-ink/10 bg-white/30 text-ink/40 hover:bg-white"
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[0.58rem] text-ink/40">
              <button type="button" className="underline" onClick={() => setSelectedTypes(data.moduleTypes ?? [])}>
                все
              </button>
              <span>·</span>
              <button type="button" className="underline" onClick={() => setSelectedTypes([])}>
                по умолчанию
              </button>
              {selectedTypes.length === 0 ? <span>(все типы)</span> : null}
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary mt-3"
              onClick={() => void start()}
              disabled={busy || Boolean(data.activeRunId) || groups.length === 0}
            >
              {data.activeRunId ? "Выполняется запуск…" : "Запустить проверки"}
            </button>
            <p className="mt-2 text-[0.6rem] leading-relaxed text-ink/35">
              Одновременно выполняется только один запуск. Прогресс обновляется на сервере;
              результаты и артефакты сохраняются в истории (последние 20 запусков).
            </p>
          </div>
        </div>
      </section>

      <section className="card-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[0.62rem] font-bold uppercase tracking-[0.14em] text-ink/45">
            История запусков
          </h2>
          <button type="button" className="text-[0.62rem] underline text-ink/45" onClick={() => void refresh()}>
            Обновить
          </button>
        </div>
        {data && data.runs.length > 0 ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[46rem] text-left text-[0.66rem]">
              <thead className="text-[0.56rem] uppercase tracking-[0.1em] text-ink/40">
                <tr>
                  <th className="py-1.5 pr-3">Запуск</th>
                  <th className="py-1.5 pr-3">Дата</th>
                  <th className="py-1.5 pr-3">Статус</th>
                  <th className="py-1.5 pr-3">Тесты</th>
                  <th className="py-1.5 pr-3">OK</th>
                  <th className="py-1.5 pr-3">ОШИБКИ</th>
                  <th className="py-1.5 pr-3">ПРЕДУПР.</th>
                  <th className="py-1.5 pr-3">НЕВАЛИДНО</th>
                  <th className="py-1.5 pr-3">%</th>
                  <th className="py-1.5">Длительность</th>
                </tr>
              </thead>
              <tbody>
                {data.runs.map((run) => (
                  <tr key={run.id} className="border-t border-ink/8">
                    <td className="py-1.5 pr-3">
                      <Link href={`/admin/qa/${run.id}`} className="font-semibold text-ink/75 underline">
                        {run.id}
                      </Link>
                      <span className="ml-1 text-ink/35">({run.kind})</span>
                    </td>
                    <td className="py-1.5 pr-3 text-ink/50">{formatDate(run.createdAt)}</td>
                    <td className="py-1.5 pr-3">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[0.56rem] font-bold ${statusClass(run.status)}`}>
                        {STATUS_LABELS[run.status]}
                      </span>
                    </td>
                    <td className="py-1.5 pr-3 text-ink/55">{run.progress.total}</td>
                    <td className="py-1.5 pr-3 text-emerald-800">
                      {run.groups.geometry.passed + run.groups.combination.passed + run.groups.stress.passed + run.groups.visual.passed}
                    </td>
                    <td className="py-1.5 pr-3 text-red-800">{run.counts.error}</td>
                    <td className="py-1.5 pr-3 text-amber-800">{run.counts.warning}</td>
                    <td className="py-1.5 pr-3 text-violet-800">{run.counts.invalid}</td>
                    <td className="py-1.5 pr-3 text-ink/55">{percent(run.passRate)}</td>
                    <td className="py-1.5 text-ink/50">{formatDuration(run.durationMs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-2 text-[0.66rem] text-ink/40">История пуста.</p>
        )}
      </section>
    </div>
  );
}
