"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

/**
 * Возврат на фактическую предыдущую страницу (история браузера), а не на
 * жёстко заданный раздел. Нужен там, где в карточку можно попасть из разных
 * мест: список проектов, заявки, инспектор расчётов.
 *
 * Если истории нет (прямой переход/новая вкладка), открывается fallback.
 * Обычный href сохраняется: Cmd/Ctrl-клик открывает fallback в новой вкладке.
 */
export function BackLink({
  fallbackHref,
  className,
  children,
}: {
  fallbackHref: string;
  className?: string;
  children: React.ReactNode;
}) {
  const router = useRouter();

  return (
    <Link
      href={fallbackHref}
      className={className}
      onClick={(event) => {
        if (
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        ) {
          return;
        }
        if (typeof window !== "undefined" && window.history.length > 1) {
          event.preventDefault();
          router.back();
        }
      }}
    >
      {children}
    </Link>
  );
}
