import { after } from 'next/server';
import { broadcastTeam, broadcastAll } from '@/lib/public';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// { all: true } resets every team, { team_id } resets one team (answers, timer, question order).
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const sql = getSql();
  if (b.all) {
    await sql`delete from answers`;
    await sql`update teams set status='not_started', started_at=null, ends_at=null, finished_at=null, question_order=null, current_index=0`;
  } else if (Number.isInteger(b.team_id)) {
    await sql`delete from answers where team_id=${b.team_id}`;
    await sql`update teams set status='not_started', started_at=null, ends_at=null, finished_at=null, question_order=null, current_index=0 where id=${b.team_id}`;
  } else return json({ error: 'Choose a team or reset all' }, 400);
  after(() => broadcastAll());
  return json({ ok: true });
}
