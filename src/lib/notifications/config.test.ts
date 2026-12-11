import { describe, expect, it } from "vitest";

import {
  channelRuntimeStatuses,
  defaultGlobalRecipients,
  resolveNotificationConfig,
} from "./config";
import { defaultNotificationSettings } from "./store";

describe("resolveNotificationConfig", () => {
  it("defaults to dry-run and worker off", () => {
    const config = resolveNotificationConfig({});
    expect(config.dryRun).toBe(true);
    expect(config.workerEnabled).toBe(false);
    expect(config.leadMinutes).toBe(60);
    expect(config.repeatMinutes).toBe(1_440);
    expect(config.email.enabled).toBe(false);
    expect(config.telegram.enabled).toBe(false);
    expect(config.whatsapp.enabled).toBe(false);
    expect(config.publicUrl).toBe("http://localhost:3000");
  });

  it("enables SMTP email when all required vars exist", () => {
    const config = resolveNotificationConfig({
      SMTP_HOST: "smtp.example.ru",
      SMTP_PORT: "465",
      SMTP_USER: "robot@example.ru",
      SMTP_PASSWORD: "secret",
      EMAIL_FROM: "FORMAKUB <robot@example.ru>",
    });
    expect(config.email.enabled).toBe(true);
    expect(config.email.missing).toEqual([]);
    expect(config.email.secure).toBe(true);
  });

  it("keeps channel disabled and lists missing vars", () => {
    const config = resolveNotificationConfig({ SMTP_HOST: "smtp.example.ru" });
    expect(config.email.enabled).toBe(false);
    expect(config.email.missing).toContain("SMTP_USER");
    expect(config.email.missing).toContain("SMTP_PASSWORD");
    expect(config.email.missing).toContain("EMAIL_FROM");
  });

  it("parses explicit flags and clamps values", () => {
    const config = resolveNotificationConfig({
      FORMAKUB_NOTIFY_WORKER: "true",
      FORMAKUB_NOTIFY_DRY_RUN: "0",
      FORMAKUB_NOTIFY_LEAD_MINUTES: "999999",
      FORMAKUB_NOTIFY_OVERDUE_REPEAT_MINUTES: "0",
    });
    expect(config.workerEnabled).toBe(true);
    expect(config.dryRun).toBe(false);
    expect(config.leadMinutes).toBe(10_080);
    expect(config.repeatMinutes).toBe(0);
  });

  it("Telegram and WhatsApp enable on their tokens", () => {
    const config = resolveNotificationConfig({
      TELEGRAM_BOT_TOKEN: "token",
      WHATSAPP_TOKEN: "wa",
      WHATSAPP_PHONE_NUMBER_ID: "123",
      WHATSAPP_TEMPLATE: "lead_reminder",
    });
    expect(config.telegram.enabled).toBe(true);
    expect(config.whatsapp.enabled).toBe(true);
    expect(config.whatsapp.provider).toBe("meta");
  });

  it("Twilio WhatsApp requires account SID", () => {
    const config = resolveNotificationConfig({
      WHATSAPP_PROVIDER: "twilio",
      WHATSAPP_TOKEN: "token",
      WHATSAPP_FROM: "+15550000000",
    });
    expect(config.whatsapp.enabled).toBe(false);
    expect(config.whatsapp.missing).toContain("TWILIO_ACCOUNT_SID");
  });
});

describe("channelRuntimeStatuses", () => {
  it("reflects settings toggles and dry-run", () => {
    const settings = defaultNotificationSettings({});
    settings.channels.telegram = false;
    const config = resolveNotificationConfig({ TELEGRAM_BOT_TOKEN: "token" });
    const statuses = channelRuntimeStatuses(config, settings);
    expect(statuses.find((item) => item.channel === "telegram")).toMatchObject({
      enabled: false,
      configured: true,
      dryRun: true,
    });
    expect(statuses.find((item) => item.channel === "email")).toMatchObject({
      configured: false,
      dryRun: true,
    });
  });
});

describe("defaultGlobalRecipients", () => {
  it("parses comma/space separated env lists", () => {
    const recipients = defaultGlobalRecipients({
      FORMAKUB_NOTIFY_EMAIL_TO: "a@example.ru, b@example.ru",
      FORMAKUB_NOTIFY_TELEGRAM_CHAT_ID: "123 456",
    });
    expect(recipients).toHaveLength(4);
    expect(recipients.map((item) => item.channel)).toEqual([
      "email",
      "email",
      "telegram",
      "telegram",
    ]);
  });
});
