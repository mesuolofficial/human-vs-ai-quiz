'use client';
import '../round.css';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Modules() {
  const router = useRouter();
  const [name, setName] = useState('');
  useEffect(() => {
    fetch('/api/team/state', { cache: 'no-store' }).then(async (r) => {
      if (r.status === 401) { router.replace('/'); return; }
      const d = await r.json();
      setName(d.team ? d.team.name : '');
    });
  }, [router]);
  async function logout() { await fetch('/api/team/logout', { method: 'POST' }); router.replace('/'); }
  return (
    <div className="narrow">
      <h1>Choose your round</h1>
      <p className="mute">{name}</p>
      <a className="card mod" href="/quiz"><b>Human vs AI Quiz</b><span>Timed questions on your phone.</span></a>
      <a className="card mod" href="/round"><b>Spot the AI Image</b><span>Pick the AI generated image and explain it to the judges. Starts when the host begins.</span></a>
      <p><button className="btn sm" onClick={logout}>Log out</button></p>
    </div>
  );
}
