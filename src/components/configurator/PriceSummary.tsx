import { AlertCircle, Check } from "lucide-react";
import type { PriceBreakdown } from "@/lib/configurator/types";
import { formatRange, formatRub } from "@/lib/configurator/display";

export function PriceSummary({
  price,
  compact = false,
  dark = false,
  delta,
  error = null,
}: {
  price: PriceBreakdown | null;
  compact?: boolean;
  dark?: boolean;
  /** Изменение цены к предыдущему значению, ₽. */
  delta?: number | null;
  /** Ошибка расчётного endpoint — показывается вместо бесконечного «загружается…». */
  error?: string | null;
}) {
  if (!price) {
    return (
      <div className={dark ? "text-cream/55" : "text-ink/52"}>
        <div className="text-[0.64rem] font-bold uppercase tracking-[0.18em]">
          Ориентировочно
        </div>
        {error ? (
          <div className="mt-1 text-[0.8rem] leading-relaxed text-amber-800">
            Не удалось рассчитать стоимость. Обновите страницу.
          </div>
        ) : (
          <div className="mt-1 text-[0.9rem]">Расчёт загружается…</div>
        )}
      </div>
    );
  }

  const textMuted = dark ? "text-cream/55" : "text-ink/52";
  const textStrong = dark ? "text-cream" : "text-ink";

  if (compact) {
    return (
      <div>
        <div className={`text-[0.64rem] font-bold uppercase tracking-[0.18em] ${textMuted}`}>
          Ориентировочно
        </div>
        <div className={`mt-1 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 ${textStrong}`}>
          <span className="font-display text-[1.9rem] leading-none">
            {formatRub(price.total)}
          </span>
          {price.discount > 0 && (
            <span className="text-[0.68rem] text-copper-bright">
              −{formatRub(price.discount)}
            </span>
          )}
        </div>
        <div className={`mt-2 text-[0.64rem] leading-relaxed ${textMuted}`}>
          Диапазон {formatRange(price.total)} · не оферта
        </div>
      </div>
    );
  }

  return (
    <div className="min-w-0">
      <div className="flex items-center gap-1.5">
        <span
          className={`text-[0.55rem] font-bold uppercase tracking-[0.14em] ${textMuted}`}
        >
          Предварительная стоимость
        </span>
      </div>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          className={`whitespace-nowrap font-display text-[1.05rem] leading-none tabular-nums ${textStrong}`}
        >
          {formatRub(price.total)}
        </span>
        {price.discount > 0 && (
          <span className="text-[0.6rem] font-semibold text-copper-bright">
            −{formatRub(price.discount)}
          </span>
        )}
        {delta !== null && delta !== undefined && (
          <span
            className={`whitespace-nowrap rounded-full px-1.5 py-0.5 text-[0.56rem] font-bold ${
              delta > 0
                ? "bg-amber-500/15 text-amber-900"
                : "bg-emerald-600/12 text-emerald-900"
            }`}
          >
            {delta > 0 ? "+" : "−"}
            {formatRub(Math.abs(delta))}
          </span>
        )}
      </div>

      {price.discount > 0 && (
        <div className="mt-1 flex items-center gap-1 text-[0.58rem] text-emerald-700">
          <Check size={11} />
          Промокод {price.promo?.code} −{formatRub(price.discount)}
        </div>
      )}

      {price.promo && !price.promo.valid && (
        <div className="mt-1 flex items-start gap-1.5 text-[0.58rem] leading-relaxed text-amber-800">
          <AlertCircle size={11} className="mt-0.5 shrink-0" />
          <span>{price.promo.reason}</span>
        </div>
      )}

    </div>
  );
}
