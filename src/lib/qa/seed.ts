/**
 * Seed/PRNG для воспроизводимых стресс-тестов.
 * Один и тот же seed → один и тот же набор конфигураций.
 */

export function normalizeSeed(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return Math.floor(Math.random() * 0x7fffffff);
  }
  return Math.abs(Math.floor(value)) % 0x7fffffff;
}

/** mulberry32 — компактный детерминированный PRNG. */
export function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface QaRandom {
  seed: number;
  next: () => number;
  int: (min: number, max: number) => number;
  pick: <T>(values: readonly T[]) => T;
  chance: (probability: number) => boolean;
}

export function createRandom(seed: number): QaRandom {
  const next = mulberry32(seed);
  const int = (min: number, max: number) => {
    const lo = Math.ceil(min);
    const hi = Math.floor(max);
    if (hi <= lo) return lo;
    return lo + Math.floor(next() * (hi - lo + 1));
  };
  return {
    seed,
    next,
    int,
    pick: <T>(values: readonly T[]): T => values[int(0, values.length - 1)],
    chance: (probability: number) => next() < probability,
  };
}
