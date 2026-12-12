import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
import { trigger } from '@/lib/realtime';
import { getState } from '@/lib/round';
export const dynamic = 'force-dynamic';

// { pos: 'L' | 'R', submit } - saves the pick; submit locks it. Only while the host has the question open.
export async function POST(req) {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  const { pos, submit } = await req.json().catch(() => ({}));
  if (pos !== 'L' && pos !== 'R') return json({ error: 'Choose an image' }, 400);
  const sql = getSql();
  const st = await getState();
  if (st.phase !== 'question') return json({ error: 'This question is not open' }, 409);
  if (Date.now() > new Date(st.ends_at).getTime() + 2000) return json({ error: 'Time is up' }, 409);
  const [pr, an] = await Promise.all([
    sql`select 1 from round_pairs where team_id=${team.id} and qno=${st.qno}`,
    sql`select submitted from round_answers where team_id=${team.id} and qno=${st.qno}`,
  ]);
  if (!pr[0]) return json({ error: 'No question assigned to your team' }, 400);
  if (an[0] && an[0].submitted) return json({ ok: true, locked: true });
  const push = trigger({ type: 'rpatch', id: team.id, chosen: pos, submitted: !!submit, ts: Date.now() });
  await sql`insert into round_answers (team_id, qno, chosen, submitted) values (${team.id}, ${st.qno}, ${pos}, ${!!submit})
    on conflict (team_id, qno) do update set chosen=excluded.chosen, submitted=excluded.submitted, updated_at=now()
    where round_answers.submitted = false`;
  after(() => push);
  return json({ ok: true });
}
