import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getFinalState } from '@/lib/final';
import { broadcastRound } from '@/lib/round';
export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await guard(); if (g) return g;
  const sql = getSql();
  try {
    const [state, teams, questions] = await Promise.all([
      getFinalState(),
      sql`select id, name from teams order by id`,
      sql`select id, position, text, active from final_questions order by position, id`,
    ]);
    return json({ state, teams, questions, now: Date.now() });
  } catch {
    return json({ error: 'Final round tables are missing. Run schema_final.sql in the Neon SQL Editor first.' }, 500);
  }
}

export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const secs = Math.max(10, Math.min(600, Math.round(Number(b.seconds)) || 60));
  await getSql()`update final_state set seconds=${secs} where id=1`;
  return json({ ok: true });
}

// Host controls for the final round.
// show: put a team on the screen with its first question.  start: start the timer.
// skip: the team skipped, show its second question (only before the timer starts, no way back).
// stop: stop the timer.  restart: host correction, back to the first question.  end: clear the screen.
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const { action, team_id } = await req.json().catch(() => ({}));
  const sql = getSql();
  const st = await getFinalState();
  if (action === 'show' && Number.isInteger(team_id)) {
    await sql`update final_state set phase='question', team_id=${team_id}, step=1, ends_at=null where id=1`;
  } else if (action === 'start' && st.team_id && st.phase === 'question') {
    await sql`update final_state set phase='running', ends_at=${new Date(Date.now() + st.seconds * 1000).toISOString()} where id=1`;
  } else if (action === 'skip' && st.team_id && st.phase === 'question' && st.step === 1) {
    await sql`update final_state set step=2, phase='question', ends_at=null where id=1`;
  } else if (action === 'stop' && st.phase === 'running') {
    await sql`update final_state set phase='timeup', ends_at=now() where id=1`;
  } else if (action === 'restart' && st.team_id) {
    await sql`update final_state set step=1, phase='question', ends_at=null where id=1`;
  } else if (action === 'end') {
    await sql`update final_state set phase='idle', team_id=null, step=1, ends_at=null where id=1`;
  } else return json({ error: 'That action is not available right now' }, 400);
  after(() => broadcastRound());
  return json({ ok: true });
}
