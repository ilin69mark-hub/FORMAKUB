export type NotificationChannel = "email" | "telegram" | "whatsapp";

export const NOTIFICATION_CHANNELS: readonly NotificationChannel[] = [
  "email",
  "telegram",
  "whatsapp",
];

export const NOTIFICATION_CHANNEL_LABELS: Record<NotificationChannel, string> = {
  email: "Email",
  telegram: "Telegram",
  whatsapp: "WhatsApp",
};

export interface NotificationRecipient {
  id: string;
  channel: NotificationChannel;
  /** Email, chat_id или телефон (E.164 для WhatsApp). */
  address: string;
  label?: string;
}

/**
 * Заготовка под личные напоминания ответственному. Сейчас выключены и не
 * используются worker-ом: `assignedTo` — свободное имя, а не контакт.
 * Включатся, когда появится словарь контактов исполнителей.
 */
export interface PersonalRecipientRule {
  id: string;
  matchAssignedTo: string;
  channel: NotificationChannel;
  address: string;
  label?: string;
  enabled: boolean;
}

export interface NotificationSettings {
  version: 1;
  enabled: boolean;
  channels: Record<NotificationChannel, boolean>;
  global: NotificationRecipient[];
  personal: PersonalRecipientRule[];
  /** За сколько минут до срока отправлять напоминание. */
  leadMinutes: number;
  /** Повтор просрочки, минут; 0 — не повторять. */
  repeatMinutes: number;
  /** Час московского времени для ежедневной сводки (0–23). */
  digestHour: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type OutboxKind = "due_soon" | "overdue" | "daily_digest" | "test";

export const OUTBOX_KIND_LABELS: Record<OutboxKind, string> = {
  due_soon: "Скоро срок",
  overdue: "Просрочено",
  daily_digest: "Сводка",
  test: "Тест",
};

export type OutboxStatus = "pending" | "sent" | "failed" | "cancelled" | "simulated";

export interface OutboxMessage {
  subject: string;
  text: string;
}

export interface OutboxItem {
  id: string;
  dedupeKey: string;
  leadId?: string;
  leadName?: string;
  channel: NotificationChannel;
  recipient: string;
  kind: OutboxKind;
  scheduledAt: string;
  status: OutboxStatus;
  attempts: number;
  lastError?: string;
  createdAt: string;
  updatedAt: string;
  sentAt?: string;
  nextAttemptAt?: string;
  message: OutboxMessage;
}

export interface ChannelRuntimeStatus {
  channel: NotificationChannel;
  enabled: boolean;
  configured: boolean;
  dryRun: boolean;
  missing: string[];
}

export interface NotificationRuntimeConfig {
  workerEnabled: boolean;
  dryRun: boolean;
  leadMinutes: number;
  repeatMinutes: number;
  publicUrl: string;
  email: {
    enabled: boolean;
    host?: string;
    port: number;
    secure: boolean;
    user?: string;
    password?: string;
    from?: string;
    missing: string[];
  };
  telegram: {
    enabled: boolean;
    botToken?: string;
    missing: string[];
  };
  whatsapp: {
    enabled: boolean;
    provider: "meta" | "twilio";
    token?: string;
    phoneNumberId?: string;
    template?: string;
    templateLang: string;
    twilioFrom?: string;
    accountSid?: string;
    missing: string[];
  };
}
