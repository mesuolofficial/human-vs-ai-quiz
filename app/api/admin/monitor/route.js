import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { finalizeExpired } from '@/lib/quiz';
export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await guard(); if (g) return g;
  await finalizeExpired();
  const sql = getSql();
  const teams = await sql`select t.id, t.name, t.username, t.status, t.current_index, t.ends_at, t.started_at, t.finished_at,
    coalesce(jsonb_array_length(t.question_order), 0) as total,
    (select count(*)::int from answers a where a.team_id=t.id and a.submitted) as submitted,
    (select count(*)::int from answers a where a.team_id=t.id and a.is_correct and (a.submitted or t.status='completed')) as correct
    from teams t order by t.id`;
  const c = await sql`select count(*)::int as n from questions`;
  return json({ teams, questionCount: c[0].n, now: Date.now() });
}
