import Link from "next/link";

/** Переключатель «Активные / Архив» для вкладок прайса. */
export function PriceArchiveSwitch({
  basePath,
  activeCount,
  archivedCount,
  archived,
}: {
  basePath: string;
  activeCount: number;
  archivedCount: number;
  archived: boolean;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href={basePath}
        className={`chip ${archived ? "" : "chip-copper"}`}
        aria-current={archived ? undefined : "page"}
      >
        Активные · {activeCount}
      </Link>
      <Link
        href={`${basePath}?view=archive`}
        className={`chip ${archived ? "chip-copper" : ""}`}
        aria-current={archived ? "page" : undefined}
      >
        Архив · {archivedCount}
      </Link>
    </div>
  );
}
