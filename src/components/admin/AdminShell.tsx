"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import {
  Bell,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  Settings,
  Store,
  Tags,
} from "lucide-react";

import { Logo } from "@/components/ui/Logo";

import { BackLink } from "./BackLink";
import {
  ADMIN_SECTIONS,
  PRIMARY_SECTIONS,
  type AdminSection,
} from "./navigation";

const ICONS: Record<string, React.ComponentType<{ size?: number; strokeWidth?: number }>> = {
  overview: LayoutDashboard,
  leads: Inbox,
  projects: FolderKanban,
  store: Store,
  prices: Tags,
  notifications: Bell,
  system: Settings,
};

const PRICE_PATHS = [
  "/admin/prices",
  "/admin/hardware",
  "/admin/lighting",
  "/admin/production",
  "/admin/modules",
];

const SYSTEM_PATHS = [
  "/admin/system",
  "/admin/versions",
  "/admin/calculations",
  "/admin/diagnostics",
  "/admin/qa",
  "/admin/data-sources",
  "/admin/formulas",
  "/admin/parameters",
  "/admin/catalogs",
  "/admin/rules",
];

function isActive(pathname: string, section: AdminSection): boolean {
  if (section.href === "/admin") return pathname === "/admin";
  const paths =
    section.id === "prices"
      ? PRICE_PATHS
      : section.id === "system"
        ? SYSTEM_PATHS
        : [section.href];
  return paths.some(
    (href) => pathname === href || pathname.startsWith(`${href}/`),
  );
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.add("dark");
    return () => {
      if (!wasDark) root.classList.remove("dark");
    };
  }, []);

  const exact =
    ADMIN_SECTIONS.find(
      (section) =>
        section.href !== "/admin" &&
        (pathname === section.href || pathname.startsWith(`${section.href}/`)),
    ) ?? ADMIN_SECTIONS.find((section) => isActive(pathname, section));
  const current = exact?.title ?? "Администрирование";

  return (
    <div className="min-h-screen bg-cream text-ink">
      <script
        dangerouslySetInnerHTML={{
          __html: 'document.documentElement.classList.add("dark")',
        }}
      />
      <div className="flex min-h-screen">
        <aside className="sticky top-0 hidden h-screen w-[15.5rem] shrink-0 flex-col border-r border-ink/10 bg-cream/80 px-3 py-5 backdrop-blur-xl lg:flex">
          <div className="px-2">
            <Logo href="/admin" />
          </div>
          <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label="Разделы админки">
            {PRIMARY_SECTIONS.map((section) => {
              const Icon = ICONS[section.id];
              const active = isActive(pathname, section);
              return (
                <Link
                  key={section.id}
                  href={section.href}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.82rem] font-semibold transition-colors ${
                    active
                      ? "bg-ink text-cream"
                      : "text-ink/65 hover:bg-ink/5 hover:text-ink"
                  }`}
                  aria-current={active ? "page" : undefined}
                >
                  {Icon ? <Icon size={17} strokeWidth={1.8} /> : null}
                  {section.title}
                </Link>
              );
            })}
          </nav>
          <p className="px-3 text-[0.66rem] leading-relaxed text-ink/35">
            Рабочее пространство владельца. Технические страницы — в
            «Настройках и системе».
          </p>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-ink/10 bg-cream/92 text-ink backdrop-blur-xl">
            <div className="flex h-16 items-center gap-4 px-5 sm:px-8">
              <div className="shrink-0 lg:hidden">
                <Logo href="/admin" />
              </div>
              {pathname !== "/admin" ? (
                <BackLink
                  fallbackHref="/admin"
                  className="rounded-full border border-ink/15 px-3 py-1.5 text-[0.72rem] font-medium text-ink/70 hover:bg-ink/5"
                >
                  ← Назад
                </BackLink>
              ) : null}
              <span className="truncate text-[0.78rem] text-ink/50">{current}</span>
              <Link
                href="/admin/notifications"
                className="ml-auto flex h-9 w-9 items-center justify-center rounded-full border border-ink/10 text-ink/60 transition-colors hover:bg-ink/5 hover:text-ink"
                aria-label="Уведомления"
              >
                <Bell size={17} strokeWidth={1.8} />
              </Link>
            </div>
            <nav
              className="flex gap-1 overflow-x-auto border-t border-ink/8 px-4 py-2 lg:hidden"
              aria-label="Разделы админки"
            >
              {PRIMARY_SECTIONS.map((section) => {
                const active = isActive(pathname, section);
                return (
                  <Link
                    key={section.id}
                    href={section.href}
                    className={`shrink-0 rounded-full px-3 py-1.5 text-[0.72rem] font-semibold ${
                      active ? "bg-ink text-cream" : "text-ink/60"
                    }`}
                  >
                    {section.title}
                  </Link>
                );
              })}
            </nav>
          </header>

          <div className="mx-auto w-full max-w-[96rem] px-5 pb-16 pt-6 sm:px-8">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
