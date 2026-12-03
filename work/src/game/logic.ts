import { getHeroes, ROLES, roleScore, type CatalogMode, type RoleId } from "./heroes";

export const MAX_PLAYERS = 10;
export const ROLE_MS = 60_000;
export const STRIKE_MS = 5_000;
export const CLASH_MS = STRIKE_MS + 1_200;
export const RESULT_MS = 3200;
export const WINNER_MS = 9000;

export interface Player {
  id: string;
  name: string;
  bot: boolean;
  customName: boolean;
  team: (string | null)[];
}

export interface Match {
  id: string;
  a: string | null;
  b: string | null;
  aFrom: string | null;
  bFrom: string | null;
  winner: string | null;
}

export interface RoundScore {
  role: RoleId;
  winner: "a" | "b" | "tie";
}

export interface BattleView {
  matchId: string;
  aId: string;
  bId: string;
  /** 0–5 is the live clash. 6 is the match result hold. */
  roleIndex: number;
  rounds: RoundScore[];
  pointsA: number;
  pointsB: number;
  matchWinner: string;
  advanceAt: number;
}

export interface DraftView {
  roleIndex: number;
  offers: Record<string, string[]>;
  deadline: number;
}

export type Phase = "lobby" | "draft" | "battle" | "winner";

export interface GameState {
  hostId: string;
  catalog: CatalogMode;
  phase: Phase;
  players: Player[];
  kicked: string[];
  rounds: Match[][];
  battle: BattleView | null;
  draft: DraftView | null;
  winnerId: string | null;
  winnerAt: number | null;
  seq: number;
}

export type Intent =
  | { type: "pick"; heroId: string }
  | { type: "start" }
  | { type: "kick"; playerId: string }
  | { type: "rename"; playerId: string; name: string }
  | { type: "add-bot" }
  | { type: "remove-bot"; playerId: string }
  | { type: "reset" };

export function emptyTeam(): (string | null)[] {
  return [null, null, null, null, null, null];
}

export function createInitial(
  hostId: string,
  name: string,
  withBots: boolean,
  catalog: CatalogMode = "marvel",
): GameState {
  const players: Player[] = [
    { id: hostId, name, bot: false, customName: true, team: emptyTeam() },
  ];
  if (withBots) {
    for (let i = 1; i <= 3; i += 1) players.push(makeBot(i));
  }
  return {
    hostId,
    catalog,
    phase: "lobby",
    players,
    kicked: [],
    rounds: [],
    battle: null,
    draft: null,
    winnerId: null,
    winnerAt: null,
    seq: 1,
  };
}

const BOT_NAMES = ["Север", "Искра", "Клык", "Мох", "Ртуть", "Глина", "Шов"];

export function makeBot(n: number): Player {
  return {
    id: `bot${n}${Math.random().toString(36).slice(2, 6)}`,
    name: `Бот ${BOT_NAMES[(n - 1) % BOT_NAMES.length]}`,
    bot: true,
    customName: true,
    team: emptyTeam(),
  };
}

export function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p *= 2;
  return Math.max(2, p);
}

let matchSerial = 0;
function matchId(): string {
  matchSerial += 1;
  return `m${matchSerial}`;
}

/** Single-elimination. Byes are real matches that already have a winner, so the next round fills in. */
export function buildBracket(ids: string[]): Match[][] {
  if (ids.length < 2) return [];
  const target = nextPow2(ids.length);
  const byeCount = target - ids.length;
  const autoPlayers = ids.slice(0, byeCount);
  const fighters = ids.slice(byeCount);
  const first: Match[] = [];

  for (let i = 0; i < fighters.length; i += 2) {
    first.push({
      id: matchId(),
      a: fighters[i] ?? null,
      b: fighters[i + 1] ?? null,
      aFrom: null,
      bFrom: null,
      winner: null,
    });
  }
  for (const id of autoPlayers) {
    first.push({
      id: matchId(),
      a: id,
      b: null,
      aFrom: null,
      bFrom: null,
      winner: id,
    });
  }

  const rounds: Match[][] = [first];
  let sources = first.map((m) => m.id);
  while (sources.length > 1) {
    const round: Match[] = [];
    const next: string[] = [];
    for (let i = 0; i < sources.length; i += 2) {
      const id = matchId();
      round.push({
        id,
        a: null,
        b: null,
        aFrom: sources[i] ?? null,
        bFrom: sources[i + 1] ?? null,
        winner: null,
      });
      next.push(id);
    }
    rounds.push(round);
    sources = next;
  }
  return resolveByes(rounds);
}

export function resolveByes(rounds: Match[][]): Match[][] {
  let current = rounds.map((round) => round.map((m) => ({ ...m })));
  for (let guard = 0; guard < 24; guard += 1) {
    const won = new Map<string, string>();
    current = current.map((round) =>
      round.map((m) => {
        let next = m;
        if (!next.winner && next.a && !next.b && !next.bFrom) next = { ...next, winner: next.a };
        if (!next.winner && next.b && !next.a && !next.aFrom) next = { ...next, winner: next.b };
        if (next.winner) won.set(next.id, next.winner);
        return next;
      }),
    );
    let changed = false;
    current = current.map((round) =>
      round.map((m) => {
        const fromA = m.aFrom ? won.get(m.aFrom) : undefined;
        const fromB = m.bFrom ? won.get(m.bFrom) : undefined;
        let next = m;
        if (fromA && next.a !== fromA) {
          next = { ...next, a: fromA };
          changed = true;
        }
        if (fromB && next.b !== fromB) {
          next = { ...next, b: fromB };
          changed = true;
        }
        return next;
      }),
    );
    if (!changed) return current;
  }
  return current;
}

export function isBye(match: Match): boolean {
  return !match.b && !match.bFrom;
}

export function visibleRounds(rounds: Match[][]): Match[][] {
  return rounds
    .map((round) => round.filter((match) => !isBye(match)))
    .filter((round) => round.length > 0);
}

export function nextPlayable(rounds: Match[][]): Match | null {
  for (const round of rounds) {
    for (const match of round) {
      if (!match.winner && match.a && match.b) return match;
    }
  }
  return null;
}

export function championOf(rounds: Match[][]): string | null {
  const last = rounds[rounds.length - 1]?.[0];
  return last?.winner ?? null;
}

function shuffle<T>(list: T[], rng: () => number): T[] {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function dealOffers(players: Player[], rng: () => number): Record<string, string[]> {
  const offers: Record<string, string[]> = {};
  for (const player of players) {
    if (player.bot) continue;
    const used = new Set(player.team.filter((id): id is string => Boolean(id)));
    const pool = shuffle(
      getHeroes().filter((hero) => !used.has(hero.id)),
      rng,
    );
    offers[player.id] = pool.slice(0, 4).map((hero) => hero.id);
  }
  return offers;
}

function fillBots(players: Player[], rng: () => number): Player[] {
  return players.map((player) => {
    if (!player.bot) return { ...player, team: emptyTeam() };
    const pool = shuffle(getHeroes(), rng);
    return { ...player, team: pool.slice(0, ROLES.length).map((hero) => hero.id) };
  });
}

function autoFillHumans(
  players: Player[],
  offers: Record<string, string[]>,
  roleIndex: number,
): Player[] {
  return players.map((player) => {
    if (player.bot || player.team[roleIndex]) return player;
    const pick = offers[player.id]?.[0] ?? null;
    if (!pick) return player;
    const team = [...player.team];
    team[roleIndex] = pick;
    return { ...player, team };
  });
}

function compareTeams(aTeam: (string | null)[], bTeam: (string | null)[]): {
  rounds: RoundScore[];
  pointsA: number;
  pointsB: number;
  winner: "a" | "b";
} {
  const rounds: RoundScore[] = [];
  let pointsA = 0;
  let pointsB = 0;
  let rawA = 0;
  let rawB = 0;
  ROLES.forEach((role, index) => {
    const ha = getHeroes().find((h) => h.id === aTeam[index]);
    const hb = getHeroes().find((h) => h.id === bTeam[index]);
    const sa = ha ? roleScore(ha, role.id) : 0;
    const sb = hb ? roleScore(hb, role.id) : 0;
    rawA += sa;
    rawB += sb;
    let winner: RoundScore["winner"] = "tie";
    if (sa > sb) {
      winner = "a";
      pointsA += 1;
    } else if (sb > sa) {
      winner = "b";
      pointsB += 1;
    }
    rounds.push({ role: role.id, winner });
  });
  if (pointsA !== pointsB) {
    return { rounds, pointsA, pointsB, winner: pointsA > pointsB ? "a" : "b" };
  }
  return {
    rounds,
    pointsA,
    pointsB,
    winner: rawA >= rawB ? "a" : "b",
  };
}

export function makeBattle(match: Match, players: Player[], now: number): BattleView | null {
  if (!match.a || !match.b) return null;
  const a = players.find((p) => p.id === match.a);
  const b = players.find((p) => p.id === match.b);
  if (!a || !b) return null;
  const judged = compareTeams(a.team, b.team);
  return {
    matchId: match.id,
    aId: a.id,
    bId: b.id,
    roleIndex: 0,
    rounds: judged.rounds,
    pointsA: judged.pointsA,
    pointsB: judged.pointsB,
    matchWinner: judged.winner === "a" ? a.id : b.id,
    advanceAt: now + CLASH_MS,
  };
}

function cleared(state: GameState): GameState {
  return {
    ...state,
    phase: "lobby",
    players: state.players.map((p) => ({ ...p, team: emptyTeam() })),
    rounds: [],
    battle: null,
    draft: null,
    winnerId: null,
    winnerAt: null,
  };
}

function openBattle(state: GameState, now: number): GameState {
  const match = nextPlayable(state.rounds);
  if (!match) {
    return {
      ...state,
      phase: "winner",
      winnerId: championOf(state.rounds),
      winnerAt: now + WINNER_MS,
      battle: null,
      draft: null,
    };
  }
  const battle = makeBattle(match, state.players, now);
  if (!battle) {
    return {
      ...state,
      phase: "winner",
      winnerId: championOf(state.rounds),
      winnerAt: now + WINNER_MS,
      battle: null,
    };
  }
  return { ...state, phase: "battle", battle, draft: null, winnerId: null, winnerAt: null };
}

function commitBattle(state: GameState, now: number): GameState {
  const battle = state.battle;
  if (!battle) return openBattle(state, now);
  const rounds = resolveByes(
    state.rounds.map((round) =>
      round.map((match) => {
        let next = match.id === battle.matchId ? { ...match, winner: battle.matchWinner } : match;
        if (next.aFrom === battle.matchId && !next.a) next = { ...next, a: battle.matchWinner };
        if (next.bFrom === battle.matchId && !next.b) next = { ...next, b: battle.matchWinner };
        return next;
      }),
    ),
  );
  return openBattle({ ...state, rounds, battle: null }, now);
}

export function tick(state: GameState, now: number): GameState | null {
  if (state.phase === "draft" && state.draft) {
    const humans = state.players.filter((p) => !p.bot);
    const ready =
      humans.length === 0 || humans.every((p) => Boolean(p.team[state.draft!.roleIndex]));
    if (!ready && now < state.draft.deadline) return null;
    return advanceDraft(state, now);
  }
  if (state.phase === "battle" && state.battle && now >= state.battle.advanceAt) {
    return advanceBattle(state, now);
  }
  if (state.phase === "winner" && state.winnerAt && now >= state.winnerAt) {
    return cleared(state);
  }
  return null;
}

function advanceDraft(state: GameState, now: number): GameState {
  const draft = state.draft;
  if (!draft) return state;
  const players = autoFillHumans(state.players, draft.offers, draft.roleIndex);
  if (draft.roleIndex < ROLES.length - 1) {
    const roleIndex = draft.roleIndex + 1;
    return {
      ...state,
      players,
      draft: {
        roleIndex,
        offers: dealOffers(players, Math.random),
        deadline: now + ROLE_MS,
      },
    };
  }
  return openBattle({ ...state, players, draft: null }, now);
}

function advanceBattle(state: GameState, now: number): GameState {
  const battle = state.battle;
  if (!battle) return state;
  if (battle.roleIndex < 5) {
    return {
      ...state,
      battle: { ...battle, roleIndex: battle.roleIndex + 1, advanceAt: now + CLASH_MS },
    };
  }
  if (battle.roleIndex === 5) {
    return {
      ...state,
      battle: { ...battle, roleIndex: 6, advanceAt: now + RESULT_MS },
    };
  }
  return commitBattle(state, now);
}

function cleanName(name: string): string {
  return name.replace(/\s+/g, " ").trim().slice(0, 18);
}

export function reduce(
  state: GameState,
  intent: Intent,
  from: string,
  now: number,
): GameState | null {
  if (intent.type === "pick") {
    if (state.phase !== "draft" || !state.draft) return null;
    const player = state.players.find((p) => p.id === from);
    if (!player || player.bot) return null;
    const roleIndex = state.draft.roleIndex;
    if (player.team[roleIndex]) return null;
    if (!state.draft.offers[from]?.includes(intent.heroId)) return null;
    return {
      ...state,
      players: state.players.map((p) => {
        if (p.id !== from) return p;
        const team = [...p.team];
        team[roleIndex] = intent.heroId;
        return { ...p, team };
      }),
    };
  }

  if (from !== state.hostId) return null;

  if (intent.type === "rename" && state.phase === "lobby") {
    const name = cleanName(intent.name);
    if (!name) return null;
    return {
      ...state,
      players: state.players.map((p) =>
        p.id === intent.playerId ? { ...p, name, customName: true } : p,
      ),
    };
  }

  if (intent.type === "kick" && state.phase === "lobby") {
    if (intent.playerId === state.hostId) return null;
    return {
      ...state,
      kicked: state.kicked.includes(intent.playerId)
        ? state.kicked
        : [...state.kicked, intent.playerId],
      players: state.players.filter((p) => p.id !== intent.playerId),
    };
  }

  if (intent.type === "add-bot" && state.phase === "lobby") {
    if (state.players.length >= MAX_PLAYERS) return null;
    return { ...state, players: [...state.players, makeBot(state.players.length + 3)] };
  }

  if (intent.type === "remove-bot" && state.phase === "lobby") {
    return {
      ...state,
      players: state.players.filter((p) => !(p.bot && p.id === intent.playerId)),
    };
  }

  if (intent.type === "start" && state.phase === "lobby") {
    if (state.players.length < 2) return null;
    const order = shuffle(
      state.players.map((p) => p.id),
      Math.random,
    );
    const players = fillBots(
      order.map((id) => state.players.find((p) => p.id === id)!),
      Math.random,
    );
    return {
      ...state,
      players,
      rounds: buildBracket(players.map((p) => p.id)),
      winnerId: null,
      winnerAt: null,
      battle: null,
      phase: "draft",
      draft: {
        roleIndex: 0,
        offers: dealOffers(players, Math.random),
        deadline: now + ROLE_MS,
      },
    };
  }

  if (intent.type === "reset") return cleared(state);
  return null;
}

export interface PeerPresence {
  id: string;
  name: string;
}

/** Host keeps the lobby roster aligned with whoever is actually in the room. */
export function syncRoster(
  state: GameState,
  self: PeerPresence,
  peers: PeerPresence[],
): GameState | null {
  if (state.phase !== "lobby") return null;
  const live = new Map<string, string>();
  live.set(self.id, self.name);
  for (const peer of peers) {
    if (state.kicked.includes(peer.id)) continue;
    live.set(peer.id, peer.name);
  }

  let changed = false;
  let players = state.players.filter((p) => {
    const keep = p.bot || live.has(p.id);
    if (!keep) changed = true;
    return keep;
  });

  players = players.map((player) => {
    if (player.bot || player.customName) return player;
    const incoming = live.get(player.id);
    const name = incoming ? cleanName(incoming) : "";
    if (!name || name === player.name) return player;
    changed = true;
    return { ...player, name };
  });

  for (const [id, raw] of live) {
    if (players.some((p) => p.id === id)) continue;
    if (players.length >= MAX_PLAYERS) break;
    changed = true;
    players = [
      ...players,
      {
        id,
        name: cleanName(raw) || "Игрок",
        bot: false,
        customName: false,
        team: emptyTeam(),
      },
    ];
  }

  if (!changed) return null;
  return { ...state, players };
}

export function roundTitle(index: number, total: number): string {
  const fromEnd = total - 1 - index;
  if (fromEnd === 0) return "Финал";
  if (fromEnd === 1) return "1/2";
  if (fromEnd === 2) return "1/4";
  if (fromEnd === 3) return "1/8";
  return `Раунд ${index + 1}`;
}

export function playerName(players: Player[], id: string | null): string {
  if (!id) return "—";
  return players.find((p) => p.id === id)?.name ?? "Игрок";
}

export function revealedPoints(battle: BattleView): { a: number; b: number } {
  const upto = battle.roleIndex >= 6 ? battle.rounds.length : battle.roleIndex;
  let a = 0;
  let b = 0;
  for (let i = 0; i < upto; i += 1) {
    const round = battle.rounds[i];
    if (round?.winner === "a") a += 1;
    if (round?.winner === "b") b += 1;
  }
  return { a, b };
}
