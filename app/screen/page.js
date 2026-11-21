'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const LETTERS = 'ABCDEFGHIJ';
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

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
  const load = useCallback(async () => {
    try {
      const d = await (await fetch('/api/public/state', { cache: 'no-store' })).json();
      off.current = d.serverNow - Date.now();
      sync(d.blocks);
    } catch {}
  }, [sync]);

  useEffect(() => {
    load();
    const poll = setInterval(load, KEY ? 5000 : 1000); // with Pusher this is only a safety refresh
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
        if (d.flash && prev && prev.question) {
          // Show the answered question in green/red for a moment, then the next one.
          const fl = { result: d.flash.result, selectedPos: d.flash.selectedPos, question: prev.question };
          setFlash((f) => ({ ...f, [b.id]: fl }));
          setTimeout(() => setFlash((f) => { if (f[b.id] !== fl) return f; const n = { ...f }; delete n[b.id]; return n; }), 1600);
        }
        setBlocks((cur) => (cur.some((x) => x.id === b.id)
          ? cur.map((x) => (x.id === b.id && x.ts <= b.ts ? b : x))
          : [...cur, b].sort((x, y) => x.id - y.id)));
      });
    }
    return () => { clearInterval(poll); if (pusher) pusher.disconnect(); };
  }, [load]);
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
          {done ? <><b style={{ color: 'var(--grn)' }}>Completed</b><b>{b.correct} / {b.total}</b><span className="mute">correct answers</span></>
            : <b>Waiting to start</b>}
        </div>
      </section>
    );
  }
  const n = fl ? (b.status === 'completed' ? b.total : b.index) : b.index + 1;
  const tag = res === 'correct' ? ['Correct', 'chip ok'] : res === 'wrong' ? ['Wrong', 'chip bad'] : left <= 0 ? ["Time's up", 'chip bad'] : ['Answering', 'chip'];
  return (
    <section className={'pb' + (res === 'correct' ? ' ok' : res === 'wrong' ? ' bad' : '')}>
      <div className="top"><div className="nm">{b.name}</div><span className={tag[1]}>{tag[0]}</span><div className="tm">{fmt(left)}</div></div>
      <div className="qn">Question {n} of {b.total}</div>
      <div className="qt">{q.text}</div>
      <div className="pgo">
        {q.options.map((o, i) => (
          <div key={i} className={'po' + (sel === i ? ' on' + (res ? (res === 'correct' ? ' ok' : ' bad') : '') : '')}><span className="badge">{LETTERS[i]}</span>{o}</div>
        ))}
      </div>
    </section>
  );
}