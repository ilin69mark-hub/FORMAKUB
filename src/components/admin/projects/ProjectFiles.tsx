"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  PROJECT_FILE_KINDS,
  PROJECT_FILE_KIND_LABELS,
} from "@/lib/configurator/project-files-meta";

interface FileRow {
  id: string;
  kind: string;
  name: string;
  size: number;
  version: number;
  uploadedAt: string;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
  return `${Math.max(1, Math.round(bytes / 1024))} КБ`;
}

export function ProjectFiles({
  projectId,
  files,
}: {
  projectId: string;
  files: readonly FileRow[];
}) {
  const router = useRouter();
  const [kind, setKind] = useState<string>("contract");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const upload = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("kind", kind);
      form.set("file", file);
      const response = await fetch(`/api/admin/projects/${projectId}/files`, {
        method: "POST",
        body: form,
      });
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось загрузить файл.");
        return;
      }
      setFile(null);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Ошибка сети.");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (fileId: string) => {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/admin/projects/${projectId}/files/${fileId}`,
        { method: "DELETE" },
      );
      const payload = (await response.json()) as { ok: boolean; error?: string };
      if (!response.ok || !payload.ok) {
        setError(payload.error ?? "Не удалось удалить файл.");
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
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Тип
          <select
            className="select mt-1"
            value={kind}
            onChange={(event) => setKind(event.target.value)}
          >
            {PROJECT_FILE_KINDS.map((value) => (
              <option key={value} value={value}>
                {PROJECT_FILE_KIND_LABELS[value]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Файл (до 50 МБ)
          <input
            type="file"
            className="input mt-1"
            accept=".pdf,.jpg,.jpeg,.png,.webp,.dwg,.dxf,.zip"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={upload}
          disabled={!file || busy}
        >
          {busy ? "Загрузка…" : "Загрузить"}
        </button>
      </div>
      {error ? <p className="text-[0.7rem] text-red-900">{error}</p> : null}

      {files.length === 0 ? (
        <p className="text-[0.78rem] text-ink/45">Документов пока нет.</p>
      ) : (
        <ul className="divide-y divide-ink/8">
          {files.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <div>
                <a
                  className="text-[0.8rem] font-semibold underline decoration-ink/20 underline-offset-2"
                  href={`/api/admin/projects/${projectId}/files/${item.id}`}
                >
                  {item.name}
                </a>
                <div className="text-[0.66rem] text-ink/45">
                  {PROJECT_FILE_KIND_LABELS[item.kind as keyof typeof PROJECT_FILE_KIND_LABELS] ??
                    item.kind}{" "}
                  · v{item.version} · {formatSize(item.size)} · {item.uploadedAt.slice(0, 10)}
                </div>
              </div>
              <button
                type="button"
                className="text-[0.7rem] text-red-900 underline"
                onClick={() => remove(item.id)}
                disabled={busy}
              >
                Удалить
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
