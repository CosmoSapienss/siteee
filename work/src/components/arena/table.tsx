import { useCallback, useEffect, useRef, useState } from "react";
import { hitSound, unlockAudio } from "@/game/audio";
import { isCatalogMode, type CatalogMode } from "@/game/heroes";
import {
  createInitial,
  reduce,
  STRIKE_MS,
  syncRoster,
  tick,
  type GameState,
  type Intent,
} from "@/game/logic";
import { useP2PRoom } from "@/lib/multiplayer/use-p2p-room";
import {
  BattleScreen,
  DraftScreen,
  hitFor,
  LobbyScreen,
  Notice,
  Waiting,
  WinnerScreen,
} from "./screens";

interface Msg {
  t?: string;
  state?: GameState;
  intent?: Intent;
}

export function ArenaTable({
  room,
  name,
  isHost,
  practice,
  catalog,
  onLeave,
}: {
  room: string;
  name: string;
  isHost: boolean;
  practice: boolean;
  catalog: CatalogMode;
  onLeave: () => void;
}) {
  const p2p = useP2PRoom({
    room: practice ? "solo" : room,
    name,
    enabled: !practice,
  });
  const [state, setState] = useState<GameState | null>(() =>
    isHost ? createInitial(p2p.selfId, name, practice, catalog) : null,
  );
  const stateRef = useRef(state);
  stateRef.current = state;
  const hostRef = useRef(isHost);
  hostRef.current = isHost;
  const kicked = useRef(false);

  const commit = useCallback(
    (next: GameState) => {
      const stamped = { ...next, seq: (stateRef.current?.seq ?? 0) + 1 };
      stateRef.current = stamped;
      setState(stamped);
      p2p.send({ t: "snapshot", state: stamped });
    },
    [p2p.send],
  );

  const publish = useCallback(
    (next: GameState) => {
      const stepped = tick(next, Date.now());
      commit(stepped ?? next);
    },
    [commit],
  );

  useEffect(
    () =>
      p2p.onMessage((from, data) => {
        if (!data || typeof data !== "object") return;
        const msg = data as Msg;
        if (msg.t === "snapshot" && msg.state && !hostRef.current) {
          if ((stateRef.current?.seq ?? 0) > msg.state.seq) return;
          const incoming = {
            ...msg.state,
            catalog: isCatalogMode(msg.state.catalog) ? msg.state.catalog : "marvel",
          };
          stateRef.current = incoming;
          setState(incoming);
        }
        if (msg.t === "intent" && msg.intent && hostRef.current && stateRef.current) {
          const next = reduce(stateRef.current, msg.intent, from, Date.now());
          if (next) publish(next);
        }
      }),
    [p2p.onMessage, publish],
  );

  useEffect(() => {
    if (!isHost || practice || !p2p.joined || !stateRef.current) return;
    const next = syncRoster(
      stateRef.current,
      { id: p2p.selfId, name },
      p2p.peers.map((peer) => ({ id: peer.id, name: peer.name })),
    );
    if (next) publish(next);
  }, [isHost, practice, name, p2p.joined, p2p.peers, p2p.selfId, publish]);

  useEffect(() => {
    if (!isHost) return;
    const id = window.setInterval(() => {
      const current = stateRef.current;
      if (!current) return;
      const next = tick(current, Date.now());
      if (next) commit(next);
    }, 200);
    return () => window.clearInterval(id);
  }, [isHost, commit]);

  const greeted = useRef(new Set<string>());
  useEffect(() => {
    if (!isHost || !stateRef.current) return;
    for (const peer of p2p.peers) {
      if (peer.connectionState !== "connected" || greeted.current.has(peer.id)) continue;
      greeted.current.add(peer.id);
      p2p.send({ t: "snapshot", state: stateRef.current }, peer.id);
    }
  }, [isHost, p2p.peers, p2p.send]);

  useEffect(() => {
    if (!state?.kicked.includes(p2p.selfId) || kicked.current) return;
    kicked.current = true;
    p2p.close();
  }, [state, p2p]);

  const battleKey = `${state?.battle?.matchId ?? ""}:${state?.battle?.roleIndex ?? ""}`;
  useEffect(() => {
    if (!hitFor(state?.battle ?? null)) return;
    const id = window.setTimeout(() => hitSound(), STRIKE_MS);
    return () => window.clearTimeout(id);
    // Only the clash step should ring, not every snapshot.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [battleKey]);

  function act(intent: Intent) {
    unlockAudio();
    const current = stateRef.current;
    if (!current) return;
    if (isHost) {
      const next = reduce(current, intent, p2p.selfId, Date.now());
      if (next) publish(next);
      return;
    }
    p2p.send({ t: "intent", intent }, current.hostId);
  }

  if (state?.kicked.includes(p2p.selfId)) {
    return (
      <Notice
        title="Вас выгнали из комнаты"
        body="Ведущий закрыл вам место. Можно зайти в другую комнату."
        onLeave={onLeave}
      />
    );
  }

  if (!state) {
    return <Waiting room={room} onLeave={onLeave} />;
  }

  const me = state.players.find((player) => player.id === p2p.selfId);
  if (state.phase !== "lobby" && !me) {
    return (
      <Notice
        title="Игра уже идёт"
        body="Эта комната не принимает новых игроков до конца турнира."
        onLeave={onLeave}
      />
    );
  }

  if (state.phase === "draft") {
    return <DraftScreen state={state} selfId={p2p.selfId} onAct={act} />;
  }
  if (state.phase === "battle") {
    return <BattleScreen state={state} selfId={p2p.selfId} />;
  }
  if (state.phase === "winner") {
    return <WinnerScreen state={state} onAct={act} />;
  }
  return (
    <LobbyScreen
      state={state}
      selfId={p2p.selfId}
      room={room}
      practice={practice}
      onAct={act}
      onLeave={onLeave}
    />
  );
}
