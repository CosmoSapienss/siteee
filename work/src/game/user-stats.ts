/**
 * SuperHeroDB uStats fallback helpers.
 *
 * Official Power Stats win when they contain a value in the 1..100 range.
 * Missing/zero/out-of-range official values may be filled from the median of
 * valid community ratings. uStats values above 100 are discarded (never
 * clamped), and abbreviated K/M/B values are interpreted as magnitudes.
 */

export type HeroStatKey = "int" | "str" | "spd" | "dur" | "pow" | "com";
export type HeroStats = Record<HeroStatKey, number>;
export type RawStatsRow = Record<string, unknown>;

const SOURCE_KEYS: Record<HeroStatKey, string> = {
  int: "INT",
  str: "STR",
  spd: "SPE",
  dur: "DUR",
  pow: "POW",
  com: "COM",
};

function numericValue(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }
  if (typeof value !== "string") return null;

  // SHDb sometimes renders abbreviated counts with a superscript suffix,
  // e.g. 8ᴷ / 8^K. Treat K/M/B as multipliers, not as the bare number.
  const normalized = value.trim().replace(/[\s^{}]/g, "").replace(/,/g, "");
  const match = normalized.match(/^(\d+(?:\.\d+)?)([KMB])?$/i);
  if (!match) return null;
  const amount = Number(match[1]);
  const multiplier = match[2]?.toUpperCase();
  const factor = multiplier === "K" ? 1_000 : multiplier === "M" ? 1_000_000 : multiplier === "B" ? 1_000_000_000 : 1;
  const result = amount * factor;
  return Number.isFinite(result) ? result : null;
}

/** Returns a usable 1..100 rating, otherwise null. Values >100 are rejected. */
export function validUserRating(value: unknown): number | null {
  const number = numericValue(value);
  if (number === null || number <= 0 || number > 100) return null;
  return number;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const result = sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
  return Math.round(result * 10) / 10;
}

/**
 * Calculates a per-stat median from uStats rows. Each metric is filtered
 * independently, so one user's outlier does not discard their other ratings.
 */
export function aggregateUserStats(rows: RawStatsRow[]): Partial<HeroStats> {
  const result: Partial<HeroStats> = {};
  for (const [key, sourceKey] of Object.entries(SOURCE_KEYS) as [HeroStatKey, string][]) {
    const values = rows
      .map((row) => validUserRating(row[sourceKey] ?? row[sourceKey.toLowerCase()]))
      .filter((value): value is number => value !== null);
    const value = median(values);
    if (value !== null) result[key] = value;
  }
  return result;
}

/**
 * Resolves the six combat stats: official values first, then uStats median.
 * Returns null if any stat remains unknown, allowing the caller to exclude
 * the character rather than inventing a value or silently weakening it.
 */
export function resolvePowerStats(
  official: Partial<Record<HeroStatKey, unknown>>,
  userRows: RawStatsRow[],
): HeroStats | null {
  const fallback = aggregateUserStats(userRows);
  const resolved = {} as HeroStats;

  for (const key of Object.keys(SOURCE_KEYS) as HeroStatKey[]) {
    const officialValue = validUserRating(official[key]);
    const value = officialValue ?? fallback[key];
    if (value === undefined || value === null) return null;
    resolved[key] = value;
  }

  return resolved;
}
