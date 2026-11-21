import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
import { trigger } from '@/lib/realtime';
import { broadcastTeam } from '@/lib/public';
export const dynamic = 'force-dynamic';

// { pos, submit } - pos is the option position shown to the team.
// submit=false: save the selection. submit=true: lock it and move to the next question.
// Speed: the big screen is told first, and database work runs in parallel (few round trips).
export async function POST(req) {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  if (team.status !== 'in_progress') return json({ status: team.status });
  const sql = getSql();
  const endsAt = new Date(team.ends_at).getTime();
  if (Date.now() > endsAt + 3000) {
    await sql`update teams set status='completed', finished_at=ends_at where id=${team.id} and status='in_progress'`;
    after(() => broadcastTeam(team.id));
    return json({ status: 'completed' });
  }
  const { pos, submit } = await req.json().catch(() => ({}));
  const order = team.question_order || [];
  const idx = team.current_index;
  const it = order[idx];
  if (!it) return json({ status: 'completed' });
  const hasPos = Number.isInteger(pos);
  if (hasPos && (pos < 0 || pos >= it.o.length)) return json({ error: 'Bad option' }, 400);
  const orig = hasPos ? it.o[pos] : null;
  const ts = Date.now();

  if (!submit) {
    if (!hasPos) return json({ ok: true });
    const push = trigger({ type: 'patch', id: team.id, selectedPos: pos, ts });
    await sql`insert into answers (team_id, question_id, selected_index, is_correct, submitted)
      values (${team.id}, ${it.q}, ${orig}, (select correct_index = ${orig} from questions where id=${it.q}), false)
      on conflict (team_id, question_id) do update
      set selected_index=excluded.selected_index, is_correct=excluded.is_correct, answered_at=now()
      where answers.submitted = false`;
    after(() => push);
    return json({ ok: true });
  }

  const nextIt = order[idx + 1];
  const last = !nextIt;
  const [cr, nr, cn] = await Promise.all([
    hasPos ? sql`select correct_index from questions where id=${it.q}` : [],
    last ? [] : sql`select id, text, options, image_url from questions where id=${nextIt.q}`,
    sql`select count(*)::int as n from answers a join questions q on q.id=a.question_id
      where a.team_id=${team.id} and a.submitted and a.selected_index=q.correct_index`,
  ]);
  const ok = hasPos && cr[0] ? cr[0].correct_index === orig : null;
  const nq = nr[0];
  const nextOptions = nq ? nextIt.o.map((i) => nq.options[i]) : null;
  const push = trigger({
    type: 'block',
    flash: hasPos ? { result: ok ? 'correct' : 'wrong', selectedPos: pos } : null,
    block: {
      id: team.id, name: team.name, status: last ? 'completed' : 'in_progress', ts, total: order.length, index: idx + 1, endsAt,
      correct: cn[0].n + (ok ? 1 : 0),
      question: nq ? { text: nq.text, options: nextOptions } : null, selectedPos: null,
    },
  });
  await Promise.all([
    hasPos
      ? sql`insert into answers (team_id, question_id, selected_index, is_correct, submitted)
          values (${team.id}, ${it.q}, ${orig}, ${ok}, true)
          on conflict (team_id, question_id) do update
          set selected_index=excluded.selected_index, is_correct=excluded.is_correct, submitted=true, answered_at=now()
          where answers.submitted = false`
      : sql`insert into answers (team_id, question_id, selected_index, is_correct, submitted)
          values (${team.id}, ${it.q}, null, null, true)
          on conflict (team_id, question_id) do update set submitted=true`,
    last
      ? sql`update teams set status='completed', finished_at=now(), current_index=${idx + 1} where id=${team.id} and current_index=${idx}`
      : sql`update teams set current_index=${idx + 1} where id=${team.id} and current_index=${idx}`,
  ]);
  after(() => push);
  if (last || !nq) return json({ ok: true, done: last });
  // Send the next question back directly so the phone does not need another request.
  return json({
    ok: true,
    state: {
      team: { name: team.name }, status: 'in_progress', serverNow: Date.now(), endsAt, index: idx + 1, total: order.length,
      question: { id: nq.id, text: nq.text, image: nq.image_url, options: nextOptions }, selectedPos: null,
    },
  });
}
