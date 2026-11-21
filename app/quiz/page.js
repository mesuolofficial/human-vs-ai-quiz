'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const post = (url, body) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
const LETTERS = 'ABCDEFGHIJ';

export default function Quiz() {
  const router = useRouter();
  const [st, setSt] = useState(null);
  const [sel, setSel] = useState(null);
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const off = useRef(0);
  const fin = useRef(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/team/state', { cache: 'no-store' });
    if (r.status === 401) { router.replace('/'); return; }
    const d = await r.json();
    if (d.serverNow) off.current = d.serverNow - Date.now();
    setSt(d);
    setSel(d.selectedPos ?? null);
    fin.current = false;
  }, [router]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i); }, []);
  useEffect(() => {
    if (st && st.status === 'not_started' && !st.open) { const i = setInterval(load, 3000); return () => clearInterval(i); }
  }, [st, load]);

  const left = st && st.status === 'in_progress' ? Math.max(0, Math.ceil((st.endsAt - (now + off.current)) / 1000)) : 0;

  // Time is up: tell the server, then show the result.
  useEffect(() => {
    if (st && st.status === 'in_progress' && left <= 0 && !fin.current) {
      fin.current = true;
      post('/api/team/finish').then(() => setTimeout(load, 800));
    }
  }, [left, st, load]);

  async function start() {
    setBusy(true); setErr('');
    const r = await post('/api/team/start');
    if (!r.ok) { const d = await r.json().catch(() => ({})); setErr(d.error || 'Could not start'); }
    await load(); setBusy(false);
  }
  function choose(pos) {
    setSel(pos);
    post('/api/team/answer', { pos, submit: false });
  }
  async function next() {
    if (sel === null) return;
    setBusy(true);
    try {
      const r = await post('/api/team/answer', { pos: sel, submit: true });
      const d = await r.json().catch(() => ({}));
      if (d.state) { off.current = d.state.serverNow - Date.now(); setSt(d.state); setSel(null); fin.current = false; }
      else await load();
    } finally { setBusy(false); }
  }
  async function logout() { await post('/api/team/logout'); router.replace('/'); }

  if (!st) return <p className="mute">Loading...</p>;

  if (st.status === 'not_started') {
    return (
      <div className="narrow"><div className="card">
        <p className="mute">{st.team.name}</p>
        <h1>Ready to start?</h1>
        <p>{st.total} questions in {Math.round((st.duration / 60) * 10) / 10} minutes. Your timer starts when you press Start. Pick an answer and press Next. You cannot go back to a previous question.</p>
        {!st.open && <p className="mute">Waiting for the organizers to open the quiz...</p>}
        {err && <p className="err" role="alert">{err}</p>}
        <p><button className="btn pri big" disabled={!st.open || busy} onClick={start}>Start quiz</button></p>
        <p><button className="btn sm" onClick={logout}>Log out</button></p>
      </div></div>
    );
  }

  if (st.status === 'completed') {
    return (
      <div className="narrow">
        <div className="card score">
          <p className="mute">{st.team.name}</p>
          <h1 style={{ color: 'var(--grn)' }}>Completed</h1>
          <div className="n">{st.correct} / {st.total}</div>
          <p className="mute">correct answers</p>
        </div>
        {st.review && (
          <>
            <h2>Your answers</h2>
            {st.review.map((r) => (
              <div className="card" key={r.n} style={{ padding: 14, marginBottom: 10 }}>
                <div className="row sp"><b>{r.n}. {r.text}</b>
                  <span className={'chip ' + (r.status === 'correct' ? 'ok' : r.status === 'wrong' ? 'bad' : '')}>{r.status === 'correct' ? 'Correct' : r.status === 'wrong' ? 'Wrong' : 'Timeout'}</span></div>
                <p className="mute" style={{ margin: '6px 0 0' }}>Your answer: <b>{r.answer ?? 'Not answered'}</b> | Correct answer: <b>{r.correctAnswer}</b></p>
              </div>
            ))}
          </>
        )}
      </div>
    );
  }

  const q = st.question;
  return (
    <div className="narrow">
      <div className="bar">
        <div><div className="mute">{st.team.name}</div><b>Question {st.index + 1} of {st.total}</b></div>
        <div className={'timer' + (left <= 30 ? ' low' : '')} aria-live="off">{fmt(left)}</div>
      </div>
      <div className="track"><div style={{ width: `${(st.index / st.total) * 100}%` }} /></div>
      <div className="q">{q.text}{q.image && <img src={q.image} alt="" />}</div>
      <div className="opts">
        {q.options.map((o, i) => (
          <button key={i} className={'opt' + (sel === i ? ' on' : '')} onClick={() => choose(i)} aria-pressed={sel === i}>
            <span className="badge">{LETTERS[i]}</span>{o}
          </button>
        ))}
      </div>
      <button className="btn pri big" disabled={sel === null || busy} onClick={next}>{st.index + 1 === st.total ? 'Finish' : 'Next'}</button>
      <p className="mute" style={{ textAlign: 'center' }}>Your answer is saved when you press Next.</p>
    </div>
  );
}
