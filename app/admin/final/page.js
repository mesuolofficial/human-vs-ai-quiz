'use client';
import '../../round.css';
import ScreenPicker from '@/components/ScreenPicker';
import { useCallback, useEffect, useState } from 'react';

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status });
  return d;
}
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

export default function FinalAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [auth, setAuth] = useState(true);
  const load = useCallback(async () => {
    try { const x = await api('/api/admin/final'); setD({ ...x, off: x.now - Date.now() }); setErr(''); }
    catch (e) { if (e.status === 401) setAuth(false); else setErr(e.message); }
  }, []);
  useEffect(() => { load(); const i = setInterval(load, 2000); return () => clearInterval(i); }, [load]);

  if (!auth) return <div className="narrow card"><h1>Admin login needed</h1><p><a className="btn dark" href="/admin" style={{ textDecoration: 'none' }}>Go to admin login</a></p></div>;
  return (
    <div>
      <div className="tabs">
        <a className="tab" href="/admin" style={{ textDecoration: 'none' }}>Admin</a>
        <a className="tab" href="/admin/round" style={{ textDecoration: 'none' }}>AI Round</a>
        <button className="tab on">Final</button>
        <a className="tab" href="/screen" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Public screen</a>
      </div>
      <ScreenPicker />
      {err && <div className="card"><p className="err">{err}</p></div>}
      {d && <Host d={d} reload={load} />}
    </div>
  );
}

function Host({ d, reload }) {
  const st = d.state;
  const [busy, setBusy] = useState(false);
  const [secs, setSecs] = useState(null);
  const [add, setAdd] = useState('');
  const [msg, setMsg] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(i); }, []);
  useEffect(() => { if (secs === null) setSecs(st.seconds); }, [st, secs]);

  const act = d.questions.filter((q) => q.active);
  const teamIdx = d.teams.findIndex((t) => t.id === st.team_id);
  const cur = teamIdx >= 0 ? act[teamIdx * 2 + (st.step - 1)] : null;
  const left = st.phase === 'running' && st.ends_at ? Math.max(0, Math.ceil((new Date(st.ends_at).getTime() - (Date.now() + d.off)) / 1000)) : st.phase === 'timeup' ? 0 : st.seconds;

  async function run(action, extra) {
    setBusy(true);
    try { await api('/api/admin/final', 'POST', { action, ...extra }); await reload(); } catch (e) { alert(e.message); }
    setBusy(false);
  }
  async function saveSecs() { try { await api('/api/admin/final', 'PUT', { seconds: Number(secs) }); await reload(); } catch (e) { alert(e.message); } }
  async function toggle(q) { await api('/api/admin/final/questions', 'PUT', { id: q.id, active: !q.active }); reload(); }
  async function del(q) { if (confirm('Delete this question?')) { await api('/api/admin/final/questions', 'DELETE', { id: q.id }); reload(); } }
  async function addMany() {
    setMsg('');
    try { const r = await api('/api/admin/final/questions', 'POST', { text: add }); setMsg(`${r.added} questions added (switched off, tick them to use).`); setAdd(''); reload(); } catch (e) { setMsg(e.message); }
  }
  const phaseLabel = { idle: 'Nothing on the screen', question: 'Question shown, timer not started', running: 'Timer running', timeup: 'Time is up' }[st.phase];

  return (
    <div className="grid2">
      <div className="card">
        <h2>Final round host</h2>
        <p className="mute">Pick a team: its first question appears on the big screen. Ask the team to answer or skip. Start the timer to let it answer. If it skips, the second question is shown and must be answered. There is no way back to the first question.</p>
        <div className="row">
          {d.teams.map((t) => (
            <button key={t.id} className={'btn' + (st.team_id === t.id ? ' dark' : '')} disabled={busy} onClick={() => run('show', { team_id: t.id })}>{t.name}</button>
          ))}
        </div>
        <div className="card" style={{ marginTop: 14, background: '#F6F8F4' }}>
          <p className="mute" style={{ margin: 0 }}>{phaseLabel}</p>
          {st.team_id && <>
            <p style={{ margin: '6px 0' }}><b>{d.teams[teamIdx] ? d.teams[teamIdx].name : ''}</b> | Question {st.step} of 2 | <b style={{ fontSize: 24 }}>{mmss(left)}</b></p>
            <p style={{ margin: 0 }}>{cur ? cur.text : 'No question is assigned to this team (switch on more questions).'}</p>
          </>}
        </div>
        <div className="row" style={{ marginTop: 14 }}>
          <button className="btn pri" disabled={busy || st.phase !== 'question'} onClick={() => run('start')}>Start timer ({mmss(st.seconds)})</button>
          <button className="btn" disabled={busy || !(st.phase === 'question' && st.step === 1)} onClick={() => run('skip')}>Skip: show next question</button>
          <button className="btn" disabled={busy || st.phase !== 'running'} onClick={() => run('stop')}>Stop timer</button>
          <button className="btn red" disabled={busy || !st.team_id} onClick={() => { if (confirm('Go back to this team first question? Use only to fix a mistake.')) run('restart'); }}>Restart turn</button>
          <button className="btn" disabled={busy || st.phase === 'idle'} onClick={() => run('end')}>End turn (clear screen)</button>
        </div>
        <label htmlFor="fs">Timer length (seconds)</label>
        {secs !== null && <input id="fs" type="number" min="10" max="600" value={secs} onChange={(e) => setSecs(e.target.value)} onBlur={saveSecs} />}
        <p className="mute">The screen switches to the final round by itself when you pick a team (Big screen: Auto). Use the Big screen bar above to force another view.</p>
      </div>
      <div className="card">
        <h2>Questions</h2>
        <p className="mute">Team 1 gets the 1st and 2nd switched-on question, team 2 the 3rd and 4th, and so on. Switched on: <b>{act.length}</b> (needed for {d.teams.length} teams: {d.teams.length * 2}).</p>
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Use</th><th>Question</th><th></th></tr></thead>
          <tbody>
            {d.questions.map((q) => (
              <tr key={q.id}>
                <td><input type="checkbox" checked={q.active} onChange={() => toggle(q)} aria-label={`Use question ${q.position}`} style={{ width: 20, height: 20 }} /></td>
                <td>{q.text}</td>
                <td><button className="btn red sm" onClick={() => del(q)}>Delete</button></td>
              </tr>))}
            {!d.questions.length && <tr><td colSpan="3" className="mute">No questions yet.</td></tr>}
          </tbody>
        </table></div>
        <h2 style={{ marginTop: 16 }}>Which team gets which</h2>
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Team</th><th>First question</th><th>If it skips</th></tr></thead>
          <tbody>{d.teams.map((t, k) => (<tr key={t.id}><td><b>{t.name}</b></td><td>{act[k * 2] ? act[k * 2].text : '-'}</td><td>{act[k * 2 + 1] ? act[k * 2 + 1].text : '-'}</td></tr>))}</tbody>
        </table></div>
        <label htmlFor="am">Add questions (one per line)</label>
        <textarea id="am" style={{ minHeight: 90 }} value={add} onChange={(e) => setAdd(e.target.value)} />
        <p><button className="btn dark" disabled={!add.trim()} onClick={addMany}>Add questions</button> {msg && <span className="mute">{msg}</span>}</p>
      </div>
    </div>
  );
}
