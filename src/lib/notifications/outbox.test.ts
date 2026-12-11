import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { LeadStatus, StoredLead } from "@/lib/configurator/types";

import { resolveNotificationConfig } from "./config";
import {
  backoffMinutes,
  enqueueDailyDigest,
  enqueueReminders,
  listOutbox,
  reminderDedupeKey,
} from "./outbox";
import {
  defaultNotificationSettings,
  NOTIFICATION_SETTINGS_COLLECTION,
} from "./store";
import { runNotificationTick } from "./worker";

function lead(
  id: string,
  nextActionAt: string | null,
  status: LeadStatus = "new",
): StoredLead {
  return {
    id,
    createdAt: "2026-12-01T08:00:00.000Z",
    status,
    price: null,
    nextActionAt,
    customer: {
      name: `Клиент ${id}`,
      contact: "+7 999 000-00-00",
      preferredContact: "phone",
      consent: true,
    },
  };
}

describe("outbox helpers", () => {
  it("dedupe key is stable and channel-specific", () => {
    const base = {
      leadId: "l1",
      nextActionAt: "2026-12-05T11:00",
      recipient: "a@example.ru",
      kind: "overdue" as const,
      repeatIndex: 0,
    };
    expect(reminderDedupeKey({ ...base, channel: "email" })).toBe(
      reminderDedupeKey({ ...base, channel: "email" }),
    );
    expect(reminderDedupeKey({ ...base, channel: "email" })).not.toBe(
      reminderDedupeKey({ ...base, channel: "telegram" }),
    );
    expect(reminderDedupeKey({ ...base, channel: "email", repeatIndex: 1 })).not.toBe(
      reminderDedupeKey({ ...base, channel: "email" }),
    );
  });

  it("backoff grows and caps", () => {
    expect(backoffMinutes(0)).toBe(1);
    expect(backoffMinutes(1)).toBe(5);
    expect(backoffMinutes(2)).toBe(15);
    expect(backoffMinutes(9)).toBe(15);
  });
});

describe("enqueueReminders", () => {
  let dir: string;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "formakub-notify-"));
    process.env.FORMAKUB_DATA_DIR = dir;
    process.env.FORMAKUB_STORAGE = "json-file";
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    delete process.env.FORMAKUB_DATA_DIR;
    delete process.env.FORMAKUB_STORAGE;
  });

  const settings = () => ({
    ...defaultNotificationSettings({}),
    global: [{ id: "r1", channel: "email" as const, address: "owner@example.ru" }],
    leadMinutes: 60,
    repeatMinutes: 1_440,
  });

  it("creates one reminder and does not duplicate on repeated tick", async () => {
    const now = new Date("2026-12-05T09:00:00.000Z");
    const config = resolveNotificationConfig({});
    const leads = [lead("l1", "2026-12-05T11:00")];

    const first = await enqueueReminders({ leads, settings: settings(), config, now });
    expect(first.enqueued).toBe(1);

    const second = await enqueueReminders({ leads, settings: settings(), config, now });
    expect(second.enqueued).toBe(0);

    const items = await listOutbox();
    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe("overdue");
    expect(items[0]?.status).toBe("pending");
  });

  it("cancels stale reminder when the deadline moves", async () => {
    const now = new Date("2026-12-05T09:00:00.000Z");
    const config = resolveNotificationConfig({});
    await enqueueReminders({
      leads: [lead("l1", "2026-12-05T11:00")],
      settings: settings(),
      config,
      now,
    });

    const moved = await enqueueReminders({
      leads: [lead("l1", "2026-12-10T11:00")],
      settings: settings(),
      config,
      now,
    });
    expect(moved.cancelled).toBe(1);

    const items = await listOutbox();
    expect(items[0]?.status).toBe("cancelled");
  });

  it("skips terminal statuses", async () => {
    const now = new Date("2026-12-05T09:00:00.000Z");
    const config = resolveNotificationConfig({});
    const result = await enqueueReminders({
      leads: [lead("l1", "2026-12-05T11:00", "completed")],
      settings: settings(),
      config,
      now,
    });
    expect(result.enqueued).toBe(0);
    expect(await listOutbox()).toHaveLength(0);
  });

  it("daily digest is created once per day", async () => {
    const now = new Date("2026-12-05T09:00:00.000Z"); // 12:00 МСК
    const config = resolveNotificationConfig({});
    const leads = [lead("l1", "2026-12-05T20:00")];

    const first = await enqueueDailyDigest({ leads, settings: settings(), config, now });
    expect(first).toBe(1);
    const second = await enqueueDailyDigest({ leads, settings: settings(), config, now });
    expect(second).toBe(0);

    const items = await listOutbox();
    expect(items[0]?.kind).toBe("daily_digest");
  });

  it("worker tick sends (dry-run) and marks simulated", async () => {
    const now = new Date("2026-12-05T09:00:00.000Z");
    const current = { ...settings(), digestHour: 23 };
    writeFileSync(
      path.join(dir, NOTIFICATION_SETTINGS_COLLECTION),
      JSON.stringify([current]),
    );
    writeFileSync(
      path.join(dir, "leads.json"),
      JSON.stringify([lead("l1", "2026-12-05T11:00")]),
    );
    process.env.FORMAKUB_NOTIFY_DRY_RUN = "1";

    const result = await runNotificationTick({
      now,
      deliver: async () => ({ status: "simulated" }),
    });
    expect(result.processed).toBe(1);
    expect(result.simulated).toBe(1);

    const items = await listOutbox();
    expect(items[0]?.status).toBe("simulated");

    const second = await runNotificationTick({
      now,
      deliver: async () => ({ status: "simulated" }),
    });
    expect(second.processed).toBe(0);
    expect(await listOutbox()).toHaveLength(1);
    delete process.env.FORMAKUB_NOTIFY_DRY_RUN;
  });
});
