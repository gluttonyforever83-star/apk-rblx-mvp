import { useEffect, useRef, useState } from "react";
import type { ChatMsg, PlaceInfo } from "@shared/types";
import { login, listPlaces } from "./api";
import { Game } from "./game/Game";

type Session = { token: string; nick: string };

function Login({ onDone }: { onDone: (s: Session) => void }) {
  const [nick, setNick] = useState("");
  const [err, setErr] = useState("");
  const submit = async () => {
    try { onDone(await login(nick)); } catch (e: any) { setErr(e.message); }
  };
  return (
    <div className="center">
      <h1>RBLX MVP</h1>
      <input value={nick} placeholder="Ник" maxLength={16} autoFocus
        onChange={(e) => setNick(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      <button onClick={submit}>Войти</button>
      {err && <p className="err">{err}</p>}
    </div>
  );
}

function Places({ s, onPlay }: { s: Session; onPlay: (id: string) => void }) {
  const [places, setPlaces] = useState<PlaceInfo[]>([]);
  useEffect(() => { listPlaces().then(setPlaces); }, []);
  return (
    <div className="center">
      <h2>Привет, {s.nick}</h2>
      {places.map((p) => (
        <div key={p.id} className="row">
          <span>{p.name}</span>
          <button onClick={() => onPlay(p.id)}>Play</button>
        </div>
      ))}
      {!places.length && <p>Плейсов пока нет</p>}
    </div>
  );
}

function GameView({ s, placeId, onExit }: { s: Session; placeId: string; onExit: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const game = useRef<Game>();
  const input = useRef<HTMLInputElement>(null);
  const logEl = useRef<HTMLDivElement>(null);
  const [log, setLog] = useState<ChatMsg[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const g = new Game(canvas.current!, s.token, placeId, s.nick,
      (m) => setLog((l) => [...l.slice(-49), m]));
    game.current = g;
    g.start().catch((e) => setError(String(e?.message ?? e)));

    const key = (e: KeyboardEvent) => {
      if (e.key === "Enter" && document.activeElement !== input.current) { e.preventDefault(); input.current?.focus(); }
      if (e.key === "Escape") input.current?.blur();
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); g.dispose(); };
  }, []);

  useEffect(() => { logEl.current?.scrollTo(0, 1e9); }, [log]);

  const send = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    const v = e.currentTarget.value.trim();
    if (v) game.current?.sendChat(v);
    e.currentTarget.value = "";
    e.currentTarget.blur();
  };

  return (
    <>
      <canvas ref={canvas} className="game" />
      <div className="hud">
        <button className="exit" onClick={onExit}>Выйти</button>
        <div className="help">WASD — ходьба · Space — прыжок · ЛКМ-drag — камера · колесо — зум · Enter — чат</div>
        {error && <div className="err">{error}</div>}
        <div className="chat">
          <div className="log" ref={logEl}>
            {log.map((m, i) => <div key={i}><b>{m.from}:</b> {m.text}</div>)}
          </div>
          <input ref={input} placeholder="Enter — написать…" maxLength={200} onKeyDown={send} />
        </div>
      </div>
    </>
  );
}

export default function App() {
  const [s, setS] = useState<Session | null>(() => {
    const raw = sessionStorage.getItem("session");
    return raw ? JSON.parse(raw) : null;
  });
  const [placeId, setPlaceId] = useState<string | null>(null);
  const done = (x: Session) => { sessionStorage.setItem("session", JSON.stringify(x)); setS(x); };

  if (!s) return <Login onDone={done} />;
  if (!placeId) return <Places s={s} onPlay={setPlaceId} />;
  return <GameView s={s} placeId={placeId} onExit={() => setPlaceId(null)} />;
}
