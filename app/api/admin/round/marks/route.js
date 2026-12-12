import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getState, broadcastRound } from '@/lib/round';
export const dynamic = 'force-dynamic';

// Judges' marks are typed in by hand; the program never scores the explanation.
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const { team_id, qno, marks } = await req.json().catch(() => ({}));
  if (!Number.isInteger(team_id) || !Number.isInteger(qno)) return json({ error: 'Bad team or question' }, 400);
  const st = await getState();
  const m = marks === null || marks === '' || marks === undefined ? null : Number(marks);
  if (m !== null && (!Number.isFinite(m) || m < 0 || m > st.max_marks)) return json({ error: `Marks must be between 0 and ${st.max_marks}` }, 400);
  await getSql()`insert into round_answers (team_id, qno, marks) values (${team_id}, ${qno}, ${m})
    on conflict (team_id, qno) do update set marks=excluded.marks, updated_at=now()`;
  if (st.phase === 'done') after(() => broadcastRound());
  return json({ ok: true });
}
