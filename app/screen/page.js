'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const LETTERS = 'ABCDEFGHIJ';
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

// Time used by a team: finished teams use the saved total, live teams count up from the start.
function usedSecs(b, left, now) {
  if (b.status === 'completed') return typeof b.usedSeconds === 'number' ? b.usedSeconds : null;
  if (b.status !== 'in_progress') return null;
  if (b.startedAt) return Math.max(0, Math.floor((now - b.startedAt) / 1000));
  if (b.duration && b.endsAt) return Math.max(0, b.duration - left);
  return null;
}

// Works out the green/red flash from a team's change of state, so it also works without Pusher (polling).
function makeFlash(prev, next, hint) {
  if (!prev || !prev.question || prev.status !== 'in_progress' || next.index <= prev.index) return null;
  return {
    result: hint ? hint.result : next.correct > prev.correct ? 'correct' : 'wrong',
    selectedPos: hint ? hint.selectedPos : prev.selectedPos,
    question: prev.question,
  };
}

export default function Screen() {
  const [blocks, setBlocks] = useState([]);
  const [flash, setFlash] = useState({});
  const [now, setNow] = useState(Date.now());
  const off = useRef(0);
  const ref = useRef([]);
  ref.current = blocks;

  // Full screen needs a click or key press (browser rule): button at the bottom right, or press F.
  const [fs, setFs] = useState(false);
  const toggleFs = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.().catch(() => {});
  }, []);
  useEffect(() => {
    const onChange = () => setFs(!!document.fullscreenElement);
    const onKey = (e) => { if (e.key === 'f' || e.key === 'F') toggleFs(); };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('fullscreenchange', onChange); window.removeEventListener('keydown', onKey); };
  }, [toggleFs]);

  // Keep the newest version of each team (by timestamp); drop teams that no longer exist.
  const sync = useCallback((list) => setBlocks((prev) => {
    const old = new Map(prev.map((b) => [b.id, b]));
    return list.map((b) => { const o = old.get(b.id); return o && o.ts > b.ts ? o : b; });
  }), []);
  const showFlash = useCallback((id, fl) => {
    setFlash((f) => ({ ...f, [id]: fl }));
    setTimeout(() => setFlash((f) => { if (f[id] !== fl) return f; const n = { ...f }; delete n[id]; return n; }), 1600);
  }, []);
  const load = useCallback(async () => {
    try {
      const d = await (await fetch('/api/public/state', { cache: 'no-store' })).json();
      off.current = d.serverNow - Date.now();
      d.blocks.forEach((b) => {
        const o = ref.current.find((x) => x.id === b.id);
        if (o && o.ts <= b.ts) { const fl = makeFlash(o, b, null); if (fl) showFlash(b.id, fl); }
      });
      sync(d.blocks);
    } catch {}
  }, [sync, showFlash]);

  useEffect(() => {
    load();
    const poll = setInterval(load, KEY ? 2000 : 1000); // with Pusher this is only a safety net
    let pusher;
    if (KEY) {
      pusher = new Pusher(KEY, { cluster: CLUSTER });
      pusher.subscribe('quiz').bind('update', (d) => {
        if (d.type === 'all') { setBlocks(d.blocks); return; }
        if (d.type === 'patch') {
          setBlocks((prev) => prev.map((x) => (x.id === d.id && x.ts <= d.ts ? { ...x, selectedPos: d.selectedPos, ts: d.ts } : x)));
          return;
        }
        if (d.type !== 'block') return;
        const b = d.block;
        const prev = ref.current.find((x) => x.id === b.id);
        if (!prev || prev.ts <= b.ts) { const fl = makeFlash(prev, b, d.flash); if (fl) showFlash(b.id, fl); }
        setBlocks((cur) => (cur.some((x) => x.id === b.id)
          ? cur.map((x) => (x.id === b.id && x.ts <= b.ts ? b : x))
          : [...cur, b].sort((x, y) => x.id - y.id)));
      });
    }
    return () => { clearInterval(poll); if (pusher) pusher.disconnect(); };
  }, [load, showFlash]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i); }, []);

  return (
    <div className="screen">
      {!blocks.length && <p className="mute">No teams yet.</p>}
      <div className="pgrid">
        {blocks.map((b) => <Block key={b.id} b={b} fl={flash[b.id]} now={now + off.current} />)}
      </div>
      {!fs && (
        <button onClick={toggleFs} aria-label="Full screen"
          style={{ position: 'fixed', right: 14, bottom: 14, zIndex: 10, font: 'inherit', fontWeight: 600, fontSize: 14, padding: '8px 14px', border: '2px solid var(--ink)', borderRadius: 10, background: '#fff', color: 'var(--ink)', cursor: 'pointer', opacity: 0.9 }}>
          Full screen (F)
        </button>
      )}
    </div>
  );
}

function Block({ b, fl, now }) {
  const live = b.status === 'in_progress';
  const left = live && b.endsAt ? Math.max(0, Math.ceil((b.endsAt - now) / 1000)) : 0;
  const showQ = fl || (live && b.question);
  const q = fl ? fl.question : b.question;
  const sel = fl ? fl.selectedPos : b.selectedPos;
  const res = fl ? fl.result : null;

  if (!showQ) {
    const done = b.status === 'completed';
    return (
      <section className={'pb ' + (done ? 'done' : 'idle')}>
        <div className="top"><div className="nm">{b.name}</div></div>
        <div className="big">
          {done ? <><b style={{ color: 'var(--grn)' }}>Completed</b><b>{b.correct} / {b.total}</b><span className="mute">correct answers</span>{typeof b.usedSeconds === 'number' && <span className="mute">Time taken: <b style={{ color: 'var(--ink)' }}>{fmt(b.usedSeconds)}</b></span>}</>
            : <b>Waiting to start</b>}
        </div>
      </section>
    );
  }
  const used = usedSecs(b, left, now);
  const n = fl ? (b.status === 'completed' ? b.total : b.index) : b.index + 1;
  const tag = res === 'correct' ? ['Correct', 'chip ok'] : res === 'wrong' ? ['Wrong', 'chip bad'] : left <= 0 ? ["Time's up", 'chip bad'] : ['Answering', 'chip'];
  return (
    <section className={'pb' + (res === 'correct' ? ' ok' : res === 'wrong' ? ' bad' : '')}>
      <div className="top"><div className="nm">{b.name}</div><span className={tag[1]}>{tag[0]}</span><div className="tm">{fmt(left)}</div></div>
      <div className="qn">Question {n} of {b.total}{used !== null && <> &nbsp;|&nbsp; Time used {fmt(used)}</>}</div>
      <div className="qt">{q.text}</div>
      <div className="pgo">
        {q.options.map((o, i) => (
          <div key={i} className={'po' + (sel === i ? ' on' + (res ? (res === 'correct' ? ' ok' : ' bad') : '') : '')}><span className="badge">{LETTERS[i]}</span>{o}</div>
        ))}
      </div>
    </section>
  );
}