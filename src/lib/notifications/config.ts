import type {
  ChannelRuntimeStatus,
  NotificationChannel,
  NotificationRuntimeConfig,
  NotificationSettings,
} from "./types";

/**
 * Конфигурация уведомлений только из окружения (NOTIFY-1).
 *
 * Fail-closed по каналу: включённый канал без обязательных переменных не
 * ломает приложение — он помечается как «не настроен», а worker в dry-run
 * пишет simulated-записи вместо внешних вызовов. Секреты наружу (в UI/аудит)
 * не отдаются.
 */

type Env = Record<string, string | undefined>;

function read(env: Env, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function readInt(env: Env, name: string, fallback: number, min: number, max: number): number {
  const raw = read(env, name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function readBool(env: Env, name: string, fallback: boolean): boolean {
  const raw = read(env, name)?.toLowerCase();
  if (raw === undefined) return fallback;
  if (["1", "true", "yes", "on"].includes(raw)) return true;
  if (["0", "false", "no", "off"].includes(raw)) return false;
  return fallback;
}

function splitList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(/[,;\s]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

export function resolveNotificationConfig(env: Env = process.env): NotificationRuntimeConfig {
  const smtpUrl = read(env, "SMTP_URL");
  const smtpHost = read(env, "SMTP_HOST");
  const smtpUser = read(env, "SMTP_USER");
  const smtpPassword = read(env, "SMTP_PASSWORD");
  const smtpFrom = read(env, "EMAIL_FROM");
  const smtpPort = readInt(env, "SMTP_PORT", 465, 1, 65535);
  const smtpSecure = readBool(env, "SMTP_SECURE", smtpPort === 465);

  const emailMissing: string[] = [];
  if (!smtpUrl && !smtpHost) emailMissing.push("SMTP_HOST (или SMTP_URL)");
  if (!smtpUrl && !smtpUser) emailMissing.push("SMTP_USER");
  if (!smtpUrl && !smtpPassword) emailMissing.push("SMTP_PASSWORD");
  if (!smtpFrom) emailMissing.push("EMAIL_FROM");

  const telegramToken = read(env, "TELEGRAM_BOT_TOKEN");
  const telegramMissing: string[] = telegramToken ? [] : ["TELEGRAM_BOT_TOKEN"];

  const whatsappProvider = read(env, "WHATSAPP_PROVIDER")?.toLowerCase() === "twilio"
    ? "twilio"
    : "meta";
  const whatsappToken = read(env, "WHATSAPP_TOKEN");
  const whatsappPhoneNumberId = read(env, "WHATSAPP_PHONE_NUMBER_ID");
  const whatsappTemplate = read(env, "WHATSAPP_TEMPLATE");
  const whatsappTwilioFrom = read(env, "WHATSAPP_FROM");
  const whatsappAccountSid = read(env, "TWILIO_ACCOUNT_SID") ?? read(env, "WHATSAPP_ACCOUNT_SID");
  const whatsappMissing: string[] = [];
  if (!whatsappToken) whatsappMissing.push("WHATSAPP_TOKEN");
  if (whatsappProvider === "meta") {
    if (!whatsappPhoneNumberId) whatsappMissing.push("WHATSAPP_PHONE_NUMBER_ID");
    if (!whatsappTemplate) whatsappMissing.push("WHATSAPP_TEMPLATE");
  } else {
    if (!whatsappTwilioFrom) whatsappMissing.push("WHATSAPP_FROM");
    if (!whatsappAccountSid) whatsappMissing.push("TWILIO_ACCOUNT_SID");
  }

  const emailConfigured = Boolean(
    (smtpUrl || (smtpHost && smtpUser && smtpPassword)) && smtpFrom,
  );

  return {
    workerEnabled: readBool(env, "FORMAKUB_NOTIFY_WORKER", false),
    dryRun: readBool(env, "FORMAKUB_NOTIFY_DRY_RUN", true),
    leadMinutes: readInt(env, "FORMAKUB_NOTIFY_LEAD_MINUTES", 60, 0, 10_080),
    repeatMinutes: readInt(env, "FORMAKUB_NOTIFY_OVERDUE_REPEAT_MINUTES", 1_440, 0, 44_640),
    publicUrl: (read(env, "FORMAKUB_PUBLIC_URL") ?? "http://localhost:3000").replace(/\/+$/, ""),
    email: {
      enabled: emailConfigured,
      ...(smtpHost ? { host: smtpHost } : {}),
      port: smtpPort,
      secure: smtpSecure,
      ...(smtpUser ? { user: smtpUser } : {}),
      ...(smtpPassword ? { password: smtpPassword } : {}),
      ...(smtpFrom ? { from: smtpFrom } : {}),
      missing: emailMissing,
    },
    telegram: {
      enabled: Boolean(telegramToken),
      ...(telegramToken ? { botToken: telegramToken } : {}),
      missing: telegramMissing,
    },
    whatsapp: {
      enabled: Boolean(
        whatsappToken &&
          (whatsappProvider === "twilio"
            ? whatsappTwilioFrom && whatsappAccountSid
            : whatsappPhoneNumberId && whatsappTemplate),
      ),
      provider: whatsappProvider,
      ...(whatsappToken ? { token: whatsappToken } : {}),
      ...(whatsappPhoneNumberId ? { phoneNumberId: whatsappPhoneNumberId } : {}),
      ...(whatsappTemplate ? { template: whatsappTemplate } : {}),
      templateLang: read(env, "WHATSAPP_TEMPLATE_LANG") ?? "ru",
      ...(whatsappTwilioFrom ? { twilioFrom: whatsappTwilioFrom } : {}),
      ...(whatsappAccountSid ? { accountSid: whatsappAccountSid } : {}),
      missing: whatsappMissing,
    },
  };
}

/** Статусы каналов для админки — без секретов. */
export function channelRuntimeStatuses(
  config: NotificationRuntimeConfig,
  settings: NotificationSettings,
): ChannelRuntimeStatus[] {
  return (["email", "telegram", "whatsapp"] as const).map((channel) => {
    const channelConfig = config[channel];
    return {
      channel,
      enabled: settings.channels[channel],
      configured: channelConfig.enabled,
      dryRun: config.dryRun,
      missing: channelConfig.missing,
    };
  });
}

/** Получатели из env — стартовое наполнение глобального списка. */
export function defaultGlobalRecipients(env: Env = process.env) {
  const recipients: Array<{ channel: NotificationChannel; address: string; label: string }> = [];
  for (const address of splitList(read(env, "FORMAKUB_NOTIFY_EMAIL_TO"))) {
    recipients.push({ channel: "email", address, label: "Из FORMAKUB_NOTIFY_EMAIL_TO" });
  }
  for (const address of splitList(read(env, "FORMAKUB_NOTIFY_TELEGRAM_CHAT_ID"))) {
    recipients.push({ channel: "telegram", address, label: "Из FORMAKUB_NOTIFY_TELEGRAM_CHAT_ID" });
  }
  for (const address of splitList(read(env, "FORMAKUB_NOTIFY_WHATSAPP_TO"))) {
    recipients.push({ channel: "whatsapp", address, label: "Из FORMAKUB_NOTIFY_WHATSAPP_TO" });
  }
  return recipients;
}
