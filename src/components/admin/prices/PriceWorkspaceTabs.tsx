import Link from "next/link";

const TABS = [
  { id: "versions", href: "/admin/prices", label: "Цены и публикация" },
  { id: "materials", href: "/admin/prices/materials", label: "Материалы" },
  { id: "hardware", href: "/admin/hardware", label: "Фурнитура и крепёж" },
  { id: "lighting", href: "/admin/lighting", label: "Освещение" },
  { id: "production", href: "/admin/production", label: "Работы и правила" },
] as const;

export function PriceWorkspaceTabs({
  active,
}: {
  active: (typeof TABS)[number]["id"];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {TABS.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          className={`chip ${active === tab.id ? "chip-copper" : ""}`}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
