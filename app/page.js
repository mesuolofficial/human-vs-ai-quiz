'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Login() {
  const router = useRouter();
  const [u, setU] = useState('');
  const [p, setP] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await fetch('/api/team/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: u, password: p }) });
    const d = await r.json().catch(() => ({}));
    if (r.ok) router.push('/modules');
    else { setErr(d.error || 'Could not sign in'); setBusy(false); }
  }

  return (
    <div className="narrow">
      <div className="card">
        <h1>Team login</h1>
        <p className="mute">Use the username and password given to your team.</p>
        <form onSubmit={submit}>
          <label htmlFor="u">Username</label>
          <input id="u" type="text" autoCapitalize="none" autoComplete="username" value={u} onChange={(e) => setU(e.target.value)} />
          <label htmlFor="p">Password</label>
          <input id="p" type="password" autoComplete="current-password" value={p} onChange={(e) => setP(e.target.value)} />
          {err && <p className="err" role="alert">{err}</p>}
          <p><button className="btn pri big" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button></p>
        </form>
      </div>
    </div>
  );
}
