import { useEffect, useMemo, useState } from "react";
import { Copy, Crown, Swords, UserMinus, UserPlus } from "lucide-react";
import { CATALOG_INFO, hasGoldenTier, heroById, ROLES, type RoleId } from "@/game/heroes";
import {
  buildBracket,
  MAX_PLAYERS,
  playerName,
  revealedPoints,
  roundTitle,
  STRIKE_MS,
  visibleRounds,
  type BattleView,
  type GameState,
  type Intent,
  type Player,
} from "@/game/logic";
import { flipSound, pickSound, unlockAudio } from "@/game/audio";

export function Portrait({
  id,
  name,
  lunge,
  hurt = null,
  className = "",
}: {
  id: string | null;
  name?: string;
  lunge?: "left" | "right" | null;
  hurt?: "left" | "right" | null;
  className?: string;
}) {
  const hero = heroById(id);
  const motion = lunge === "left" ? "lunge-right" : lunge === "right" ? "lunge-left" : "";
  const recoil = hurt ? "smash" : "";
  return (
    <div className={`relative overflow-hidden bg-ink ${motion} ${recoil} ${className}`}>
      {hero ? (
        <img
          src={hero.image}
          alt={name ?? hero.name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="grid h-full w-full place-items-center font-display text-3xl text-paper/40">?</div>
      )}
      {hurt ? <span className="shards" aria-hidden="true" /> : null}
    </div>
  );
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active]);
  return now;
}

export function BracketView({
  players,
  rounds,
  activeId,
}: {
  players: Player[];
  rounds: GameState["rounds"];
  activeId?: string | null;
}) {
  const shown = visibleRounds(rounds);
  const champ = rounds[rounds.length - 1]?.[0]?.winner ?? null;
  if (!shown.length) {
    return <p className="text-sm text-ink/60">Сетка появится, когда в комнате будет хотя бы двое.</p>;
  }
  return (
    <div className="flex gap-3 overflow-x-auto pb-2">
      {shown.map((round, index) => (
        <div key={index} className="flex min-w-36 flex-col justify-around gap-2">
          <p className="font-display text-xs tracking-wide text-ink/60">
            {roundTitle(index, shown.length)}
          </p>
          {round.map((match) => {
            const live = match.id === activeId;
            return (
              <div key={match.id} className={`bracket-box ${live ? "ring-2 ring-gold" : ""}`}>
                {[match.a, match.b].map((id, side) => {
                  const won = Boolean(match.winner && id && match.winner === id);
                  const label = id ? playerName(players, id) : "ожидание";
                  return (
                    <p
                      key={side}
                      className={`truncate border-t border-ink px-2 py-1.5 text-sm first:border-t-0 ${won ? "bg-gold font-bold" : ""} ${id ? "" : "text-ink/40"}`}
                    >
                      {label}
                    </p>
                  );
                })}
              </div>
            );
          })}
        </div>
      ))}
      <div className="flex min-w-36 flex-col">
        <p className="font-display text-xs tracking-wide text-ink/60">Чемпион</p>
        <div className="mt-2 grid min-h-16 place-items-center border-2 border-ink bg-gold px-3 py-4 text-center font-display text-sm">
          {champ ? playerName(players, champ) : "—"}
        </div>
      </div>
    </div>
  );
}

export function LobbyScreen({
  state,
  selfId,
  room,
  practice,
  onAct,
  onLeave,
}: {
  state: GameState;
  selfId: string;
  room: string;
  practice: boolean;
  onAct: (intent: Intent) => void;
  onLeave: () => void;
}) {
  const isHost = state.hostId === selfId;
  const [editing, setEditing] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [copied, setCopied] = useState(false);
  const preview = useMemo(
    () => buildBracket(state.players.map((p) => p.id)),
    [state.players],
  );

  async function copyLink() {
    const url = new URL(window.location.href);
    url.searchParams.set("room", room);
    try {
      await navigator.clipboard.writeText(url.toString());
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col gap-6 px-4 py-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="font-display text-xs tracking-widest text-cobalt">ЛОББИ</p>
          <h1 className="font-display text-4xl leading-none">Битва Супергероев</h1>
          <p className="mt-2 text-sm text-ink/60">Каталог: {CATALOG_INFO[state.catalog ?? "marvel"].label}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {!practice && (
            <button type="button" className="btn btn-line" onClick={() => void copyLink()}>
              <Copy className="size-4" />
              {copied ? "Ссылка скопирована" : `Код ${room}`}
            </button>
          )}
          <button type="button" className="btn btn-line" onClick={onLeave}>
            Выйти
          </button>
        </div>
      </header>

      <section className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <div className="rounded-lg bg-ink p-4 text-paper">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-lg">Игроки {state.players.length}/{MAX_PLAYERS}</h2>
            {isHost && (
              <button
                type="button"
                className="btn btn-gold px-3"
                onClick={() => onAct({ type: "add-bot" })}
                disabled={state.players.length >= MAX_PLAYERS}
              >
                <UserPlus className="size-4" />
                Бот
              </button>
            )}
          </div>
          <ul className="flex flex-col gap-2">
            {state.players.map((player) => (
              <li key={player.id} className="rounded-md bg-paper px-3 py-2 text-ink">
                {editing === player.id ? (
                  <form
                    className="flex gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      onAct({ type: "rename", playerId: player.id, name: draftName });
                      setEditing(null);
                    }}
                  >
                    <input
                      className="field"
                      value={draftName}
                      maxLength={18}
                      onChange={(event) => setDraftName(event.target.value)}
                      aria-label="Новое имя"
                    />
                    <button type="submit" className="btn btn-ink">
                      Ок
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold">
                      {player.name}
                      {player.id === state.hostId ? " · ведущий" : ""}
                      {player.bot ? " · бот" : ""}
                    </span>
                    {isHost && player.id !== selfId && (
                      <span className="flex shrink-0 gap-1">
                        <button
                          type="button"
                          className="btn btn-line px-2"
                          onClick={() => {
                            setEditing(player.id);
                            setDraftName(player.name);
                          }}
                        >
                          Имя
                        </button>
                        {player.bot ? (
                          <button
                            type="button"
                            className="btn btn-line px-2"
                            onClick={() => onAct({ type: "remove-bot", playerId: player.id })}
                            aria-label="Убрать бота"
                          >
                            <UserMinus className="size-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-line px-2"
                            onClick={() => onAct({ type: "kick", playerId: player.id })}
                          >
                            Выгнать
                          </button>
                        )}
                      </span>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
          {isHost && (
            <button
              type="button"
              className="btn btn-gold mt-4 w-full"
              disabled={state.players.length < 2}
              onClick={() => onAct({ type: "start" })}
            >
              <Swords className="size-4" />
              Начать игру
            </button>
          )}
          {!isHost && <p className="mt-4 text-sm text-paper/70">Ждём, пока ведущий начнёт.</p>}
        </div>
        <div className="halftone rounded-lg p-4 ring-1 ring-ink/10">
          <h2 className="mb-3 font-display text-lg">Турнирная сетка</h2>
          <BracketView players={state.players} rounds={preview} />
          <p className="mt-3 text-sm text-ink/60">
            Порядок перемешается в момент старта. Пропуски в сетке — это свободный проход дальше.
          </p>
        </div>
      </section>
    </main>
  );
}

export function DraftScreen({
  state,
  selfId,
  onAct,
}: {
  state: GameState;
  selfId: string;
  onAct: (intent: Intent) => void;
}) {
  const draft = state.draft;
  const now = useNow(Boolean(draft));
  const role = ROLES[draft?.roleIndex ?? 0];
  const offers = draft?.offers[selfId] ?? [];
  const me = state.players.find((p) => p.id === selfId);
  const picked = me?.team[draft?.roleIndex ?? 0] ?? null;
  const [openId, setOpenId] = useState<string | null>(null);
  const offerKey = offers.join("|");

  useEffect(() => {
    setOpenId(null);
  }, [offerKey, draft?.roleIndex]);

  if (!draft || !role) return null;
  const left = Math.max(0, Math.ceil((draft.deadline - now) / 1000));
  const humans = state.players.filter((p) => !p.bot);
  const ready = humans.filter((p) => p.team[draft.roleIndex]).length;

  function onCard(id: string) {
    if (picked) return;
    unlockAudio();
    if (openId !== id) {
      setOpenId(id);
      flipSound();
      return;
    }
    pickSound();
    onAct({ type: "pick", heroId: id });
  }

  return (
    <main className="flex min-h-screen flex-col bg-paper">
      <header className="draft-banner">
        <p className="text-lg text-ink sm:text-2xl">Фаза драфта</p>
        <p className="text-2xl tabular-nums sm:text-4xl">
          {String(Math.floor(left / 60)).padStart(2, "0")}:{String(left % 60).padStart(2, "0")}
        </p>
      </header>
      <p className="px-4 pt-4 text-center font-display text-2xl">{role.title}</p>
      <p className="px-4 pb-3 text-center text-sm text-ink/70">
        Первый клик открывает карту, второй кладёт её в роль. Выбрали {ready} из {humans.length}
        {picked ? ". Ваш ход принят." : "."}{" "}
        <a
          className="underline"
          href={CATALOG_INFO[state.catalog ?? "marvel"].url}
          target="_blank"
          rel="noreferrer"
        >
          Каталог {CATALOG_INFO[state.catalog ?? "marvel"].label}
        </a>
      </p>

      <div className="grid flex-1 grid-cols-2 content-start gap-3 px-4 sm:grid-cols-4">
        {offers.map((id) => {
          const hero = heroById(id);
          const open = openId === id || picked === id;
          return (
            <button
              key={id}
              type="button"
              className={`card-btn ${hasGoldenTier(hero?.tier) ? "is-golden-tier" : ""}`}
              disabled={Boolean(picked)}
              onClick={() => onCard(id)}
            >
              <span className={`card-inner ${open ? "is-open" : ""}`}>
                <span className="card-face card-back" aria-label="Персонаж закрыт">
                  <img
                    src="/draft-card-back.png"
                    alt="Закрытая карта персонажа"
                    draggable={false}
                    className="h-full w-full object-cover"
                  />
                </span>
                <span className="card-face card-front">
                  <img
                    src={hero?.image ?? ""}
                    alt={hero?.name ?? "Герой"}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute inset-x-0 bottom-0 bg-ink/85 px-2 py-2 text-center text-paper">
                    <span className="block font-display text-sm">{hero?.name}</span>
                    {hero?.text ? (
                      <span className="mt-0.5 block text-xs leading-snug">{hero.text}</span>
                    ) : null}
                  </span>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <ol className="mt-4 grid grid-cols-3 gap-2 px-3 pb-4 sm:grid-cols-6">
        {ROLES.map((item, index) => {
          const heroId = me?.team[index] ?? null;
          const hero = heroById(heroId);
          const active = index === draft.roleIndex;
          return (
            <li key={item.id} className={`role-slot ${active ? "is-on" : ""}`}>
              <div className="h-16 sm:h-20">
                <Portrait id={heroId} />
              </div>
              <p className="px-1 py-2 text-center">
                <span className="block font-display text-[11px] leading-tight text-gold sm:text-xs">
                  {item.title}
                </span>
                <span className="block truncate text-xs">{hero?.name ?? "—"}</span>
              </p>
            </li>
          );
        })}
      </ol>
    </main>
  );
}

export function BattleScreen({
  state,
  selfId,
}: {
  state: GameState;
  selfId: string;
}) {
  const battle = state.battle;
  if (!battle) return null;
  const role: { id: RoleId; title: string } | undefined =
    battle.roleIndex < ROLES.length ? ROLES[battle.roleIndex] : undefined;
  const clash = battle.rounds[Math.min(battle.roleIndex, battle.rounds.length - 1)];
  const points = revealedPoints(battle);
  const aName = playerName(state.players, battle.aId);
  const bName = playerName(state.players, battle.bId);
  const aHero = state.players.find((p) => p.id === battle.aId)?.team[Math.min(battle.roleIndex, 5)] ?? null;
  const bHero = state.players.find((p) => p.id === battle.bId)?.team[Math.min(battle.roleIndex, 5)] ?? null;
  const showingResult = battle.roleIndex >= 6;
  const lunge = !showingResult && clash ? (clash.winner === "a" ? "left" : clash.winner === "b" ? "right" : null) : null;
  const mine = selfId === battle.aId || selfId === battle.bId;

  return (
    <main className="fight-stage" style={{ "--strike": `${STRIKE_MS}ms` } as React.CSSProperties}>
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-4 px-3 py-4 sm:px-5">
        <div className="grid items-center gap-2 sm:grid-cols-[1fr_auto_1fr]">
          <p className="plate truncate bg-cobalt text-center text-lg sm:text-left sm:text-2xl">{aName}</p>
          <p className="comic-word text-center text-4xl">VS</p>
          <p className="plate truncate bg-crimson text-center text-lg sm:text-right sm:text-2xl">{bName}</p>
        </div>
        <div className="grid flex-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr]">
          <Portrait
            key={`${battle.roleIndex}-a`}
            id={aHero}
            lunge={lunge === "left" ? "left" : null}
            hurt={lunge === "right" ? "left" : null}
            className="mx-auto aspect-square w-full max-w-xs border-4 border-ink ring-4 ring-cobalt"
          />
          <div className="px-2 text-center">
            <p className="comic-word text-5xl sm:text-7xl">{showingResult ? "ИТОГ" : "FIGHT!"}</p>
            <p className="mt-2 font-display text-sm tracking-wide">
              {showingResult ? "Матч решён" : role?.title}
            </p>
            <p className="mt-2 font-display text-4xl tabular-nums">
              {points.a}
              <span className="px-2 text-gold">:</span>
              {points.b}
            </p>
            {showingResult && (
              <p className="mt-3 font-display text-lg">
                Дальше {playerName(state.players, battle.matchWinner)}
              </p>
            )}
            <p className="mt-2 text-sm text-paper/80">{mine ? "Вы в этом бою" : "Вы смотрите"}</p>
          </div>
          <Portrait
            key={`${battle.roleIndex}-b`}
            id={bHero}
            lunge={lunge === "right" ? "right" : null}
            hurt={lunge === "left" ? "right" : null}
            className="mx-auto aspect-square w-full max-w-xs border-4 border-ink ring-4 ring-crimson"
          />
        </div>
        <div className="bg-paper p-3 text-ink">
          <BracketView players={state.players} rounds={state.rounds} activeId={battle.matchId} />
        </div>
      </div>
    </main>
  );
}

export function WinnerScreen({
  state,
  onAct,
}: {
  state: GameState;
  onAct: (intent: Intent) => void;
}) {
  const name = playerName(state.players, state.winnerId);
  return (
    <main className="fight-stage">
      <div className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center px-4 py-10 text-center">
        <Crown className="size-16 text-gold drop-shadow-[3px_3px_0_#14171f]" />
        <h1 className="comic-word mt-2 text-6xl sm:text-8xl">WINNER</h1>
        <p className="name-ribbon mt-8 text-3xl sm:text-4xl">{name}</p>
        <button type="button" className="btn btn-gold mt-8" onClick={() => onAct({ type: "reset" })}>
          В лобби
        </button>
        <p className="mt-3 text-sm text-paper">Комната сама вернётся в лобби через несколько секунд.</p>
      </div>
    </main>
  );
}

export function Waiting({ room, onLeave }: { room: string; onLeave: () => void }) {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-3xl">Подключаемся к {room}</h1>
        <p className="mt-2 text-ink/70">Если ведущий ещё не в комнате, подождите на этой странице.</p>
        <button type="button" className="btn btn-ink mt-6" onClick={onLeave}>
          Назад
        </button>
      </div>
    </main>
  );
}

export function Notice({
  title,
  body,
  onLeave,
}: {
  title: string;
  body: string;
  onLeave: () => void;
}) {
  return (
    <main className="grid min-h-screen place-items-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-3xl">{title}</h1>
        <p className="mt-2 text-ink/70">{body}</p>
        <button type="button" className="btn btn-ink mt-6" onClick={onLeave}>
          На экран входа
        </button>
      </div>
    </main>
  );
}

export function hitFor(battle: BattleView | null): boolean {
  return Boolean(battle && battle.roleIndex >= 0 && battle.roleIndex <= 5);
}
