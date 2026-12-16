'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Pusher from 'pusher-js';
import '../round.css';
import './screen.css';

const KEY = process.env.NEXT_PUBLIC_PUSHER_KEY;
const CLUSTER = process.env.NEXT_PUBLIC_PUSHER_CLUSTER;
const LETTERS = 'ABCDEFGHIJ';
const COLORS = ['#1fae5b', '#e0362c', '#f4f4f4', '#8fd694'];
const fmt = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const ordinal = (n) => ['1ST', '2ND', '3RD', '4TH'][n] || `${n + 1}TH`;
const shortName = (n) => n.replace(/^Team\s+/i, '');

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

const secsLeft = (endsAt, now) => (endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : 0);

export default function Screen() {
  const [blocks, setBlocks] = useState([]);
  const [flash, setFlash] = useState({});
  const [round, setRound] = useState(null);
  const [fin, setFin] = useState(null);
  const [mode, setMode] = useState('auto');
  const [quizSeconds, setQuizSeconds] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [fs, setFs] = useState(false);
  const [hideOver, setHideOver] = useState(false);
  const off = useRef(0);
  const ref = useRef([]);
  ref.current = blocks;

  // Full screen needs a click or key press (browser rule): button at the bottom right, key F, or double click.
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
      setRound(d.round || null); setFin(d.final || null); setMode(d.mode || 'auto'); setQuizSeconds(d.quizSeconds || 0);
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
        if (d.type === 'rstate') { setRound(d.round ?? null); setFin(d.final ?? null); if (d.mode) setMode(d.mode); return; }
        if (d.type === 'rpatch') {
          setRound((r) => (r && r.teams ? { ...r, teams: r.teams.map((t) => (t.id === d.id ? { ...t, chosen: d.chosen, submitted: d.submitted } : t)) } : r));
          return;
        }
        if (d.type === 'all') { setBlocks(d.blocks); return; }
        if (d.type === 'patch') {
          setBlocks((prev) => prev.map((x) => (x.id === d.id && x.ts <= d.ts ? { ...x, selectedPos: d.selectedPos, ts: d.ts } : x)));
          return;
        }
        if (d.type !== 'block') return;
        const b = d.block;
        const prev = ref.current.find((x) => x.id === b.id);
        if (!prev || prev.ts <= b.ts) { const fl = makeFlash(prev, b, d.flash); if (fl) showFlash(b.id, fl); }
        setBlocks((cur) => {
          const old = cur.find((x) => x.id === b.id);
          if (!old) return [...cur, b].sort((x, y) => x.id - y.id);
          if (old.ts > b.ts) return cur;
          const nb = { ...b };
          // The quick event does not carry everything: keep what we already know.
          if (nb.startedAt == null) nb.startedAt = old.startedAt;
          if (nb.duration == null) nb.duration = old.duration;
          if (!nb.results || !nb.results.length) {
            const r = old.results ? [...old.results] : [];
            if (d.flash && old.status === 'in_progress') r[old.index] = d.flash.result === 'correct' ? 'c' : 'w';
            nb.results = r;
          }
          if (nb.status === 'completed' && typeof nb.usedSeconds !== 'number' && nb.startedAt && nb.endsAt) {
            nb.usedSeconds = Math.max(0, Math.round((Math.min(Date.now() + off.current, nb.endsAt) - nb.startedAt) / 1000));
          }
          return cur.map((x) => (x.id === b.id ? nb : x));
        });
      });
    }
    return () => { clearInterval(poll); if (pusher) pusher.disconnect(); };
  }, [load, showFlash]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(i); }, []);

  const t = now + off.current;
  // Which view: the host can force one, otherwise the final round, then the AI round, then the quiz.
  const view = mode === 'quiz' ? 'quiz' : mode === 'final' ? 'final' : mode === 'round' || mode === 'board' ? 'round'
    : fin ? 'final' : round ? 'round' : 'quiz';

  // Header clock
  let clock = null;
  if (view === 'quiz') {
    const live = blocks.filter((b) => b.status === 'in_progress' && b.endsAt);
    const allDone = blocks.length > 0 && blocks.every((b) => b.status === 'completed');
    const secs = live.length ? Math.max(...live.map((b) => secsLeft(b.endsAt, t))) : allDone ? 0 : quizSeconds;
    clock = { label: 'Time remaining', secs, total: quizSeconds || secs || 1 };
  } else if (view === 'round' && round && (round.phase === 'question' || round.phase === 'explain') && round.endsAt) {
    clock = round.phase === 'question'
      ? { label: 'Select the AI image', secs: secsLeft(round.endsAt, t), total: round.selectSeconds || 30 }
      : { label: 'Explain to the judges', secs: secsLeft(round.endsAt, t), total: round.explainSeconds || 60 };
  }
  const pct = clock ? Math.max(0, Math.min(100, (clock.secs / clock.total) * 100)) : 0;
  const cls = clock ? (clock.secs <= 10 ? ' crit' : clock.secs <= 30 ? ' warn' : '') : '';

  // Quiz ranking: more correct first, then less time used.
  const ranked = blocks.map((b, i) => ({ b, i })).sort((x, y) => (y.b.correct - x.b.correct)
    || ((x.b.status === 'completed' ? x.b.usedSeconds ?? 9e9 : 9e9) - (y.b.status === 'completed' ? y.b.usedSeconds ?? 9e9 : 9e9)) || x.i - y.i);
  const anyScore = ranked.length > 0 && ranked[0].b.correct > 0;
  const allDone = blocks.length > 0 && blocks.every((b) => b.status === 'completed');
  useEffect(() => { if (!allDone) setHideOver(false); }, [allDone]);

  return (
    <div className="sc" onDoubleClick={toggleFs}>
      <header className="sc-hdr">
        <div className="sc-brand">
          <img src="/ais.png" alt="Afghan Initiative Society" />
          <div><h1>Human <span>vs</span> AI</h1><p>Afghan Initiative Society, University of Lahore</p></div>
        </div>
        <div className={'sc-clock' + cls}>
          {clock && (<><div className="label">{clock.label}</div><div className="time">{fmt(clock.secs)}</div><div className="bar"><i style={{ width: pct + '%' }} /></div></>)}
        </div>
        <div className="sc-uol"><img src="/uol.png" alt="University of Lahore" /></div>
      </header>
      <div className="sc-flag"><i /><i /><i /></div>
      <main className="sc-main">
        {view === 'quiz' && (
          <div className="sc-grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, blocks.length || 4))}, 1fr)` }}>
            {!blocks.length && <p className="sc-idle">No teams yet</p>}
            {blocks.map((b, i) => {
              const r = ranked.findIndex((x) => x.b.id === b.id);
              return <TeamCard key={b.id} b={b} i={i} rankLabel={anyScore ? ordinal(r) : `#${i + 1}`} leader={anyScore && r === 0} fl={flash[b.id]} now={t} />;
            })}
          </div>
        )}
        {view === 'round' && (round ? <RoundView round={round} now={t} blocks={blocks} /> : <div className="sc-idle">Spot the AI Image starts soon</div>)}
        {view === 'final' && (fin ? <FinalView f={fin} now={t} /> : <div className="sc-idle">The final round starts soon</div>)}
      </main>
      <footer className="sc-foot">This software is developed by <b>Badar Ahmad</b>, President MES 2026-2027, University of Lahore</footer>
      {view === 'quiz' && allDone && !hideOver && (
        <div className="sc-over" onClick={() => setHideOver(true)}>
          <div className="box"><small>Final results</small><h2>Quiz complete</h2>
            <ol>{ranked.map(({ b, i }, k) => (
              <li key={b.id}><span>{k + 1}</span><img src={`/teams/${i + 1}.webp`} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden'; }} /><span>{b.name}</span>
                <span className="t">{typeof b.usedSeconds === 'number' ? fmt(b.usedSeconds) : ''}</span><span className="s">{b.correct}</span></li>))}</ol>
          </div>
        </div>
      )}
      {!fs && <button className="sc-fsbtn" onClick={toggleFs} aria-label="Full screen">Full screen (F)</button>}
    </div>
  );
}

function TeamCard({ b, i, rankLabel, leader, fl, now }) {
  const [noImg, setNoImg] = useState(false);
  const live = b.status === 'in_progress';
  const done = b.status === 'completed';
  const left = live ? secsLeft(b.endsAt, now) : 0;
  const status = fl ? (fl.result === 'correct' ? 'correct' : 'wrong') : live ? 'answering' : done ? 'done' : 'idle';
  const STATUS = { idle: 'Waiting', answering: 'Answering', correct: 'Correct', wrong: 'Wrong', done: 'Finished' };
  const q = fl ? fl.question : live ? b.question : null;
  const sel = fl ? fl.selectedPos : b.selectedPos;
  const total = b.total || 30;
  const res = b.results || [];
  const answered = res.filter(Boolean).length;
  const qn = fl ? (done ? total : b.index) : live ? b.index + 1 : done ? total : 0;
  const used = usedSecs(b, left, now);
  const info = [live ? `Time ${fmt(left)}` : done && used !== null ? `Time taken ${fmt(used)}` : '', answered ? `${Math.round((b.correct / answered) * 100)}% accuracy` : ''].filter(Boolean).join('  |  ');
  return (
    <section className={'sc-team ' + status + (leader ? ' leader' : '')} style={{ '--c': COLORS[i % COLORS.length] }}>
      <div className="sc-photo">
        {!noImg && <img src={`/teams/${i + 1}.webp`} alt={b.name} onError={() => setNoImg(true)} />}
        {noImg && <div className="fb">{shortName(b.name)[0]}</div>}
        <div className="sc-rank">{rankLabel}</div>
        <div className="sc-status">{STATUS[status]}</div>
      </div>
      <div className="sc-info">
        <div><div className="tag">Team</div><h2>{shortName(b.name)}</h2></div>
        <div className="sc-score"><b>{b.correct}</b><small>Score</small></div>
      </div>
      <div className="sc-progress">
        <div className="row"><span>Question <strong>{qn}</strong> of {total}</span><span>{info}</span></div>
        <div className="sc-segs" style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}>
          {Array.from({ length: total }, (_, k) => (
            <i key={k} className={res[k] === 'c' ? 'c' : res[k] === 'w' ? 'w' : k === qn - 1 && (live || fl) ? 'now' : ''} />))}
        </div>
      </div>
      <div className="sc-qa">
        {q ? (<>
          <div className="sc-q">{q.text}</div>
          <div className="sc-opts">
            {q.options.map((o, k) => {
              const c = fl ? (k === sel ? (fl.result === 'correct' ? ' right' : ' miss') : '') : (k === sel ? ' sel' : '');
              return <div key={k} className={'sc-opt' + c}><span className="k">{LETTERS[k]}</span><span>{o}</span></div>;
            })}
          </div>
        </>) : done ? <div className="sc-idle">Completed<b>{b.correct} / {total}</b></div> : <div className="sc-idle">Waiting to start</div>}
      </div>
    </section>
  );
}

function FinalView({ f, now }) {
  const left = f.phase === 'running' ? secsLeft(f.endsAt, now) : f.phase === 'timeup' ? 0 : f.seconds;
  const state = f.phase === 'question' ? 'Get ready' : left > 0 ? 'Time is running' : "Time's up";
  return (
    <div className="sc-final">
      <div className="sc-final-bg" aria-hidden="true">
        <img src={`/teams/${f.teamIndex + 1}.webp`} alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
      </div>
      <div className="sc-final-body">
        <div className="tag">Final round</div>
        <div className="who"><h2>{f.teamName}</h2></div>
        <div className="step">Question {f.step} of 2{f.step === 2 ? ' (the first question was skipped)' : ''}</div>
        <div className="fq">{f.question || 'No question is assigned to this team yet.'}</div>
        <div className={'ft' + (f.phase !== 'question' && left <= 10 ? ' crit' : '')}>{fmt(left)}</div>
        <div className="fs">{state}</div>
      </div>
    </div>
  );
}

// "Spot the AI image" round: sample, then each team's own pair in the same card layout as the quiz, then reveal and results.
function RoundView({ round, now, blocks }) {
  const url = (t) => `/api/round/img/${t}`;
  const LAB = { L: 'A', R: 'B' };

  if (round.phase === 'wait') {
    return <div className="sc-idle">Spot the AI Image starts soon</div>;
  }

  if (round.phase === 'sample') {
    const s = round.sample;
    return (
      <div className="rv">
        <div className="rv-top"><div className="rv-title">Example: which image is AI generated?</div><span className="chip">Example {round.sampleNo}</span></div>
        {s ? (<>
          <div className="rv-sample">
            {['L', 'R'].map((side) => (
              <div key={side} className={'rv-img' + (s.aiPos && s.aiPos === side ? ' ok' : '')}>
                <img src={url(side === 'L' ? s.l : s.r)} alt="" /><span className="lab">{LAB[side]}</span>
                {s.aiPos && <span className={'rv-tag ' + (s.aiPos === side ? 'ai' : 'real')}>{s.aiPos === side ? 'AI generated' : 'Real'}</span>}
              </div>))}
          </div>
          {s.note && <div className="rv-note">{s.note}</div>}
        </>) : <p className="mute">No sample image for this step.</p>}
      </div>
    );
  }

  if (round.phase === 'done') {
    return (
      <div className="rv">
        <div className="rv-top"><div className="rv-title">Round finished</div></div>
        <table className="rv-board"><thead><tr><th>Rank</th><th>Team</th><th>Correct picks</th><th>Judges marks</th></tr></thead>
          <tbody>{(round.board || []).map((t) => <tr key={t.id}><td>#{t.rank}</td><td>{t.name}</td><td>{t.correct} / {round.total}</td><td>{t.marks}</td></tr>)}</tbody></table>
      </div>
    );
  }

  const rev = round.phase === 'reveal';
  const gridCols = `repeat(${Math.max(1, Math.min(4, round.teams.length || 4))}, 1fr)`;
  return (
    <div className="rv">
      <div className="rv-top">
        <div className="rv-title">
          {round.phase === 'question' ? 'Select the AI generated image' : round.phase === 'explain' ? 'Explain your choice to the judges' : 'Answer'}
          <span className="mute">  |  Question {round.qno} of {round.total}</span>
        </div>
      </div>
      <div className="sc-grid" style={{ gridTemplateColumns: gridCols }}>
        {round.teams.map((t, idx) => {
          const bIdx = blocks && blocks.length ? blocks.findIndex((b) => b.id === t.id) : -1;
          const photoIdx = bIdx >= 0 ? bIdx : idx;
          const statusText = rev
            ? (t.correct === null ? 'No answer' : t.correct ? 'Correct' : 'Wrong')
            : t.submitted ? 'Submitted' : t.chosen ? 'Selected' : 'Thinking';
          const cardCls = rev
            ? (t.correct === true ? 'correct' : t.correct === false ? 'wrong' : 'idle')
            : t.submitted ? 'done' : t.chosen ? 'answering' : 'idle';
          return (
            <section key={t.id} className={'sc-team ' + cardCls} style={{ '--c': COLORS[photoIdx % COLORS.length] }}>
              <div className="sc-photo">
                <img src={`/teams/${photoIdx + 1}.webp`} alt={t.name} onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                <div className="sc-rank">Q{round.qno}</div>
                <div className="sc-status">{statusText}</div>
              </div>
              <div className="sc-info">
                <div><div className="tag">Team</div><h2>{shortName(t.name)}</h2></div>
                <div className="sc-score">
                  <b>{t.chosen ? LAB[t.chosen] : '-'}</b>
                  <small>Pick</small>
                </div>
              </div>
              <div className="sc-progress">
                <div className="row">
                  <span>Question <strong>{round.qno}</strong> of {round.total}</span>
                  <span>{round.phase === 'question' ? 'Pick A or B' : round.phase === 'explain' ? 'Explaining to judges' : rev ? (t.correct ? 'Correct pick' : t.correct === false ? 'Wrong pick' : '') : ''}</span>
                </div>
              </div>
              <div className="sc-qa">
                {t.l ? (
                  <div className="sc-pair">
                    {['L', 'R'].map((side) => {
                      const imgCls = rev
                        ? (t.aiPos === side ? ' ok' : t.chosen === side ? ' bad' : '')
                        : (t.chosen === side ? ' on' : '');
                      return (
                        <div key={side} className={'sc-pimg' + imgCls}>
                          <img src={url(side === 'L' ? t.l : t.r)} alt="" />
                          <span className="lab">{LAB[side]}</span>
                          {rev && <span className={'rv-tag ' + (t.aiPos === side ? 'ai' : 'real')}>{t.aiPos === side ? 'AI generated' : 'Real'}</span>}
                        </div>
                      );
                    })}
                  </div>
                ) : <div className="sc-idle">No images assigned</div>}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}