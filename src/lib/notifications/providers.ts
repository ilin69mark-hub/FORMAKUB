import nodemailer, { type Transporter } from "nodemailer";

import type { NotificationRuntimeConfig, OutboxItem } from "./types";

export interface DeliveryResult {
  status: "sent" | "simulated" | "failed";
  error?: string;
  providerMessageId?: string;
}

const FETCH_TIMEOUT_MS = 10_000;

let transporterCache:
  | { key: string; transporter: Transporter }
  | null = null;

function smtpKey(config: NotificationRuntimeConfig): string {
  return [
    config.email.host ?? "",
    config.email.port,
    config.email.secure ? "1" : "0",
    config.email.user ?? "",
  ].join("|");
}

function getTransporter(config: NotificationRuntimeConfig): Transporter {
  const key = smtpKey(config);
  if (transporterCache?.key === key) return transporterCache.transporter;

  const transporter =
    config.email.host === undefined && process.env.SMTP_URL
      ? nodemailer.createTransport(process.env.SMTP_URL, {
          connectionTimeout: FETCH_TIMEOUT_MS,
          greetingTimeout: FETCH_TIMEOUT_MS,
          socketTimeout: FETCH_TIMEOUT_MS,
        })
      : nodemailer.createTransport({
          host: config.email.host,
          port: config.email.port,
          secure: config.email.secure,
          auth:
            config.email.user && config.email.password
              ? { user: config.email.user, pass: config.email.password }
              : undefined,
          connectionTimeout: FETCH_TIMEOUT_MS,
          greetingTimeout: FETCH_TIMEOUT_MS,
          socketTimeout: FETCH_TIMEOUT_MS,
        });

  transporterCache = { key, transporter };
  return transporter;
}

async function sendEmail(
  item: OutboxItem,
  config: NotificationRuntimeConfig,
): Promise<DeliveryResult> {
  if (!config.email.enabled) {
    return {
      status: "failed",
      error: `SMTP не настроен: ${config.email.missing.join(", ") || "нет данных"}`,
    };
  }
  const transporter = getTransporter(config);
  const info = await transporter.sendMail({
    from: config.email.from,
    to: item.recipient,
    subject: item.message.subject,
    text: item.message.text,
  });
  return {
    status: "sent",
    ...(info.messageId ? { providerMessageId: info.messageId } : {}),
  };
}

async function sendTelegram(
  item: OutboxItem,
  config: NotificationRuntimeConfig,
): Promise<DeliveryResult> {
  if (!config.telegram.enabled || !config.telegram.botToken) {
    return {
      status: "failed",
      error: `Telegram не настроен: ${config.telegram.missing.join(", ") || "нет токена"}`,
    };
  }
  const response = await fetch(
    `https://api.telegram.org/bot${config.telegram.botToken}/sendMessage`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: item.recipient,
        text: item.message.text,
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  const payload = (await response.json().catch(() => null)) as
    | { ok?: boolean; description?: string; result?: { message_id?: number } }
    | null;
  if (!response.ok || payload?.ok === false) {
    return {
      status: "failed",
      error: payload?.description ?? `Telegram HTTP ${response.status}`,
    };
  }
  return {
    status: "sent",
    ...(payload?.result?.message_id
      ? { providerMessageId: String(payload.result.message_id) }
      : {}),
  };
}

async function sendWhatsAppMeta(
  item: OutboxItem,
  config: NotificationRuntimeConfig,
): Promise<DeliveryResult> {
  if (!config.whatsapp.enabled || !config.whatsapp.token || !config.whatsapp.phoneNumberId) {
    return {
      status: "failed",
      error: `WhatsApp не настроен: ${config.whatsapp.missing.join(", ") || "нет данных"}`,
    };
  }
  const response = await fetch(
    `https://graph.facebook.com/v21.0/${config.whatsapp.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.whatsapp.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        to: item.recipient,
        type: "template",
        template: {
          name: config.whatsapp.template,
          language: { code: config.whatsapp.templateLang },
          components: [
            {
              type: "body",
              parameters: [{ type: "text", text: item.message.text.slice(0, 1024) }],
            },
          ],
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  const payload = (await response.json().catch(() => null)) as
    | { messages?: Array<{ id?: string }>; error?: { message?: string } }
    | null;
  if (!response.ok) {
    return {
      status: "failed",
      error: payload?.error?.message ?? `WhatsApp HTTP ${response.status}`,
    };
  }
  return {
    status: "sent",
    ...(payload?.messages?.[0]?.id
      ? { providerMessageId: payload.messages[0].id }
      : {}),
  };
}

async function sendWhatsAppTwilio(
  item: OutboxItem,
  config: NotificationRuntimeConfig,
): Promise<DeliveryResult> {
  if (
    !config.whatsapp.enabled ||
    !config.whatsapp.token ||
    !config.whatsapp.twilioFrom ||
    !config.whatsapp.accountSid
  ) {
    return {
      status: "failed",
      error: `Twilio WhatsApp не настроен: ${config.whatsapp.missing.join(", ") || "нет данных"}`,
    };
  }
  const body = new URLSearchParams({
    From: `whatsapp:${config.whatsapp.twilioFrom}`,
    To: `whatsapp:${item.recipient}`,
    Body: item.message.text.slice(0, 1600),
  });
  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${config.whatsapp.accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(
          `${config.whatsapp.accountSid}:${config.whatsapp.token}`,
        ).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    },
  );
  const payload = (await response.json().catch(() => null)) as
    | { sid?: string; message?: string }
    | null;
  if (!response.ok) {
    return {
      status: "failed",
      error: payload?.message ?? `Twilio HTTP ${response.status}`,
    };
  }
  return { status: "sent", ...(payload?.sid ? { providerMessageId: payload.sid } : {}) };
}

/**
 * Доставка: dry-run ничего не отправляет; настроенный канал вызывается
 * напрямую; ненастроенный — failed с явной причиной (не бросает исключение).
 */
export async function deliverOutboxItem(
  item: OutboxItem,
  config: NotificationRuntimeConfig,
): Promise<DeliveryResult> {
  if (config.dryRun) return { status: "simulated" };
  try {
    switch (item.channel) {
      case "email":
        return await sendEmail(item, config);
      case "telegram":
        return await sendTelegram(item, config);
      case "whatsapp":
        return config.whatsapp.provider === "twilio"
          ? await sendWhatsAppTwilio(item, config)
          : await sendWhatsAppMeta(item, config);
    }
  } catch (error) {
    return {
      status: "failed",
      error: error instanceof Error ? error.message : String(error),
    };
  }
}
