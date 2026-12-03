import { parseHeroTier } from "./tier";

export { aggregateUserStats, resolvePowerStats, validUserRating } from "./user-stats";
export { hasGoldenTier, parseHeroTier } from "./tier";

export type CatalogMode = "marvel" | "dc" | "both";

export function isCatalogMode(value: unknown): value is CatalogMode {
  return value === "marvel" || value === "dc" || value === "both";
}

export const CATALOG_INFO: Record<CatalogMode, { label: string; url: string }> = {
  marvel: { label: "Marvel", url: "https://www.superherodb.com/marvel-comics/70-1/" },
  dc: { label: "DC", url: "https://www.superherodb.com/dc-comics/70-2/" },
  both: { label: "Marvel + DC", url: "https://www.superherodb.com/" },
};

export type RoleId =
  | "captain"
  | "genius"
  | "tank"
  | "support"
  | "berserk"
  | "tactician";

export interface RoleDef {
  id: RoleId;
  title: string;
  hint: string;
}

export const ROLES: RoleDef[] = [
  { id: "captain", title: "Капитан", hint: "ум + бой + скорость" },
  { id: "genius", title: "Гений", hint: "ум" },
  { id: "tank", title: "Танк", hint: "прочность" },
  { id: "support", title: "Саппорт", hint: "скорость + сила дара" },
  { id: "berserk", title: "Берсерк", hint: "мощь + бой" },
  { id: "tactician", title: "Тактик", hint: "ум + бой" },
];

export interface Hero {
  id: string;
  name: string;
  text: string;
  image: string;
  int: number;
  str: number;
  spd: number;
  dur: number;
  pow: number;
  com: number;
  /** SuperHeroDB Power Stats tier; optional for legacy/custom rosters. */
  tier?: number;
}

const BUILTIN: Omit<Hero, "image" | "text">[] = [
  { id: "vesper", name: "Веспер", int: 92, str: 24, spd: 74, dur: 38, pow: 48, com: 86 },
  { id: "granite", name: "Гранит", int: 36, str: 90, spd: 18, dur: 98, pow: 28, com: 62 },
  { id: "ashveil", name: "Пепел", int: 84, str: 30, spd: 40, dur: 55, pow: 70, com: 58 },
  { id: "northline", name: "Север", int: 70, str: 42, spd: 88, dur: 44, pow: 36, com: 74 },
  { id: "tide", name: "Прилив", int: 66, str: 72, spd: 48, dur: 80, pow: 84, com: 50 },
  { id: "mirror", name: "Зеркало", int: 96, str: 22, spd: 52, dur: 46, pow: 60, com: 90 },
  { id: "ember", name: "Маяк", int: 58, str: 64, spd: 80, dur: 50, pow: 76, com: 68 },
  { id: "circuit", name: "Контур", int: 98, str: 18, spd: 34, dur: 42, pow: 88, com: 54 },
  { id: "thorn", name: "Терновник", int: 44, str: 86, spd: 30, dur: 92, pow: 40, com: 78 },
  { id: "hollow", name: "Полое Солнце", int: 78, str: 50, spd: 46, dur: 70, pow: 94, com: 60 },
  { id: "pike", name: "Пика", int: 62, str: 74, spd: 66, dur: 48, pow: 32, com: 96 },
  { id: "gale", name: "Рог Бури", int: 72, str: 58, spd: 94, dur: 36, pow: 82, com: 64 },
];

/** Address of the roster JSON. Swap this string to point at your own file. */
export const HERO_SOURCE = "/roster.json";

/** Separate picture links. A value may be a direct https file or a local path. */
export const PORTRAIT_SOURCE = "/portraits.json";

function localImage(id: string): string {
  return `/heroes/${id}.jpg`;
}

let roster: Hero[] = BUILTIN.map((hero) => ({ ...hero, text: "", image: localImage(hero.id) }));
let byId = new Map(roster.map((hero) => [hero.id, hero]));

export function getHeroes(): Hero[] {
  return roster;
}

export function heroById(id: string | null | undefined): Hero | null {
  if (!id) return null;
  return byId.get(id) ?? null;
}

function safeImage(value: string): boolean {
  if (value.startsWith("/") && !value.startsWith("//")) return true;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function stat(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number)) return 50;
  return Math.max(0, Math.min(100, Math.round(number)));
}

export function parseHeroRoster(data: unknown): Hero[] | null {
  if (!data || typeof data !== "object") return null;
  const rows = (data as { heroes?: unknown }).heroes;
  if (!Array.isArray(rows)) return null;
  const next: Hero[] = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    const id = typeof record.id === "string" ? record.id.trim().slice(0, 40) : "";
    const name = typeof record.name === "string" ? record.name.trim().slice(0, 40) : "";
    const image = typeof record.image === "string" ? record.image.trim() : "";
    const text = typeof record.text === "string" ? record.text.trim().slice(0, 180) : "";
    if (!/^[a-z0-9-]+$/i.test(id) || !name || !safeImage(image)) continue;
    next.push({
      id,
      name,
      text,
      image,
      int: stat(record.int),
      str: stat(record.str),
      spd: stat(record.spd),
      dur: stat(record.dur),
      pow: stat(record.pow),
      com: stat(record.com),
      tier: parseHeroTier(record.tier ?? record.Tier),
    });
  }
  return next.length >= 4 ? next : null;
}

export async function loadHeroSource(): Promise<void> {
  try {
    const response = await fetch(HERO_SOURCE);
    if (!response.ok) return;
    const parsed = parseHeroRoster(await response.json());
    if (!parsed) return;
    roster = parsed;
    byId = new Map(parsed.map((hero) => [hero.id, hero]));
  } catch {
    // Keep the built-in roster when the file is missing or not JSON.
  }
  await loadPortraits();
}

async function loadPortraits(): Promise<void> {
  try {
    const response = await fetch(PORTRAIT_SOURCE);
    if (!response.ok) return;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) return;
    const links = data as Record<string, unknown>;
    roster = roster.map((hero) => {
      const link = links[hero.id];
      if (typeof link !== "string" || !safeImage(link.trim())) return hero;
      return { ...hero, image: link.trim() };
    });
    byId = new Map(roster.map((hero) => [hero.id, hero]));
  } catch {
    // Cards keep the picture from the roster.
  }
}

export function roleScore(hero: Hero, role: RoleId): number {
  switch (role) {
    case "captain":
      return hero.int + hero.com + hero.spd;
    case "genius":
      return hero.int;
    case "tank":
      return hero.dur;
    case "support":
      return hero.spd + hero.pow;
    case "berserk":
      return hero.str + hero.com;
    case "tactician":
      return hero.int + hero.com;
  }
}
