"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import { BackLink } from "@/components/admin/BackLink";
import {
  GROUP_LABELS,
  STATUS_LABELS,
  TEST_STATUS_LABELS,
  formatDate,
  formatDuration,
  percent,
  statusClass,
} from "./format";
import type { QaGroupId, QaRunSummary, QaTestResult, QaTestStatus } from "@/lib/qa/types";

export interface QaRunDetail {
  summary: QaRunSummary;
  params: { groups: QaGroupId[]; intensity: string; randomConfigs: number; maxTestsPerGroup: number; seed: number | null; moduleTypes: string[] };
  tests: QaTestResult[];
  error?: string;
  omittedTests?: number;
  active: boolean;
}

const PAGE_SIZE = 60;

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

function IssuesList({ test }: { test: QaTestResult }) {
  if (test.issues.length === 0) return null;
  return (
    <ul className="mt-2 space-y-2">
      {test.issues.map((issue, index) => (
        <li key={`${issue.code}-${index}`} className="rounded-lg border border-ink/10 bg-white/40 px-2.5 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[0.54rem] font-bold ${statusClass(issue.severity === "invalid_configuration" ? "invalid" : issue.severity === "error" ? "failed" : issue.severity === "warning" ? "warning" : "skipped")}`}>
              {issue.code}
            </span>
            <span className="text-[0.62rem] font-semibold text-ink/60">{issue.severity}</span>
            {issue.magnitudeCm !== undefined ? (
              <span className="text-[0.6rem] text-ink/45">Δ {issue.magnitudeCm.toFixed(3)} см</span>
            ) : null}
          </div>
          <p className="mt-1 text-[0.66rem] leading-relaxed text-ink/70">{issue.message}</p>
          {issue.expected || issue.actual ? (
            <p className="mt-0.5 text-[0.6rem] text-ink/45">
              ожидалось: {issue.expected ?? "—"} · факт: {issue.actual ?? "—"}
            </p>
          ) : null}
          {issue.objectIds.length > 0 ? (
            <p className="text-[0.6rem] text-ink/40">объекты: {issue.objectIds.join(", ")}</p>
          ) : null}
          {issue.rects ? (
            <div className="mt-1 overflow-x-auto">
              <table className="text-left text-[0.58rem] text-ink/50">
                <thead className="uppercase tracking-[0.08em] text-ink/35">
                  <tr>
                    <th className="pr-2">объект</th>
                    <th className="pr-2">x</th>
                    <th className="pr-2">y</th>
                    <th className="pr-2">w</th>
                    <th>h</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(issue.rects).map(([name, rect]) => (
                    <tr key={name}>
                      <td className="pr-2 font-semibold">{name}</td>
                      <td className="pr-2">{rect.x.toFixed(1)}</td>
                      <td className="pr-2">{rect.y.toFixed(1)}</td>
                      <td className="pr-2">{rect.width.toFixed(1)}</td>
                      <td>{rect.height.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {issue.seed !== undefined ? (
            <p className="mt-1 text-[0.58rem] text-ink/35">seed: {issue.seed}</p>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export function GeometryQaRunDetails({
  runId,
  initial,
}: {
  runId: string;
  initial: QaRunDetail;
}) {
  const [detail, setDetail] = useState<QaRunDetail>(initial);
  const [error, setError] = useState("");
  const [group, setGroup] = useState<QaGroupId | "all">("all");
  const [status, setStatus] = useState<QaTestStatus | "all">("all");
  const [code, setCode] = useState<string>("all");
  const [moduleType, setModuleType] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [busy, setBusy] = useState(false);
  const [retryInfo, setRetryInfo] = useState<{ id: string } | null>(null);

  const refresh = useCallback(async () => {
    try {
      const payload = await apiGet<QaRunDetail>(`/api/admin/qa/${runId}`);
      setDetail(payload);
      setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось загрузить запуск.");
    }
  }, [runId]);

  const running = detail.summary.status === "running" || detail.summary.status === "queued";
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => window.clearInterval(timer);
  }, [running, refresh]);

  const tests = detail.tests;

  const codes = useMemo(
    () => [...new Set(tests.flatMap((test) => test.issues.map((issue) => issue.code)))].sort(),
    [tests],
  );
  const moduleTypes = useMemo(
    () =>
      [
        ...new Set(
          tests.flatMap((test) =>
            (test.moduleTypes ?? []).length > 0
              ? test.moduleTypes!
              : (test.config as { modules?: { type?: string }[] } | undefined)?.modules?.map((module) => module.type ?? "") ?? [],
          ),
        ),
      ]
        .filter(Boolean)
        .sort(),
    [tests],
  );

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return tests.filter((test) => {
      if (group !== "all" && test.group !== group) return false;
      if (status !== "all" && test.status !== status) return false;
      if (code !== "all" && !test.issues.some((issue) => issue.code === code)) return false;
      if (moduleType !== "all" && !(test.moduleTypes ?? []).includes(moduleType as never)) {
        const configTypes = (test.config as { modules?: { type?: string }[] } | undefined)?.modules?.map((module) => module.type) ?? [];
        if (!configTypes.includes(moduleType)) return false;
      }
      if (needle && !`${test.name} ${test.id}`.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [tests, group, status, code, moduleType, query]);

  const cancel = async () => {
    setBusy(true);
    try {
      await fetch(`/api/admin/qa/${runId}/cancel`, { method: "POST" });
      await refresh();
    } finally {
      setBusy(false);
    }
  };

  const retry = async (testId: string) => {
    setBusy(true);
    setRetryInfo(null);
    try {
      const response = await fetch(`/api/admin/qa/${runId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testId }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; data?: { id?: string }; error?: string }
        | null;
      if (!response.ok || !payload?.ok || !payload.data?.id) {
        throw new Error(payload?.error ?? `HTTP ${response.status}`);
      }
      setRetryInfo({ id: payload.data.id });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Не удалось повторить тест.");
    } finally {
      setBusy(false);
    }
  };

  const summary = detail.summary;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <BackLink
            fallbackHref="/admin/qa"
            className="text-[0.62rem] underline text-ink/45"
          >
            ← Назад
          </BackLink>
          <h1 className="mt-1 text-xl font-semibold text-ink">Запуск {summary.id}</h1>
          <p className="mt-0.5 text-[0.66rem] text-ink/45">
            {formatDate(summary.createdAt)} · {summary.kind} · seed {summary.seed} · набор {summary.suiteVersion}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`inline-flex rounded-full border px-2.5 py-1 text-[0.58rem] font-bold uppercase ${statusClass(summary.status)}`}>
            {STATUS_LABELS[summary.status]}
          </span>
          {detail.active ? (
            <button type="button" className="btn btn-sm btn-glass" onClick={() => void cancel()} disabled={busy}>
              Остановить
            </button>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-700/20 bg-red-500/[0.06] px-3.5 py-2 text-[0.66rem] text-red-900">
          {error}
        </div>
      ) : null}
      {retryInfo ? (
        <div className="rounded-xl border border-emerald-700/20 bg-emerald-500/10 px-3.5 py-2 text-[0.66rem] text-emerald-900">
          Повторный запуск создан: <Link className="underline" href={`/admin/qa/${retryInfo.id}`}>{retryInfo.id}</Link>
        </div>
      ) : null}
      {detail.error ? (
        <div className="rounded-xl border border-amber-700/25 bg-amber-500/10 px-3.5 py-2 text-[0.66rem] text-amber-950">
          {detail.error}
        </div>
      ) : null}

      <section className="card-surface p-4">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">Прохождение</p>
            <p className="text-lg font-semibold">{percent(summary.passRate)}</p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">Тесты</p>
            <p className="text-lg font-semibold">{summary.progress.total}</p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">ОШИБКИ</p>
            <p className="text-lg font-semibold text-red-800">{summary.counts.error}</p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">ПРЕДУПРЕЖДЕНИЯ</p>
            <p className="text-lg font-semibold text-amber-800">{summary.counts.warning}</p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">НЕВАЛИДНО</p>
            <p className="text-lg font-semibold text-violet-800">{summary.counts.invalid}</p>
          </div>
          <div className="rounded-xl border border-ink/10 bg-white/40 px-3 py-2">
            <p className="text-[0.55rem] uppercase tracking-[0.1em] text-ink/40">Длительность</p>
            <p className="text-lg font-semibold">{formatDuration(summary.durationMs)}</p>
          </div>
        </div>
        <p className="mt-2 text-[0.62rem] text-ink/45">
          Модулей: {summary.modulesChecked} · конфигураций: {summary.configurations} · сочетаний: {summary.combinations} · пересечений: {summary.intersections} · визуальных: {summary.visualScenarios}
          {detail.omittedTests ? ` · не сохранено результатов: ${detail.omittedTests}` : ""}
        </p>
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {(Object.keys(GROUP_LABELS) as QaGroupId[]).map((id) => {
            const groupSummary = summary.groups[id];
            return (
              <div key={id} className="rounded-xl border border-ink/10 bg-white/30 px-3 py-2 text-[0.62rem] text-ink/55">
                <p className="font-bold uppercase tracking-[0.08em] text-ink/45">{GROUP_LABELS[id]}</p>
                <p className="mt-0.5">
                  {groupSummary.tests} тестов · {groupSummary.passed} OK · {groupSummary.failed} ERROR · {groupSummary.warnings} WARN · {groupSummary.invalid} INVALID · {groupSummary.skipped} SKIP
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <section className="card-surface p-4">
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-[0.6rem] font-semibold text-ink/45">
            Группа
            <select className="input mt-1 py-1 text-[0.64rem]" value={group} onChange={(event) => { setGroup(event.target.value as QaGroupId | "all"); setLimit(PAGE_SIZE); }}>
              <option value="all">все</option>
              {(Object.keys(GROUP_LABELS) as QaGroupId[]).map((id) => (
                <option key={id} value={id}>{GROUP_LABELS[id]}</option>
              ))}
            </select>
          </label>
          <label className="text-[0.6rem] font-semibold text-ink/45">
            Статус
            <select className="input mt-1 py-1 text-[0.64rem]" value={status} onChange={(event) => { setStatus(event.target.value as QaTestStatus | "all"); setLimit(PAGE_SIZE); }}>
              <option value="all">все</option>
              {(Object.keys(TEST_STATUS_LABELS) as QaTestStatus[]).map((id) => (
                <option key={id} value={id}>{TEST_STATUS_LABELS[id]}</option>
              ))}
            </select>
          </label>
          <label className="text-[0.6rem] font-semibold text-ink/45">
            Тип ошибки
            <select className="input mt-1 py-1 text-[0.64rem]" value={code} onChange={(event) => { setCode(event.target.value); setLimit(PAGE_SIZE); }}>
              <option value="all">все</option>
              {codes.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-[0.6rem] font-semibold text-ink/45">
            Модуль
            <select className="input mt-1 py-1 text-[0.64rem]" value={moduleType} onChange={(event) => { setModuleType(event.target.value); setLimit(PAGE_SIZE); }}>
              <option value="all">все</option>
              {moduleTypes.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
          <label className="text-[0.6rem] font-semibold text-ink/45">
            Поиск
            <input className="input mt-1 py-1 text-[0.64rem]" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(PAGE_SIZE); }} placeholder="имя или id" />
          </label>
          <span className="ml-auto text-[0.62rem] text-ink/45">
            показано {Math.min(limit, filtered.length)} из {filtered.length}
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {filtered.slice(0, limit).map((test) => (
            <details key={test.id} className="rounded-xl border border-ink/10 bg-white/35 px-3 py-2">
              <summary className="cursor-pointer text-[0.68rem]">
                <span className={`mr-2 inline-flex rounded-full border px-1.5 py-0.5 text-[0.52rem] font-bold ${statusClass(test.status)}`}>
                  {TEST_STATUS_LABELS[test.status]}
                </span>
                <span className="font-semibold text-ink/70">{test.name}</span>
                <span className="ml-2 text-[0.58rem] text-ink/35">
                  {GROUP_LABELS[test.group]} · {formatDuration(test.durationMs)}
                  {test.seed !== undefined ? ` · seed ${test.seed}` : ""}
                </span>
              </summary>
              <div className="mt-2 space-y-2">
                {test.note ? <p className="text-[0.62rem] text-ink/45">{test.note}</p> : null}
                <IssuesList test={test} />
                {test.artifacts && test.artifacts.length > 0 ? (
                  <div className="space-y-1">
                    {test.artifacts.map((artifact) => (
                      <a
                        key={artifact}
                        href={`/api/admin/qa/${runId}/artifact?path=${encodeURIComponent(artifact)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="block text-[0.62rem] underline text-ink/55"
                      >
                        screenshot: {artifact}
                      </a>
                    ))}
                  </div>
                ) : null}
                {test.config ? (
                  <details className="text-[0.6rem] text-ink/50">
                    <summary className="cursor-pointer underline">JSON конфигурации</summary>
                    <pre className="mt-1 max-h-72 overflow-auto rounded-lg bg-ink/5 p-2 text-[0.56rem] leading-relaxed">
{JSON.stringify(test.config, null, 2)}
                    </pre>
                  </details>
                ) : (
                  <p className="text-[0.58rem] text-ink/35">Конфигурация не сохранена (тест пройден).</p>
                )}
                {test.config && test.status !== "passed" ? (
                  <button type="button" className="btn btn-sm btn-glass" onClick={() => void retry(test.id)} disabled={busy || detail.active}>
                    Повторить тест
                  </button>
                ) : null}
                <p className="text-[0.55rem] text-ink/30">id: {test.id}</p>
              </div>
            </details>
          ))}
          {filtered.length === 0 ? (
            <p className="text-[0.66rem] text-ink/40">Нет тестов по выбранным фильтрам.</p>
          ) : null}
          {limit < filtered.length ? (
            <button type="button" className="btn btn-sm btn-glass" onClick={() => setLimit((value) => value + PAGE_SIZE)}>
              Показать ещё
            </button>
          ) : null}
        </div>
      </section>
    </div>
  );
}
