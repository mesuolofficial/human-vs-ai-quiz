'use client';
import '../round.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Pusher from 'pusher-js';

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });

export default function Round() {
  const router = useRouter();
  const [st, setSt] = useState(null);
  const [sel, setSel] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [zoom, setZoom] = useState(null);
  const off = useRef(0);
  const key = useRef('');

  const load = useCallback(async () => {
    const r = await fetch('/api/round/state', { cache: 'no-store' });
    if (r.status === 401) { router.replace('/'); return; }
    const d = await r.json();
    if (d.serverNow) off.current = d.serverNow - Date.now();
    const k = `${d.phase}:${d.qno}`;
    // Take the saved pick from the server when the question changes or is locked; otherwise keep the local tap.
    if (k !== key.current || d.submitted) { key.current = k; setSel(d.chosen || null); }
    setSt(d);
  }, [router]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 2000);
    let pusher;
    if (KEY) {
      pusher = new Pusher(KEY, { cluster: CLUSTER });
      pusher.subscribe('quiz').bind('update', (d) => { if (d.type === 'rstate') load(); });
    }
    return () => { clearInterval(poll); if (pusher) pusher.disconnect(); };
  }, [load]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i); }, []);

  async function send(pos, submit) {
    setErr('');
    const r = await post('/api/round/answer', { pos, submit });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setErr(d.error || 'Could not save'); }
  }
  function pick(pos) { if (!locked) { setSel(pos); send(pos, false); } }
  async function submit() { if (!sel) return; setBusy(true); await send(sel, true); await load(); setBusy(false); }

  if (!st) return <p className="mute">Loading...</p>;
  const left = st.endsAt ? Math.max(0, Math.ceil((st.endsAt - (now + off.current)) / 1000)) : 0;
  const open = st.phase === 'question' && left > 0;
  const locked = !open || st.submitted;
  const back = <p><a className="btn sm" href="/modules" style={{ textDecoration: 'none' }}>Back to rounds</a></p>;

  if (st.phase === 'idle') return <div className="r-wrap"><div className="card"><p className="mute">{st.team.name}</p><h1>Spot the AI Image</h1><p>Waiting for the host to start the round. Keep this page open.</p></div>{back}</div>;
  if (st.phase === 'sample') return <div className="r-wrap"><div className="card"><p className="mute">{st.team.name}</p><h1>Look at the big screen</h1><p>The host is showing an example of how to spot AI images.</p></div></div>;
  if (st.phase === 'done') return <div className="r-wrap"><div className="card score"><p className="mute">{st.team.name}</p><h1 style={{ color: 'var(--grn)' }}>Round finished</h1><div className="n">{st.correctCount} / {st.total}</div><p className="mute">correct picks</p></div></div>;
  if (!st.pair) return <div className="r-wrap"><div className="card"><h1>No question for your team</h1><p>Tell the host. No images are assigned to your team for question {st.qno}.</p></div></div>;

  const reveal = st.phase === 'reveal';
  const cls = (side) => {
    if (reveal) return st.aiPos === side ? ' ok' : st.chosen === side ? ' bad' : '';
    return sel === side ? ' on' : '';
  };
  const title = st.phase === 'question' ? 'Which image is AI generated?' : st.phase === 'explain' ? 'Explain your choice to the judges' : 'Answer';
  return (
    <div className="r-wrap">
      {zoom && <div className="r-zoom" onClick={() => setZoom(null)}><img src={`/api/round/img/${zoom}`} alt="" /></div>}
      <div className="bar">
        <div><div className="mute">{st.team.name}</div><b>Question {st.qno} of {st.total}</b></div>
        {st.endsAt && st.phase !== 'reveal' && <div className={'timer' + (left <= 10 ? ' low' : '')}>{fmt(left)}</div>}
      </div>
      <h2>{title}</h2>
      <div className="r-pair">
        {[['L', 'A', st.pair.l], ['R', 'B', st.pair.r]].map(([side, lab, t]) => (
          <div key={side} role="button" tabIndex={0} className={'r-opt' + cls(side) + (locked ? ' locked' : '')}
            onClick={() => pick(side)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') pick(side); }}>
            <img src={`/api/round/img/${t}`} alt={`Image ${lab}`} />
            <span className="lab">{lab}</span>
            {reveal && st.aiPos === side && <span className="tag">AI generated</span>}
            {reveal && st.aiPos !== side && <span className="tag">Real</span>}
            <button type="button" className="zoom" onClick={(e) => { e.stopPropagation(); setZoom(t); }}>Zoom</button>
          </div>
        ))}
      </div>
      {st.phase === 'question' && (<>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn pri big" disabled={!sel || busy || locked} onClick={submit}>{st.submitted ? 'Submitted' : left <= 0 ? "Time's up" : 'Submit'}</button>
        <p className="mute" style={{ textAlign: 'center' }}>{st.submitted ? 'Wait for the host. Be ready to explain your choice.' : 'Tap an image, then press Submit.'}</p>
      </>)}
      {st.phase === 'explain' && <p className="r-msg">Your pick: {sel === 'L' ? 'A' : sel === 'R' ? 'B' : 'none'}</p>}
      {reveal && <p className={'r-msg ' + (st.correct ? 'ok' : 'bad')}>{st.correct === null ? 'No answer' : st.correct ? 'Correct!' : 'Wrong'}</p>}
    </div>
  );
}
