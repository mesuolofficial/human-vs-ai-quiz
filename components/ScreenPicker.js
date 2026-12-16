'use client';
import { useEffect, useState } from 'react';

const MODES = [['auto', 'Auto'], ['quiz', 'Quiz'], ['round', 'AI Round'], ['board', 'Round results'], ['final', 'Final round']];

// Host choice for what the public big screen (/screen) shows.
export default function ScreenPicker() {
  const [mode, setMode] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    fetch('/api/admin/screen', { cache: 'no-store' }).then((r) => r.json()).then((d) => setMode(d.mode || 'auto')).catch(() => {});
  }, []);
  async function pick(m) {
    const prev = mode;
    setMode(m); setErr('');
    const r = await fetch('/api/admin/screen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: m }) });
    if (!r.ok) { const d = await r.json().catch(() => ({})); setErr(d.error || 'Could not change the screen'); setMode(prev); }
  }
  if (mode === null) return null;
  return (
    <div className="card" style={{ padding: 12 }}>
      <div className="row">
        <b>Big screen shows:</b>
        {MODES.map(([k, l]) => (
          <button key={k} className={'btn sm' + (mode === k ? ' dark' : '')} onClick={() => pick(k)} aria-pressed={mode === k}>{l}</button>
        ))}
        <a className="mute" href="/screen" target="_blank" rel="noreferrer">Open screen</a>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="mute" style={{ margin: '6px 0 0' }}>Auto follows the round while it runs and returns to the quiz when a quiz starts. Quiz, AI Round and Round results force one view.</p>
    </div>
  );
}
