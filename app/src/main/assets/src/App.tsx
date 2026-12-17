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

function Touch({ game }: { game: React.MutableRefObject<Game | undefined> }) {
  const knob = useRef<HTMLDivElement>(null);
  const id = useRef<number | null>(null);
  const R = 50;
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    const b = e.currentTarget.getBoundingClientRect();
    let dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > R) { dx = (dx / l) * R; dy = (dy / l) * R; }
    knob.current!.style.transform = `translate(${dx}px,${dy}px)`;
    game.current?.setMove(dx / R, dy / R);
  };
  const end = (e: React.PointerEvent<HTMLDivElement>) => {
    if (id.current !== e.pointerId) return;
    id.current = null;
    knob.current!.style.transform = "";
    game.current?.setMove(0, 0);
  };
  return (
    <>
      <div className="joy"
        onPointerDown={(e) => { id.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); move(e); }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div className="knob" ref={knob} />
      </div>
      <div className="jump"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); game.current?.setJump(true); }}
        onPointerUp={() => game.current?.setJump(false)} onPointerCancel={() => game.current?.setJump(false)}>⤒</div>
    </>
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
        <div className="help">WASD — ходьба · Space — прыжок · drag — камера · колесо — зум · Enter — чат</div>
        <Touch game={game} />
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
