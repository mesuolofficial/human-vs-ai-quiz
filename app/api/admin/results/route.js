import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { finalizeExpired } from '@/lib/quiz';
export const dynamic = 'force-dynamic';

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export async function GET(req) {
  const g = await guard(); if (g) return g;
  await finalizeExpired();
  const raw = await getSql()`select t.id as team_id, t.name as team, t.status as tstatus, q.id as qid, q.text, q.options, q.correct_index, a.selected_index
    from teams t cross join questions q
    left join answers a on a.team_id=t.id and a.question_id=q.id
    where t.status <> 'not_started'
      and (t.question_order is null or exists (select 1 from jsonb_array_elements(t.question_order) e where (e->>'q')::int = q.id))
    order by t.id, q.position, q.id`;
  let n = 0, last = null;
  const rows = raw.map((r) => {
    n = r.team_id === last ? n + 1 : 1; last = r.team_id;
    const sel = r.selected_index;
    const status = sel === null ? (r.tstatus === 'completed' ? 'Timeout' : 'Pending') : sel === r.correct_index ? 'Correct' : 'Wrong';
    return { team: r.team, n, question: r.text, answer: sel === null ? '' : r.options[sel], correctAnswer: r.options[r.correct_index], status };
  });
  // Time each team used: start to finish, never more than the time limit.
  const tr = await getSql()`select name, extract(epoch from (least(coalesce(finished_at, now()), coalesce(ends_at, now())) - started_at))::int as seconds
    from teams where started_at is not null`;
  const times = {};
  tr.forEach((t) => { times[t.name] = { seconds: Math.max(0, t.seconds) }; });
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
  if (new URL(req.url).searchParams.get('csv')) {
    const head = 'Team,Question No,Question,Team Answer,Correct Answer,Status,Team Time';
    const body = rows.map((r) => [r.team, r.n, r.question, r.answer, r.correctAnswer, r.status, times[r.team] ? mmss(times[r.team].seconds) : ''].map(esc).join(','));
    return new Response([head, ...body].join('\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="human-vs-ai-results.csv"' },
    });
  }
  return json({ rows, times });
}