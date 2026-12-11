/**
 * Структура навигации Calculation Admin (ТЗ §7.1, CA-T-501).
 *
 * Только метаданные разделов: не данные и не бизнес-логика. `group`
 * задаёт логическую группу боковой навигации; `href` — существующий
 * маршрут. Новый раздел не создаёт второй источник данных.
 */

export interface AdminSection {
  /** Стабильный идентификатор раздела. */
  id: string;
  /** Номер раздела ТЗ: 00–10 (+ подразделы). */
  index: string;
  title: string;
  /** Логическая группа навигации. */
  group: string;
  /** Сегмент маршрута; пустая строка — `/admin`. */
  slug: string;
  href: string;
  description: string;
  /** Задача плана, в которой раздел получил функциональность. */
  nextTask: string;
}
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    id: "overview",
    index: "00",
    title: "Обзор",
    group: "A. Работа",
    slug: "",
    href: "/admin",
    description: "Сводное состояние расчётной системы и переходы в разделы.",
    nextTask: "CA-T-501",
  },
  {
    id: "parameters",
    index: "01",
    title: "Геометрия и параметры",
    group: "D. Материалы и характеристики",
    slug: "parameters",
    href: "/admin/parameters",
    description: "Геометрические константы, лимиты и параметры расчёта.",
    nextTask: "CA-T-502",
  },
  {
    id: "catalogs",
    index: "02",
    title: "Каталоги составляющих",
    group: "C. Каталоги",
    slug: "catalogs",
    href: "/admin/catalogs",
    description: "Материалы, фасады, столешницы, цоколь и другие справочники.",
    nextTask: "CA-T-503",
  },
  {
    id: "materials",
    index: "02B",
    title: "Материалы",
    group: "D. Материалы и характеристики",
    slug: "materials",
    href: "/admin/prices/materials",
    description: "Цены всех декоров и вариантов материалов.",
    nextTask: "CALC-ADMIN-MATERIALS",
  },
  {
    id: "modules",
    index: "03",
    title: "Модули и правила",
    group: "C. Модули и правила",
    slug: "modules",
    href: "/admin/modules",
    description: "Пресеты, управляемый состав кухни и конфигурация шкафа.",
    nextTask: "CA-T-503",
  },
  {
    id: "hardware",
    index: "04",
    title: "Фурнитура и крепёж",
    group: "C. Каталоги",
    slug: "hardware",
    href: "/admin/hardware",
    description: "Цены ручек, петель, ящиков, опор и крепежа.",
    nextTask: "CA-T-503",
  },
  {
    id: "production",
    index: "04B",
    title: "Работы и правила",
    group: "D. Материалы и характеристики",
    slug: "production",
    href: "/admin/production",
    description:
      "Производственные работы, операции по столешницам, правила и состав модулей.",
    nextTask: "P-V2-ADMIN",
  },
  {
    id: "lighting",
    index: "05",
    title: "Освещение",
    group: "C. Каталоги",
    slug: "lighting",
    href: "/admin/lighting",
    description: "Ленты, профили, рассеиватели, блоки питания и допуски.",
    nextTask: "CA-T-503",
  },
  {
    id: "rules",
    index: "06A",
    title: "Правила комплектации",
    group: "E. Правила комплектации",
    slug: "rules",
    href: "/admin/rules",
    description: "Управляемые нормы, draft-редакции и снимки правил.",
    nextTask: "CA-T-613",
  },
  {
    id: "prices",
    index: "06",
    title: "Цены",
    group: "B. Экономика",
    slug: "prices",
    href: "/admin/prices",
    description: "Версии прайса, diff, комментарий и публикация.",
    nextTask: "CA-T-504",
  },
  {
    id: "dataSources",
    index: "06B",
    title: "Источники данных",
    group: "G. Источники данных",
    slug: "data-sources",
    href: "/admin/data-sources",
    description: "Происхождение параметров, норм и цен; подтверждённые и предварительные значения.",
    nextTask: "CALC-ADMIN-DATA-SOURCES",
  },
  {
    id: "calculations",
    index: "07A",
    title: "Инспектор расчётов",
    group: "H. Calculation Inspector",
    slug: "calculations",
    href: "/admin/calculations",
    description: "Сохранённые расчёты: модули, строки стоимости, правила и версии.",
    nextTask: "CALC-ADMIN-INSPECTOR",
  },
  {
    id: "formulas",
    index: "07",
    title: "Формулы и алгоритмы",
    group: "H. Calculation Inspector",
    slug: "formulas",
    href: "/admin/formulas",
    description: "Read-only реестр формул и карта зависимостей.",
    nextTask: "CA-T-507",
  },
  {
    id: "projects",
    index: "08",
    title: "Проекты",
    group: "A. Работа",
    slug: "projects",
    href: "/admin/projects",
    description: "Сохранённые проекты, пересчёт и история стоимости.",
    nextTask: "CA-T-505",
  },
  {
    id: "versions",
    index: "09",
    title: "Публикации",
    group: "D. История",
    slug: "versions",
    href: "/admin/versions",
    description: "Версии прайса, правил, изменения и журнал административных действий.",
    nextTask: "CA-T-508",
  },
  {
    id: "diagnostics",
    index: "10",
    title: "Контроль и диагностика",
    group: "K. Диагностика",
    slug: "diagnostics",
    href: "/admin/diagnostics",
    description: "Валидация, проверка зависимостей и отчёты диагностики.",
    nextTask: "CA-T-506",
  },
  {
    id: "qa",
    index: "10B",
    title: "Геометрическое QA",
    group: "K. Диагностика",
    slug: "qa",
    href: "/admin/qa",
    description:
      "Автоматические проверки геометрии кухни: модули, сочетания, stress и визуальные сценарии.",
    nextTask: "GEOMETRY-QA-1",
  },
  {
    id: "notifications",
    index: "13",
    title: "Уведомления",
    group: "A. Работа",
    slug: "notifications",
    href: "/admin/notifications",
    description:
      "Просроченные действия и напоминания по заявкам, внешние каналы и журнал отправок.",
    nextTask: "NOTIFY-1",
  },
  {
    id: "leads",
    index: "11",
    title: "Заявки",
    group: "A. Работа",
    slug: "leads",
    href: "/admin/leads",
    description:
      "Заявки клиентов: контакты, тип мебели, стоимость и переход к связанному проекту.",
    nextTask: "CA-GL-25",
  },
  {
    id: "store",
    index: "14",
    title: "Магазин",
    group: "A. Работа",
    slug: "store",
    href: "/admin/store",
    description:
      "Витрина, товары и заказы: оплата отмечается вручную, доставка согласуется с менеджером.",
    nextTask: "STORE-1",
  },
  {
    id: "system",
    index: "12",
    title: "Настройки и система",
    group: "E. Система",
    slug: "system",
    href: "/admin/system",
    description:
      "Состояние приложения, тревоги, диагностика, QA и инженерные справочники.",
    nextTask: "P-0108",
  },
] as const;

/**
 * Владелец видит только 7 разделов. Остальные страницы остаются рабочими,
 * но доступны как вкладки/ссылки внутри «Цен», «Модулей», «Проектов» и
 * «Системы» — чтобы не засорять навигацию.
 */
const PRIMARY_SECTION_IDS = [
  "overview",
  "leads",
  "projects",
  "store",
  "prices",
  "notifications",
  "system",
] as const;

export const PRIMARY_SECTIONS: readonly AdminSection[] =
  PRIMARY_SECTION_IDS.map((id) => ADMIN_SECTIONS.find((section) => section.id === id)).filter(
    (section): section is AdminSection => Boolean(section),
  );

const BY_SLUG = new Map(
  ADMIN_SECTIONS.map((section) => [section.slug, section] as const),
);

export type AdminSectionId = (typeof ADMIN_SECTIONS)[number]["id"];

/** Раздел по сегменту маршрута; `undefined` — `/admin` (00). */
export function findSectionBySlug(
  slug: string | undefined,
): AdminSection | undefined {
  return BY_SLUG.get(slug ?? "");
}

export interface AdminSectionGroup {
  label: string;
  sections: readonly AdminSection[];
}

/** Группы в порядке появления разделов. */
export function groupSections(
  sections: readonly AdminSection[],
): AdminSectionGroup[] {
  const groups: AdminSectionGroup[] = [];
  for (const section of sections) {
    const current = groups[groups.length - 1];
    if (current && current.label === section.group) {
      groups[groups.length - 1] = {
        label: current.label,
        sections: [...current.sections, section],
      };
    } else {
      groups.push({ label: section.group, sections: [section] });
    }
  }
  return groups;
}
