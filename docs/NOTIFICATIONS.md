# Уведомления и напоминания (NOTIFY-1)

## Что есть в админке

- Раздел **13 / Уведомления** — `/admin/notifications`:
  - просроченные действия, «сегодня», ближайшие 7 дней;
  - настройки каналов, получателей и таймингов;
  - журнал последних отправок с повтором для ошибок.
- Блок на дашборде «Просроченные и ближайшие действия».
- Фильтры в `/admin/leads`: `?action=overdue`, `?action=today`.
- Счётчик просрочек в алертах дашборда и на карточке раздела.

## Как считается срок

`StoredLead.nextActionAt` хранится как «наивное» московское время:

- `YYYY-MM-DD` — 09:00 Europe/Moscow;
- `YYYY-MM-DDTHH:mm` (или с секундами) — это время Europe/Moscow;
- ISO с `Z`/`±hh:mm` — абсолютный момент.

Разбор не зависит от TZ процесса (`src/lib/notifications/schedule.ts`).
В контейнере выставлен `TZ=Europe/Moscow`, чтобы `formatDateTime` совпадал.

Заявки в статусах `completed`, `lost`, `spam` в напоминания не попадают.

## Worker и outbox

- Worker включается `FORMAKUB_NOTIFY_WORKER=1` (по умолчанию выключен).
- Тик раз в 60 секунд (`FORMAKUB_NOTIFY_INTERVAL_MS`).
- Напоминание за `FORMAKUB_NOTIFY_LEAD_MINUTES` (60) минут до срока.
- Просрочка повторяется раз в `FORMAKUB_NOTIFY_OVERDUE_REPEAT_MINUTES` (1440)
  минут; `0` — без повторов.
- Ежедневная сводка после `digestHour` (по умолчанию 09:00 МСК).
- Outbox: `notification-outbox.json` (или SQLite-коллекция), статусы
  `pending | sent | simulated | failed | cancelled`, 3 попытки с backoff
  1/5/15 минут. Дедупликация по `leadId + nextActionAt + channel + recipient + kind`.
- При переносе срока или закрытии заявки устаревшие `pending` отменяются.

## Dry-run

`FORMAKUB_NOTIFY_DRY_RUN=1` (по умолчанию) — сообщения формируются и пишутся
в outbox со статусом `simulated`, внешние вызовы не выполняются. Выключение:
`FORMAKUB_NOTIFY_DRY_RUN=0` (только после настройки канала).

Текущее локальное состояние: worker включён (`FORMAKUB_NOTIFY_WORKER=1` в
`.env`), dry-run остаётся включённым. В получателях стоит заглушка
`owner@example.invalid` — замените её на реальный адрес перед боевой отправкой.

## SMTP

Дискретные переменные:

```dotenv
SMTP_HOST=smtp.yandex.ru
SMTP_PORT=465
SMTP_SECURE=1          # 465 implicit TLS; 587 STARTTLS
SMTP_USER=robot@example.ru
SMTP_PASSWORD=app-password
EMAIL_FROM=FORMAKUB <robot@example.ru>
FORMAKUB_NOTIFY_EMAIL_TO=owner@example.ru
```

Альтернатива — `SMTP_URL=smtps://user:pass@host:465` (пароль URL-энкодить).
Получатели также добавляются в UI раздела «Уведомления».

Требуется `nodemailer` (уже в зависимостях) и пересборка Docker-образа.

## Telegram

1. Создать бота у `@BotFather`, получить `TELEGRAM_BOT_TOKEN`.
2. Добавить бота в общий чат, узнать `chat_id` (например, через
   `https://api.telegram.org/bot<token>/getUpdates`).
3. Задать `TELEGRAM_BOT_TOKEN` и `FORMAKUB_NOTIFY_TELEGRAM_CHAT_ID`
   (или добавить chat_id в UI).

## WhatsApp

### Meta Cloud API (по умолчанию)

```dotenv
WHATSAPP_PROVIDER=meta
WHATSAPP_TOKEN=...
WHATSAPP_PHONE_NUMBER_ID=...
WHATSAPP_TEMPLATE=lead_reminder
WHATSAPP_TEMPLATE_LANG=ru
```

Ограничения Meta: нужен Business-аккаунт, шаблон должен быть одобрен, у
получателя — opt-in. Вне 24-часового окна свободный текст запрещён, поэтому
отправляется шаблон с одной body-переменной (текст сообщения).

### Twilio (альтернатива)

```dotenv
WHATSAPP_PROVIDER=twilio
WHATSAPP_TOKEN=<auth token>
TWILIO_ACCOUNT_SID=...
WHATSAPP_FROM=+1...
```

## Личные получатели

Схема `settings.personal` уже хранится и редактируется в API, но worker её не
использует: `assignedTo` — свободное имя, а не контакт. Включим после появления
словаря контактов исполнителей; менять формат данных не потребуется.

## Проверка

```bash
npx vitest run src/lib/notifications
npx tsc --noEmit
npx eslint src/lib/notifications src/app/admin/notifications src/app/api/admin/notifications
npm run build
```
