import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
import { getSettings, shuffle } from '@/lib/quiz';
import { trigger } from '@/lib/realtime';
export const dynamic = 'force-dynamic';

export async function POST() {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  if (team.status !== 'not_started') return json({ ok: true });
  const sql = getSql();
  const [s, qs] = await Promise.all([getSettings(), sql`select id, text, options from questions order by position, id`]);
  if (!s.quiz_open) return json({ error: 'The quiz has not been opened yet' }, 403);
  if (!qs.length) return json({ error: 'No questions have been added yet' }, 400);
  // Each team gets its own random question order (and option order if enabled).
  const take = s.questions_per_team > 0 ? Math.min(s.questions_per_team, qs.length) : qs.length;
  const order = shuffle(qs).slice(0, take).map((q) => {
    const idx = q.options.map((_, i) => i);
    return { q: q.id, o: s.shuffle_options ? shuffle(idx) : idx };
  });
  const started = Date.now();
  const endsAt = started + s.duration_seconds * 1000;
  const first = qs.find((q) => q.id === order[0].q);
  // Tell the big screen straight away; the database is saved in parallel.
  const push = trigger({
    type: 'block',
    flash: null,
    block: {
      id: team.id, name: team.name, status: 'in_progress', ts: started, total: order.length, index: 0, endsAt, correct: 0,
      question: { text: first.text, options: order[0].o.map((i) => first.options[i]) }, selectedPos: null,
    },
  });
  await Promise.all([
    sql`delete from answers where team_id=${team.id}`,
    sql`update teams set status='in_progress', started_at=${new Date(started).toISOString()},
      ends_at=${new Date(endsAt).toISOString()}, question_order=${JSON.stringify(order)}::jsonb, current_index=0
      where id=${team.id} and status='not_started'`,
  ]);
  after(() => push);
  return json({ ok: true });
}
