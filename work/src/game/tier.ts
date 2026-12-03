/** Accepts numeric tiers and labels such as "7+" from exported rosters. */
export function parseHeroTier(value: unknown): number | undefined {
  if (typeof value !== "number" && typeof value !== "string") return undefined;
  const match = String(value).trim().match(/^(\d+(?:\.\d+)?)\s*\+?$/);
  if (!match) return undefined;
  const tier = Number(match[1]);
  return Number.isFinite(tier) ? tier : undefined;
}

/** Tier 7 and above receive the special gold hover treatment in the draft. */
export function hasGoldenTier(tier: number | undefined): boolean {
  return typeof tier === "number" && Number.isFinite(tier) && tier >= 7;
}

