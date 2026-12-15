'use client';
import ScreenPicker from '@/components/ScreenPicker';
import { useCallback, useEffect, useState } from 'react';

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || 'Something went wrong');
  return d;
}
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const STATUS = { not_started: ['Not started', ''], in_progress: ['In progress', 'live'], completed: ['Completed', 'ok'] };

export default function Admin() {
  const [auth, setAuth] = useState(null);
  const [tab, setTab] = useState('Dashboard');
  useEffect(() => { api('/api/admin/settings').then(() => setAuth(true)).catch(() => setAuth(false)); }, []);
  if (auth === null) return <p className="mute">Loading...</p>;
  if (!auth) return <Login onDone={() => setAuth(true)} />;
  return (
    <div>
      <div className="tabs">
        {['Dashboard', 'Teams', 'Questions', 'Results'].map((t) => (
          <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>
        ))}
        <a className="tab" href="/admin/round" style={{ textDecoration: 'none' }}>AI Round</a>
        <a className="tab" href="/screen" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Public screen</a>
        <button className="tab" onClick={async () => { await api('/api/admin/login', 'DELETE'); setAuth(false); }}>Log out</button>
      </div>
      <ScreenPicker />
      {tab === 'Dashboard' && <Dashboard />}
      {tab === 'Teams' && <Teams />}
      {tab === 'Questions' && <Questions />}
      {tab === 'Results' && <Results />}
    </div>
  );
}

function Login({ onDone }) {
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  async function go(e) {
    e.preventDefault();
    try { await api('/api/admin/login', 'POST', { password: p }); onDone(); } catch (x) { setErr(x.message); }
  }
  return (
    <div className="narrow"><div className="card">
      <h1>Admin login</h1>
      <form onSubmit={go}>
        <label htmlFor="ap">Password</label>
        <input id="ap" type="password" value={p} onChange={(e) => setP(e.target.value)} autoComplete="current-password" />
        {err && <p className="err" role="alert">{err}</p>}
        <p><button className="btn dark big">Log in</button></p>
      </form>
    </div></div>
  );
}

function Dashboard() {
  const [m, setM] = useState(null);
  const [s, setS] = useState(null);
  const [, tick] = useState(0);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { try { setM(await api('/api/admin/monitor')); } catch {} }, []);
  useEffect(() => { load(); const i = setInterval(load, 3000); return () => clearInterval(i); }, [load]);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 1000); return () => clearInterval(i); }, []);
  useEffect(() => { api('/api/admin/settings').then(setS); }, []);

  async function save(patch) {
    const n = { ...s, ...patch };
    setS(n);
    try { await api('/api/admin/settings', 'PUT', n); setErr(''); } catch (x) { setErr(x.message); }
  }
  async function reset(body, msg) {
    if (!confirm(msg)) return;
    try { await api('/api/admin/reset', 'POST', body); load(); } catch (x) { setErr(x.message); }
  }
  const off = m ? m.now - Date.now() : 0;
  const left = (t) => (t.status === 'in_progress' ? Math.max(0, Math.ceil((new Date(t.ends_at).getTime() - (Date.now() + off)) / 1000)) : null);

  return (
    <div>
      <div className="stats">
        <div className="stat"><span className="mute">Teams</span><b>{m ? m.teams.length : '-'}</b></div>
        <div className="stat"><span className="mute">Questions</span><b>{m ? m.questionCount : '-'}</b></div>
        <div className="stat"><span className="mute">Completed</span><b>{m ? m.teams.filter((t) => t.status === 'completed').length : '-'}</b></div>
        <div className="stat"><span className="mute">Quiz</span><b style={{ color: s?.quiz_open ? 'var(--grn)' : 'var(--red)' }}>{s ? (s.quiz_open ? 'Open' : 'Closed') : '-'}</b></div>
      </div>
      <div className="grid2">
        <div className="card">
          <div className="row sp"><h2>Live monitor</h2><button className="btn red sm" onClick={() => reset({ all: true }, 'Reset ALL teams? This deletes every answer and timer.')}>Reset all teams</button></div>
          <div className="scroll"><table className="tbl">
            <thead><tr><th>Team</th><th>Status</th><th>Question</th><th>Time left</th><th>Correct</th><th></th></tr></thead>
            <tbody>
              {m && m.teams.map((t) => (
                <tr key={t.id}>
                  <td><b>{t.name}</b></td>
                  <td><span className={'chip ' + STATUS[t.status][1]}>{STATUS[t.status][0]}</span></td>
                  <td>{t.status === 'in_progress' ? `${t.current_index + 1} / ${t.total}` : t.status === 'completed' ? `${t.total} / ${t.total}` : '-'}</td>
                  <td>{left(t) !== null ? mmss(left(t)) : '-'}</td>
                  <td>{t.status === 'not_started' ? '-' : t.correct}</td>
                  <td><button className="btn sm" onClick={() => reset({ team_id: t.id }, `Reset ${t.name}?`)}>Reset</button></td>
                </tr>
              ))}
              {m && !m.teams.length && <tr><td colSpan="6" className="mute">No teams yet. Add them in the Teams tab.</td></tr>}
            </tbody>
          </table></div>
        </div>
        <div className="card">
          <h2>Quiz settings</h2>
          {s && (<>
            <label className="check"><input type="checkbox" checked={s.quiz_open} onChange={(e) => save({ quiz_open: e.target.checked })} />Quiz is open (teams can press Start)</label>
            <label htmlFor="dur">Time limit (minutes)</label>
            <input id="dur" type="number" min="0.5" step="0.5" defaultValue={s.duration_seconds / 60} onBlur={(e) => save({ duration_seconds: Math.round(Number(e.target.value) * 60) })} />
            <label htmlFor="qpt">Questions per team (picked at random from the bank, 0 = all)</label>
            <input id="qpt" type="number" min="0" step="1" defaultValue={s.questions_per_team ?? 0} onBlur={(e) => save({ questions_per_team: Math.max(0, Math.round(Number(e.target.value)) || 0) })} />
            <label className="check"><input type="checkbox" checked={s.shuffle_options} onChange={(e) => save({ shuffle_options: e.target.checked })} />Shuffle answer options too</label>
            <label className="check"><input type="checkbox" checked={s.show_review} onChange={(e) => save({ show_review: e.target.checked })} />Teams see their answer review</label>
            <label className="check"><input type="checkbox" checked={s.one_device} onChange={(e) => save({ one_device: e.target.checked })} />One device per team (new login signs out the old one)</label>
            <p className="mute">Changes apply to teams that start after you save. Reset a team to restart it.</p>
          </>)}
          {err && <p className="err" role="alert">{err}</p>}
        </div>
      </div>
    </div>
  );
}

function Teams() {
  const empty = { id: null, name: '', username: '', password: '' };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(empty);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { setRows((await api('/api/admin/teams')).teams); }, []);
  useEffect(() => { load(); }, [load]);
  async function save(e) {
    e.preventDefault(); setErr('');
    try { await api('/api/admin/teams', f.id ? 'PUT' : 'POST', f); setF(empty); load(); } catch (x) { setErr(x.message); }
  }
  async function del(t) {
    if (!confirm(`Delete ${t.name} and its answers?`)) return;
    await api('/api/admin/teams', 'DELETE', { id: t.id }); load();
  }
  return (
    <div className="grid2">
      <div className="card">
        <h2>{f.id ? 'Edit team' : 'Add team'}</h2>
        <form onSubmit={save}>
          <label htmlFor="tn">Team name</label>
          <input id="tn" type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
          <label htmlFor="tu">Username</label>
          <input id="tu" type="text" autoCapitalize="none" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} />
          <label htmlFor="tp">Password</label>
          <div className="row"><input id="tp" type="text" style={{ flex: 1 }} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
            <button type="button" className="btn sm" onClick={() => setF({ ...f, password: Math.random().toString(36).slice(2, 8) })}>Generate</button></div>
          {err && <p className="err" role="alert">{err}</p>}
          <div className="row" style={{ marginTop: 14 }}>
            <button className="btn pri">{f.id ? 'Save changes' : 'Add team'}</button>
            {f.id && <button type="button" className="btn" onClick={() => setF(empty)}>Cancel</button>}
          </div>
        </form>
      </div>
      <div className="card">
        <h2>Teams and logins</h2>
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Team</th><th>Username</th><th>Password</th><th></th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t.id}><td><b>{t.name}</b></td><td>{t.username}</td><td>{t.password}</td>
                <td><div className="row"><button className="btn sm" onClick={() => setF({ id: t.id, name: t.name, username: t.username, password: t.password })}>Edit</button>
                  <button className="btn red sm" onClick={() => del(t)}>Delete</button></div></td></tr>
            ))}
            {!rows.length && <tr><td colSpan="4" className="mute">No teams yet.</td></tr>}
          </tbody>
        </table></div>
      </div>
    </div>
  );
}

// Bulk format: blocks separated by a blank line. First line = question, next lines = options, put * before the correct one.
function parseBulk(t) {
  return t.split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((l) => l.length >= 3).map((l) => {
    const [text, ...o] = l;
    let ci = -1;
    const options = o.map((x, i) => { if (x.startsWith('*')) { ci = i; return x.slice(1).trim(); } return x; });
    return { text, options, correct_index: ci };
  });
}

function Questions() {
  const blank = { id: null, text: '', options: ['', '', '', ''], correct: 0 };
  const [rows, setRows] = useState([]);
  const [f, setF] = useState(blank);
  const [bulk, setBulk] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = useCallback(async () => { setRows((await api('/api/admin/questions')).questions); }, []);
  useEffect(() => { load(); }, [load]);

  const setOpt = (i, v) => setF({ ...f, options: f.options.map((o, j) => (j === i ? v : o)) });
  const addOpt = () => f.options.length < 10 && setF({ ...f, options: [...f.options, ''] });
  const delOpt = (i) => f.options.length > 2 && setF({ ...f, options: f.options.filter((_, j) => j !== i), correct: f.correct === i ? 0 : f.correct > i ? f.correct - 1 : f.correct });

  async function save(e) {
    e.preventDefault(); setErr(''); setMsg('');
    const body = { id: f.id, text: f.text, options: f.options, correct_index: f.correct };
    try { await api('/api/admin/questions', f.id ? 'PUT' : 'POST', body); setF(blank); load(); } catch (x) { setErr(x.message); }
  }
  async function del(q) {
    if (!confirm('Delete this question?')) return;
    await api('/api/admin/questions', 'DELETE', { id: q.id }); load();
  }
  async function importBulk() {
    setErr(''); setMsg('');
    const list = parseBulk(bulk);
    const bad = list.findIndex((q) => q.correct_index < 0);
    if (!list.length) return setErr('Nothing to import. Check the format below.');
    if (bad >= 0) return setErr(`Question ${bad + 1} has no correct answer. Put * before the correct option.`);
    try { const d = await api('/api/admin/questions', 'POST', { bulk: list }); setMsg(`${d.added} questions added.`); setBulk(''); load(); } catch (x) { setErr(x.message); }
  }

  return (
    <div className="grid2">
      <div>
        <div className="card">
          <h2>{f.id ? 'Edit question' : 'Add question'}</h2>
          <form onSubmit={save}>
            <label htmlFor="qt">Question</label>
            <textarea id="qt" style={{ minHeight: 80 }} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
            <label>Options (select the correct one)</label>
            {f.options.map((o, i) => (
              <div className="opt-edit" key={i}>
                <input type="radio" name="correct" checked={f.correct === i} onChange={() => setF({ ...f, correct: i })} aria-label={`Option ${i + 1} is correct`} />
                <input type="text" value={o} placeholder={`Option ${i + 1}`} onChange={(e) => setOpt(i, e.target.value)} />
                <button type="button" className="btn sm" onClick={() => delOpt(i)} disabled={f.options.length <= 2}>Remove</button>
              </div>
            ))}
            <div className="row">
              <button type="button" className="btn sm" onClick={addOpt} disabled={f.options.length >= 10}>Add option</button>
              <button type="button" className="btn sm" onClick={() => setF({ ...f, options: ['True', 'False'], correct: 0 })}>True / False</button>
            </div>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn pri">{f.id ? 'Save changes' : 'Add question'}</button>
              {f.id && <button type="button" className="btn" onClick={() => setF(blank)}>Cancel</button>}
            </div>
          </form>
        </div>
        <div className="card">
          <h2>Add many questions at once</h2>
          <p className="mute">Separate questions with a blank line. First line is the question, then one option per line. Put * before the correct option.</p>
          <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'Which computer beat Kasparov in 1997?\n*Deep Blue\nWatson\nAlphaGo\n\nAI can learn from data.\n*True\nFalse'} />
          <p><button className="btn dark" onClick={importBulk}>Import questions</button></p>
          {msg && <p style={{ color: 'var(--grn)', fontWeight: 600 }}>{msg}</p>}
        </div>
      </div>
      <div className="card">
        <h2>Questions ({rows.length})</h2>
        {rows.map((q, n) => (
          <div key={q.id} style={{ borderBottom: '1px solid var(--line)', padding: '10px 0' }}>
            <div className="row sp"><b>{n + 1}. {q.text}</b>
              <div className="row"><button className="btn sm" onClick={() => setF({ id: q.id, text: q.text, options: q.options, correct: q.correct_index })}>Edit</button>
                <button className="btn red sm" onClick={() => del(q)}>Delete</button></div></div>
            <div className="mute">{q.options.map((o, i) => (i === q.correct_index ? <b key={i} style={{ color: 'var(--grn)' }}>{o}</b> : <span key={i}>{o}</span>)).reduce((a, x) => (a ? [a, ' | ', x] : x), null)}</div>
          </div>
        ))}
        {!rows.length && <p className="mute">No questions yet.</p>}
        <p className="mute">Edit or delete questions only before the quiz starts. Reset teams first if you change questions after testing.</p>
      </div>
    </div>
  );
}

function Results() {
  const [rows, setRows] = useState([]);
  const [times, setTimes] = useState({}); // { teamName: { seconds, status } } from the API
  const [view, setView] = useState('board');
  const [team, setTeam] = useState('all');
  const load = useCallback(async () => {
    const d = await api('/api/admin/results');
    setRows(d.rows);
    setTimes(d.times || {});
  }, []);
  useEffect(() => { load(); }, [load]);

  const teams = [...new Set(rows.map((r) => r.team))];
  const shown = team === 'all' ? rows : rows.filter((r) => r.team === team);
  const cls = { Correct: 'ok', Wrong: 'bad', Timeout: '', Pending: 'live' };
  const secOf = (t) => (times[t] && typeof times[t].seconds === 'number' ? times[t].seconds : null);
  const totalAll = teams.reduce((a, t) => a + (secOf(t) || 0), 0);

  // Scoreboard: rows = questions, columns = teams
  const qs = [...new Map(rows.map((r) => [r.n, r])).values()].sort((a, b) => a.n - b.n);
  const cell = (t, n) => rows.find((r) => r.team === t && r.n === n);
  const score = (t) => rows.filter((r) => r.team === t && r.status === 'Correct').length;
  // Rank: more correct answers first, then less time (this breaks ties)
  const ranked = [...teams].sort((a, b) => score(b) - score(a) || (secOf(a) ?? 1e9) - (secOf(b) ?? 1e9));
  const rankOf = (t) => ranked.indexOf(t) + 1;
  const timeTxt = (t) => (secOf(t) === null ? '-' : mmss(secOf(t)));

  return (
    <div className="card">
      <div className="row sp">
        <h2>Detailed results</h2>
        <div className="row">
          <button className={'btn sm' + (view === 'board' ? ' dark' : '')} onClick={() => setView('board')}>Scoreboard</button>
          <button className={'btn sm' + (view === 'list' ? ' dark' : '')} onClick={() => setView('list')}>List</button>
          {view === 'list' && (
            <select value={team} onChange={(e) => setTeam(e.target.value)} style={{ width: 'auto' }} aria-label="Filter by team">
              <option value="all">All teams</option>{teams.map((t) => <option key={t}>{t}</option>)}
            </select>
          )}
          <button className="btn sm" onClick={load}>Refresh</button>
          <a className="btn sm dark" style={{ textDecoration: 'none' }} href="/api/admin/results?csv=1">Export CSV</a>
        </div>
      </div>

      <div className="stats" style={{ margin: '14px 0' }}>
        <div className="stat"><span className="mute">Teams</span><b>{teams.length}</b></div>
        <div className="stat"><span className="mute">Total time (all teams)</span><b>{totalAll ? mmss(totalAll) : '-'}</b></div>
      </div>

      {view === 'board' && (
        <div className="scroll"><table className="tbl">
          <thead>
            <tr>
              <th>Question</th>
              {ranked.map((t) => <th key={t}>{t}</th>)}
              <th>Correct answer</th>
            </tr>
          </thead>
          <tbody>
            {qs.map((q) => (
              <tr key={q.n}>
                <td><b>{q.n}.</b> {q.question}</td>
                {ranked.map((t) => {
                  const c = cell(t, q.n);
                  return (
                    <td key={t}>
                      {c ? (<><div>{c.answer || '-'}</div><span className={'chip ' + cls[c.status]}>{c.status}</span></>) : '-'}
                    </td>
                  );
                })}
                <td><b style={{ color: 'var(--grn)' }}>{q.correctAnswer}</b></td>
              </tr>
            ))}
            {!qs.length && <tr><td colSpan={ranked.length + 2} className="mute">No results yet. Teams appear here once they start.</td></tr>}
          </tbody>
          {!!qs.length && (
            <tfoot>
              <tr><td><b>Score</b></td>{ranked.map((t) => <td key={t}><b>{score(t)} / {qs.length}</b></td>)}<td></td></tr>
              <tr><td><b>Time consumed</b></td>{ranked.map((t) => <td key={t}><b>{timeTxt(t)}</b></td>)}<td><b>Total: {totalAll ? mmss(totalAll) : '-'}</b></td></tr>
              <tr><td><b>Rank</b> <span className="mute">(score, then less time)</span></td>{ranked.map((t) => <td key={t}><b>#{rankOf(t)}</b></td>)}<td></td></tr>
            </tfoot>
          )}
        </table></div>
      )}

      {view === 'list' && (
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Team</th><th>No.</th><th>Question</th><th>Team answer</th><th>Correct answer</th><th>Status</th><th>Team time</th></tr></thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={i}><td><b>{r.team}</b></td><td>{r.n}</td><td>{r.question}</td><td>{r.answer || '-'}</td><td>{r.correctAnswer}</td><td><span className={'chip ' + cls[r.status]}>{r.status}</span></td><td>{timeTxt(r.team)}</td></tr>
            ))}
            {!shown.length && <tr><td colSpan="7" className="mute">No results yet. Teams appear here once they start.</td></tr>}
          </tbody>
        </table></div>
      )}
    </div>
  );
}