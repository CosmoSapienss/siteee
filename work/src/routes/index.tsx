import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArenaTable } from "@/components/arena/table";
import { unlockAudio } from "@/game/audio";
import { CATALOG_INFO, loadHeroSource, type CatalogMode } from "@/game/heroes";

type Search = { room?: string };

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): Search => ({
    room:
      typeof search.room === "string"
        ? search.room.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6)
        : undefined,
  }),
  component: Home,
});

interface Session {
  room: string;
  name: string;
  isHost: boolean;
  practice: boolean;
  catalog: CatalogMode;
}

function makeCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 5; i += 1) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

function Home() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    void loadHeroSource().finally(() => setReady(true));
  }, []);

  if (!ready) return <main className="entry-stage min-h-screen" />;

  if (session) {
    return (
      <ArenaTable
        key={`${session.room}:${session.name}:${session.practice ? "p" : "o"}:${session.catalog}`}
        room={session.room}
        name={session.name}
        isHost={session.isHost}
        practice={session.practice}
        catalog={session.catalog}
        onLeave={() => {
          setSession(null);
          void navigate({ to: "/", search: {} });
        }}
      />
    );
  }

  return (
    <Entry
      initialCode={search.room ?? ""}
      onCreate={(name, catalog) => {
        unlockAudio();
        const room = makeCode();
        setSession({ room, name, isHost: true, practice: false, catalog });
        void navigate({ to: "/", search: { room } });
      }}
      onJoin={(name, room) => {
        unlockAudio();
        setSession({ room, name, isHost: false, practice: false, catalog: "marvel" });
        void navigate({ to: "/", search: { room } });
      }}
      onPractice={(name, catalog) => {
        unlockAudio();
        setSession({ room: "SOLO", name, isHost: true, practice: true, catalog });
      }}
    />
  );
}

function Entry({
  initialCode,
  onCreate,
  onJoin,
  onPractice,
}: {
  initialCode: string;
  onCreate: (name: string, catalog: CatalogMode) => void;
  onJoin: (name: string, room: string) => void;
  onPractice: (name: string, catalog: CatalogMode) => void;
}) {
  const [name, setName] = useState("");
  const [code, setCode] = useState(initialCode);
  const [catalog, setCatalog] = useState<CatalogMode>("marvel");
  const [bad, setBad] = useState<"name" | "code" | "">("");
  const clean = name.trim().slice(0, 18);

  return (
    <main className="entry-stage grid min-h-screen place-items-center px-4 py-8">
      <div className="entry-sheet">
        <h1 className="comic-word mb-6 text-center text-4xl sm:text-6xl">Битва Супергероев</h1>
        <section className="mb-6" aria-labelledby="catalog-heading">
          <h2 id="catalog-heading" className="mb-3 text-center font-display text-lg text-paper">
            Выберите вселенную
          </h2>
          <div className="grid grid-cols-3 gap-2">
            {(["marvel", "dc", "both"] as CatalogMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={catalog === mode}
                className={`catalog-choice ${catalog === mode ? "is-selected" : ""}`}
                onClick={() => setCatalog(mode)}
              >
                {CATALOG_INFO[mode].label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-center text-sm text-paper/75">
            В комнате каталог выбирает ведущий. При входе по коду выбор применится автоматически.
          </p>
        </section>
        <label className="name-burst" htmlFor="hero-name">
          Имя
        </label>
        <input
          id="hero-name"
          className={`comic-field ${bad === "name" ? "is-bad" : ""}`}
          maxLength={18}
          value={name}
          placeholder="Как вас объявить"
          onChange={(event) => {
            setName(event.target.value);
            setBad("");
          }}
        />
        <button
          type="button"
          className="comic-btn comic-btn-gold mt-4"
          onClick={() => {
            if (!clean) {
              setBad("name");
              return;
            }
            setBad("");
            onCreate(clean, catalog);
          }}
        >
          Создать комнату
        </button>
        <div className="mt-4 flex gap-3">
          <input
            className={`comic-field uppercase ${bad === "code" ? "is-bad" : ""}`}
            maxLength={6}
            value={code}
            placeholder="КОД"
            aria-label="Код комнаты"
            onChange={(event) => {
              setCode(event.target.value.toUpperCase());
              setBad("");
            }}
          />
          <button
            type="button"
            className="comic-btn comic-btn-ink shrink-0"
            onClick={() => {
              const room = code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
              if (!clean) {
                setBad("name");
                return;
              }
              if (room.length < 4) {
                setBad("code");
                return;
              }
              setBad("");
              onJoin(clean, room);
            }}
          >
            Войти
          </button>
        </div>
        <button
          type="button"
          className="comic-btn comic-btn-paper mt-4"
          onClick={() => {
            if (!clean) {
              setBad("name");
              return;
            }
            setBad("");
            onPractice(clean, catalog);
          }}
        >
          Тренировка с ботами
        </button>
      </div>
    </main>
  );
}
