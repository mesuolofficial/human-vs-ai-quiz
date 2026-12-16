'use client';
import '../../round.css';
import ScreenPicker from '@/components/ScreenPicker';
import { useCallback, useEffect, useRef, useState } from 'react';

async function api(url, method = 'GET', body) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(d.error || 'Something went wrong'), { status: r.status });
  return d;
}
const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
const QN = 5, SN = 3;
const PHASE = { idle: 'Not started', sample: 'Showing sample', question: 'Teams are choosing', explain: 'Explanations to judges', reveal: 'Answer revealed', done: 'Finished' };

// Resize in the browser: removes metadata and makes both images the same format and similar size.
async function shrink(file) {
  const bmp = await createImageBitmap(file);
  const sc = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85));
  const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  return { data, mime: 'image/jpeg', url: URL.createObjectURL(blob) };
}

export default function RoundAdmin() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState('');
  const [auth, setAuth] = useState(true);
  const [tab, setTab] = useState('Host');
  const load = useCallback(async () => {
    try { const x = await api('/api/admin/round'); setD({ ...x, off: x.now - Date.now() }); setErr(''); }
    catch (e) { if (e.status === 401) setAuth(false); else setErr(e.message); }
  }, []);
  useEffect(() => { load(); const i = setInterval(load, 2000); return () => clearInterval(i); }, [load]);

  if (!auth) return <div className="narrow card"><h1>Admin login needed</h1><p><a className="btn dark" href="/admin" style={{ textDecoration: 'none' }}>Go to admin login</a></p></div>;
  return (
    <div>
      <div className="tabs">
        <a className="tab" href="/admin" style={{ textDecoration: 'none' }}>Admin</a>
        {['Host', 'Pairs', 'Marks'].map((t) => <button key={t} className={'tab' + (tab === t ? ' on' : '')} onClick={() => setTab(t)}>{t}</button>)}
        <a className="tab" href="/admin/final" style={{ textDecoration: 'none' }}>Final</a>
        <a className="tab" href="/screen" target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>Public screen</a>
      </div>
      <ScreenPicker />
      {err && <div className="card"><p className="err">{err}</p></div>}
      {d && tab === 'Host' && <Host d={d} reload={load} />}
      {d && tab === 'Pairs' && <Pairs d={d} reload={load} />}
      {d && tab === 'Marks' && <Marks />}
    </div>
  );
}

function Host({ d, reload }) {
  const st = d.state;
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const [cfg, setCfg] = useState(null);
  useEffect(() => { const i = setInterval(() => tick((x) => x + 1), 500); return () => clearInterval(i); }, []);
  useEffect(() => { if (!cfg) setCfg({ select_seconds: st.select_seconds, explain_seconds: st.explain_seconds, max_marks: st.max_marks }); }, [st, cfg]);

  const samples = d.pairs.filter((p) => p.team_id === null).map((p) => p.qno).sort((a, b) => a - b);
  const qnos = [...new Set(d.pairs.filter((p) => p.team_id !== null).map((p) => p.qno))].sort((a, b) => a - b);
  const left = st.ends_at ? Math.max(0, Math.ceil((new Date(st.ends_at).getTime() - (Date.now() + d.off)) / 1000)) : null;
  const nextS = samples.find((n) => n > st.sample_no);
  const nextQ = qnos.find((n) => n > st.qno);
  let label = null;
  if (st.phase === 'idle') label = samples.length ? 'Show sample 1' : qnos.length ? `Start question ${qnos[0]}` : null;
  else if (st.phase === 'sample') label = !st.sample_revealed ? 'Reveal sample answer' : nextS !== undefined ? `Show sample ${nextS}` : qnos.length ? `Start question ${qnos[0]}` : null;
  else if (st.phase === 'question') label = 'Start explanations';
  else if (st.phase === 'explain') label = 'Reveal answers';
  else if (st.phase === 'reveal') label = nextQ !== undefined ? `Next: question ${nextQ}` : 'Finish round';

  async function act(action, extra) {
    if (action === 'reset' && !confirm('Reset the round? This deletes all picks and judge marks.')) return;
    setBusy(true);
    try { await api('/api/admin/round', 'POST', { action, ...extra }); await reload(); } catch (e) { alert(e.message); }
    setBusy(false);
  }
  async function saveCfg() { try { await api('/api/admin/round', 'PUT', cfg); await reload(); } catch (e) { alert(e.message); } }
  const live = (id) => d.live.find((x) => x.team_id === id);
  const hasPair = (id) => d.pairs.some((p) => p.team_id === id && p.qno === st.qno);
  const inQ = ['question', 'explain', 'reveal'].includes(st.phase);
  const done = inQ ? d.teams.filter((t) => live(t.id) && live(t.id).submitted).length : 0;

  return (
    <div className="grid2">
      <div className="card">
        <h2>Host console</h2>
        <p><span className={'chip ' + (st.phase === 'idle' ? '' : 'live')}>{PHASE[st.phase]}</span> {inQ && <b>&nbsp;Question {st.qno}</b>} {left !== null && <b style={{ fontSize: 28 }}>&nbsp;{mmss(left)}</b>}</p>
        <div className="row">
          <button className="btn pri" disabled={!label || busy} onClick={() => act('advance')}>{label || 'Nothing to do'}</button>
          {st.phase === 'question' && <button className="btn" disabled={busy} onClick={() => act('lock')}>Lock picks now</button>}
          {(st.phase === 'question' || st.phase === 'explain') && <button className="btn" disabled={busy} onClick={() => act('extend')}>+15 s</button>}
          {st.phase !== 'idle' && <button className="btn" disabled={busy} onClick={() => act('stop')}>Back to waiting</button>}
          <button className="btn red" disabled={busy} onClick={() => act('reset')}>Reset round</button>
        </div>
        {inQ && <p className="mute">{done} of {d.teams.length} teams have submitted.</p>}
        <p className="mute">Order: sample(s), question timer, all teams submit, explanations to the judges, reveal, next question. Use Back to waiting only to pause.</p>
        <h2 style={{ marginTop: 18 }}>Timers and marks</h2>
        {cfg && (<>
          <label htmlFor="ss">Question timer (seconds)</label><input id="ss" type="number" min="5" value={cfg.select_seconds} onChange={(e) => setCfg({ ...cfg, select_seconds: e.target.value })} onBlur={saveCfg} />
          <label htmlFor="es">Explanation timer (seconds)</label><input id="es" type="number" min="5" value={cfg.explain_seconds} onChange={(e) => setCfg({ ...cfg, explain_seconds: e.target.value })} onBlur={saveCfg} />
          <label htmlFor="mm">Maximum judge marks per question</label><input id="mm" type="number" min="1" value={cfg.max_marks} onChange={(e) => setCfg({ ...cfg, max_marks: e.target.value })} onBlur={saveCfg} />
        </>)}
      </div>
      <div className="card">
        <h2>Teams{inQ ? ` (question ${st.qno})` : ''}</h2>
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Team</th><th>Images</th><th>Pick</th><th>Status</th></tr></thead>
          <tbody>
            {d.teams.map((t) => { const l = live(t.id); return (
              <tr key={t.id}><td><b>{t.name}</b></td>
                <td>{inQ ? (hasPair(t.id) ? <span className="chip ok">Assigned</span> : <span className="chip bad">Missing</span>) : '-'}</td>
                <td>{inQ && l && l.chosen ? (l.chosen === 'L' ? 'A' : 'B') : '-'}</td>
                <td>{inQ ? (l && l.submitted ? <span className="chip ok">Submitted</span> : l && l.chosen ? <span className="chip live">Selected</span> : <span className="chip">Waiting</span>) : '-'}</td></tr>); })}
          </tbody>
        </table></div>
      </div>
      <div className="card">
        <h2>Clean up after testing</h2>
        <p className="mute">Use these before the real event to remove test data. Quiz data is separate: use Reset all teams on the Admin dashboard for that.</p>
        <div className="row">
          <button className="btn" disabled={busy} onClick={() => { if (confirm('Clear all judge marks? Picks stay.')) act('clear_marks'); }}>Clear judge marks only</button>
          <button className="btn red" disabled={busy} onClick={() => act('reset')}>Reset picks and marks (keep images)</button>
          <button className="btn red" disabled={busy} onClick={() => { if (confirm('Delete ALL image pairs (samples and teams), every pick and every mark? You will need to upload the pairs again.')) act('delete_pairs'); }}>Delete all pairs and images</button>
        </div>
      </div>
    </div>
  );
}

function Pairs({ d, reload }) {
  const [edit, setEdit] = useState(null);
  const rows = [{ id: null, name: 'Samples (shown on the big screen first)', n: SN }, ...d.teams.map((t) => ({ id: t.id, name: t.name, n: QN }))];
  const pairOf = (id, q) => d.pairs.find((p) => p.team_id === id && p.qno === q);
  return (
    <div>
      <div className="card">
        <h2>Image pairs</h2>
        <p className="mute">One pair per team per question: one AI generated image and one real image. Click a cell to add or replace a pair. Green border = the AI image (you can see it, teams cannot).</p>
        <div className="scroll"><table className="tbl">
          <thead><tr><th>Team</th>{[...Array(QN)].map((_, i) => <th key={i}>Q{i + 1}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={String(r.id)}><td><b>{r.name}</b></td>
                {[...Array(QN)].map((_, i) => {
                  const q = i + 1;
                  if (q > r.n) return <td key={q} />;
                  const p = pairOf(r.id, q);
                  return (
                    <td key={q} className="pcell" onClick={() => setEdit({ team_id: r.id, qno: q, name: r.name, existing: p })}>
                      {p ? (<div className="thumbs"><img className={'thumb' + (p.ai_pos === 'L' ? ' ai' : '')} src={`/api/round/img/${p.tok_l}`} alt="" /><img className={'thumb' + (p.ai_pos === 'R' ? ' ai' : '')} src={`/api/round/img/${p.tok_r}`} alt="" /></div>) : <span className="chip">+ Add</span>}
                    </td>);
                })}
              </tr>))}
          </tbody>
        </table></div>
      </div>
      {edit && <PairEditor key={`${edit.team_id}-${edit.qno}`} target={edit} onDone={() => { setEdit(null); reload(); }} />}
    </div>
  );
}

function PairEditor({ target, onDone }) {
  const sample = target.team_id === null;
  const [ai, setAi] = useState(null);
  const [real, setReal] = useState(null);
  const [note, setNote] = useState(target.existing && target.existing.note ? target.existing.note : '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function pickFile(e, set) { const f = e.target.files[0]; if (f) { try { set(await shrink(f)); } catch { setErr('Could not read that image'); } } }
  async function save() {
    setBusy(true); setErr('');
    try {
      await api('/api/admin/round/pair', 'POST', { team_id: target.team_id, qno: target.qno, note, ai: { data: ai.data, mime: ai.mime }, real: { data: real.data, mime: real.mime } });
      onDone();
    } catch (e) { setErr(e.message); setBusy(false); }
  }
  async function del() {
    if (!confirm('Delete this pair?')) return;
    await api('/api/admin/round/pair', 'DELETE', { team_id: target.team_id, qno: target.qno }); onDone();
  }
  return (
    <div className="card">
      <h2>{sample ? `Sample ${target.qno}` : `${target.name}, question ${target.qno}`}</h2>
      <div className="grid2">
        <div><label htmlFor="fa">AI generated image</label><input id="fa" type="file" accept="image/*" onChange={(e) => pickFile(e, setAi)} />{ai && <img src={ai.url} alt="" style={{ maxWidth: '100%', maxHeight: 200, marginTop: 8, borderRadius: 8 }} />}</div>
        <div><label htmlFor="fr">Real image</label><input id="fr" type="file" accept="image/*" onChange={(e) => pickFile(e, setReal)} />{real && <img src={real.url} alt="" style={{ maxWidth: '100%', maxHeight: 200, marginTop: 8, borderRadius: 8 }} />}</div>
      </div>
      {sample && (<><label htmlFor="nt">Tips shown under the sample on the big screen</label><textarea id="nt" style={{ minHeight: 90 }} value={note} onChange={(e) => setNote(e.target.value)} placeholder={'Look at the hands and fingers.\nCheck text and reflections.'} /></>)}
      <p className="mute">Which side the AI image appears on (A or B) is chosen at random when you save.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn pri" disabled={!ai || !real || busy} onClick={save}>{busy ? 'Saving...' : 'Save pair'}</button>
        <button className="btn" onClick={onDone}>Cancel</button>
        {target.existing && <button className="btn red" onClick={del}>Delete pair</button>}
      </div>
    </div>
  );
}

function Marks() {
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const load = useCallback(async () => { try { setR(await api('/api/admin/round/results')); } catch (e) { setErr(e.message); } }, []);
  useEffect(() => { load(); const i = setInterval(load, 3000); return () => clearInterval(i); }, [load]);
  async function save(team_id, qno, v) {
    try { await api('/api/admin/round/marks', 'POST', { team_id, qno, marks: v === '' ? null : Number(v) }); setErr(''); load(); } catch (e) { setErr(e.message); }
  }
  async function resetTeam(t) {
    if (!confirm(`Reset ${t.name}? This deletes its picks and judge marks for the AI round.`)) return;
    try { await api('/api/admin/round', 'POST', { action: 'reset_team', team_id: t.id }); load(); } catch (e) { setErr(e.message); }
  }
  if (!r) return <p className="mute">Loading...</p>;
  const sorted = [...r.teams].sort((a, b) => a.rank - b.rank);
  return (
    <div className="card">
      <div className="row sp"><h2>Judges marks and results</h2>
        <div className="row"><button className="btn sm" onClick={load}>Refresh</button><a className="btn sm dark" style={{ textDecoration: 'none' }} href="/api/admin/round/results?csv=1">Export CSV</a></div></div>
      <p className="mute">Type the marks the judges give (0 to {r.maxMarks}, steps of 0.5) for each question. Rank: judges total first, then correct picks.</p>
      {err && <p className="err" role="alert">{err}</p>}
      <div className="scroll"><table className="tbl">
        <thead><tr><th>Rank</th><th>Team</th>{r.qnos.map((q) => <th key={q}>Q{q} pick / marks</th>)}<th>Correct picks</th><th>Judges total</th></tr></thead>
        <tbody>
          {sorted.map((t) => (
            <tr key={t.id}><td><b>#{t.rank}</b></td><td><b>{t.name}</b><div><button className="btn red sm" style={{ marginTop: 6 }} onClick={() => resetTeam(t)}>Reset team</button></div></td>
              {t.cells.map((c) => (
                <td key={c.qno}>
                  <div>{c.chosen ? (c.chosen === 'L' ? 'A' : 'B') : '-'} {c.correct === null ? '' : c.correct ? <span className="chip ok">Correct</span> : <span className="chip bad">Wrong</span>}</div>
                  <input key={`${t.id}-${c.qno}-${c.marks}`} type="number" min="0" max={r.maxMarks} step="0.5" defaultValue={c.marks ?? ''} style={{ width: 90, marginTop: 4, padding: 6 }}
                    onBlur={(e) => { if (String(c.marks ?? '') !== e.target.value) save(t.id, c.qno, e.target.value); }} aria-label={`${t.name} question ${c.qno} marks`} />
                </td>))}
              <td><b>{t.correctCount} / {t.cells.length}</b></td><td><b>{t.marksTotal}</b></td></tr>))}
        </tbody>
      </table></div>
    </div>
  );
}
