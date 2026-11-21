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
    order by t.id, q.position, q.id`;
  let n = 0, last = null;
  const rows = raw.map((r) => {
    n = r.team_id === last ? n + 1 : 1; last = r.team_id;
    const sel = r.selected_index;
    const status = sel === null ? (r.tstatus === 'completed' ? 'Timeout' : 'Pending') : sel === r.correct_index ? 'Correct' : 'Wrong';
    return { team: r.team, n, question: r.text, answer: sel === null ? '' : r.options[sel], correctAnswer: r.options[r.correct_index], status };
  });
  if (new URL(req.url).searchParams.get('csv')) {
    const head = 'Team,Question No,Question,Team Answer,Correct Answer,Status';
    const body = rows.map((r) => [r.team, r.n, r.question, r.answer, r.correctAnswer, r.status].map(esc).join(','));
    return new Response([head, ...body].join('\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="human-vs-ai-results.csv"' },
    });
  }
  return json({ rows });
}
