"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  NOTIFICATION_CHANNELS,
  NOTIFICATION_CHANNEL_LABELS,
  type ChannelRuntimeStatus,
  type NotificationChannel,
  type NotificationRecipient,
  type NotificationSettings,
} from "@/lib/notifications/types";

interface RuntimeView {
  workerEnabled: boolean;
  dryRun: boolean;
  publicUrl: string;
}

function newId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `r-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

export function NotificationsSettings({
  settings,
  channels,
  runtime,
}: {
  settings: NotificationSettings;
  channels: ChannelRuntimeStatus[];
  runtime: RuntimeView;
}) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [channelState, setChannelState] = useState(settings.channels);
  const [leadMinutes, setLeadMinutes] = useState(String(settings.leadMinutes));
  const [repeatMinutes, setRepeatMinutes] = useState(String(settings.repeatMinutes));
  const [digestHour, setDigestHour] = useState(String(settings.digestHour));
  const [recipients, setRecipients] = useState<NotificationRecipient[]>(settings.global);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<NotificationChannel | null>(null);
  const [notice, setNotice] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  const channelStatus = new Map(channels.map((item) => [item.channel, item]));

  const updateRecipient = (id: string, patch: Partial<NotificationRecipient>) => {
    setRecipients((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const addRecipient = () => {
    setRecipients((current) => [
      ...current,
      { id: newId(), channel: "email", address: "" },
    ]);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/notifications/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enabled,
          channels: channelState,
          leadMinutes: Number(leadMinutes) || 0,
          repeatMinutes: Number(repeatMinutes) || 0,
          digestHour: Number(digestHour) || 0,
          global: recipients
            .map((item) => ({ ...item, address: item.address.trim() }))
            .filter((item) => item.address.length > 0),
        }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { settings: NotificationSettings };
      };
      if (!response.ok || !payload.ok) {
        setNotice({ kind: "error", text: payload.error ?? "Не удалось сохранить настройки." });
        return;
      }
      if (payload.data?.settings) {
        setRecipients(payload.data.settings.global);
        setChannelState(payload.data.settings.channels);
      }
      setNotice({ kind: "ok", text: "Настройки сохранены." });
      router.refresh();
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Ошибка сети.",
      });
    } finally {
      setSaving(false);
    }
  };

  const test = async (channel: NotificationChannel) => {
    if (testing) return;
    setTesting(channel);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel }),
      });
      const payload = (await response.json()) as {
        ok: boolean;
        error?: string;
        data?: { status: string; error?: string | null; dryRun: boolean };
      };
      if (!response.ok || !payload.ok) {
        setNotice({
          kind: "error",
          text: payload.error ?? payload.data?.error ?? "Тест не отправлен.",
        });
        return;
      }
      setNotice({
        kind: "ok",
        text:
          payload.data?.status === "simulated"
            ? "Dry-run: сообщение сформировано, но не отправлено."
            : "Тестовое сообщение отправлено.",
      });
      router.refresh();
    } catch (error) {
      setNotice({
        kind: "error",
        text: error instanceof Error ? error.message : "Ошибка сети.",
      });
    } finally {
      setTesting(null);
    }
  };

  return (
    <section className="card-surface px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl">Настройки напоминаний</h2>
          <p className="mt-1 text-[0.75rem] text-ink/50">
            Глобальные получатели и каналы. Личные получатели — заготовка, пока выключены.
          </p>
        </div>
        <label className="flex items-center gap-2 text-[0.78rem] font-semibold">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Уведомления включены
        </label>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-3">
        {NOTIFICATION_CHANNELS.map((channel) => {
          const status = channelStatus.get(channel);
          return (
            <div key={channel} className="rounded-xl border border-ink/10 px-3 py-3">
              <label className="flex items-center gap-2 text-[0.8rem] font-semibold">
                <input
                  type="checkbox"
                  checked={channelState[channel]}
                  onChange={(event) =>
                    setChannelState({ ...channelState, [channel]: event.target.checked })
                  }
                />
                {NOTIFICATION_CHANNEL_LABELS[channel]}
              </label>
              <p className="mt-1 text-[0.68rem] text-ink/50">
                {status?.configured
                  ? runtime.dryRun
                    ? "Настроен, dry-run"
                    : "Настроен"
                  : `Не настроен: ${status?.missing.join(", ") || "нет данных"}`}
              </p>
              <button
                type="button"
                className="chip mt-2"
                disabled={testing !== null}
                onClick={() => void test(channel)}
              >
                {testing === channel ? "Отправка…" : "Отправить тест"}
              </button>
            </div>
          );
        })}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <label className="text-[0.62rem] font-semibold text-ink/45">
          За сколько минут
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={leadMinutes}
            onChange={(event) => setLeadMinutes(event.target.value)}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Повтор просрочки, минут (0 — выкл)
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={repeatMinutes}
            onChange={(event) => setRepeatMinutes(event.target.value)}
          />
        </label>
        <label className="text-[0.62rem] font-semibold text-ink/45">
          Час сводки (МСК)
          <input
            className="input mt-1 w-full"
            inputMode="numeric"
            value={digestHour}
            onChange={(event) => setDigestHour(event.target.value)}
          />
        </label>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-[0.8rem] font-semibold">Глобальные получатели</h3>
          <button type="button" className="chip" onClick={addRecipient}>
            + Добавить
          </button>
        </div>
        {recipients.length === 0 ? (
          <p className="mt-2 text-[0.74rem] text-ink/45">
            Получателей нет — добавьте адрес или задайте `FORMAKUB_NOTIFY_*` в окружении.
          </p>
        ) : (
          <div className="mt-2 space-y-2">
            {recipients.map((recipient) => (
              <div key={recipient.id} className="grid gap-2 sm:grid-cols-[7rem_1fr_1fr_auto]">
                <select
                  className="select"
                  value={recipient.channel}
                  onChange={(event) =>
                    updateRecipient(recipient.id, {
                      channel: event.target.value as NotificationChannel,
                    })
                  }
                >
                  {NOTIFICATION_CHANNELS.map((channel) => (
                    <option key={channel} value={channel}>
                      {NOTIFICATION_CHANNEL_LABELS[channel]}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  placeholder={
                    recipient.channel === "email"
                      ? "owner@example.ru"
                      : recipient.channel === "telegram"
                        ? "chat_id"
                        : "+7…"
                  }
                  value={recipient.address}
                  onChange={(event) =>
                    updateRecipient(recipient.id, { address: event.target.value })
                  }
                />
                <input
                  className="input"
                  placeholder="подпись"
                  value={recipient.label ?? ""}
                  onChange={(event) =>
                    updateRecipient(recipient.id, { label: event.target.value })
                  }
                />
                <button
                  type="button"
                  className="chip"
                  onClick={() =>
                    setRecipients((current) => current.filter((item) => item.id !== recipient.id))
                  }
                >
                  Удалить
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mt-4 rounded-xl border border-dashed border-ink/15 px-3 py-3">
        <p className="text-[0.76rem] font-semibold">Личные получатели — заготовка</p>
        <p className="mt-1 text-[0.7rem] text-ink/50">
          Правила «ответственный → адрес» уже хранятся в настройках, но worker их не
          использует: `assignedTo` — свободное имя. Включим, когда появится словарь
          контактов исполнителей.
        </p>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => void save()}
          disabled={saving}
        >
          {saving ? "Сохранение…" : "Сохранить настройки"}
        </button>
        {notice ? (
          <span
            className={`text-[0.72rem] ${
              notice.kind === "error" ? "text-red-900" : "text-ink/60"
            }`}
          >
            {notice.text}
          </span>
        ) : null}
      </div>
    </section>
  );
}
