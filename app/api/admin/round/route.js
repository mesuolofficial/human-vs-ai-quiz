import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getState, broadcastRound } from '@/lib/round';
export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await guard(); if (g) return g;
  const sql = getSql();
  try {
    const [state, teams, pairs, live] = await Promise.all([
      getState(),
      sql`select id, name from teams order by id`,
      sql`select id, team_id, qno, tok_l, tok_r, ai_pos, note from round_pairs order by team_id nulls first, qno`,
      sql`select a.team_id, a.chosen, a.submitted from round_answers a join round_state s on s.id=1 and a.qno=s.qno`,
    ]);
    return json({ state, teams, pairs, live, now: Date.now() });
  } catch {
    return json({ error: 'Round tables are missing. Run schema_round.sql in the Neon SQL Editor first.' }, 500);
  }
}

export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const clamp = (v, lo, hi, d) => Math.max(lo, Math.min(hi, Math.round(Number(v)) || d));
  await getSql()`update round_state set select_seconds=${clamp(b.select_seconds, 5, 1800, 60)},
    explain_seconds=${clamp(b.explain_seconds, 5, 1800, 60)}, max_marks=${clamp(b.max_marks, 1, 100, 10)} where id=1`;
  return json({ ok: true });
}

// Host controls. "advance" walks the whole round: sample(s) -> question -> explanation -> reveal -> next question -> done.
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const { action, qno, team_id } = await req.json().catch(() => ({}));
  const sql = getSql();
  const st = await getState();
  const iso = (secs) => new Date(Date.now() + secs * 1000).toISOString();
  const startQ = (n) => sql`update round_state set phase='question', qno=${n}, started_at=now(), ends_at=${iso(st.select_seconds)} where id=1`;

  if (action === 'advance') {
    const [sm, qs] = await Promise.all([
      sql`select qno from round_pairs where team_id is null order by qno`,
      sql`select distinct qno from round_pairs where team_id is not null order by qno`,
    ]);
    const samples = sm.map((r) => r.qno), qnos = qs.map((r) => r.qno);
    const firstQ = () => (qnos.length ? startQ(qnos[0]) : null);
    const showSample = (n) => sql`update round_state set phase='sample', sample_no=${n}, sample_revealed=false, ends_at=null where id=1`;
    let job = null;
    if (st.phase === 'idle') job = samples.length ? showSample(samples[0]) : firstQ();
    else if (st.phase === 'sample') {
      const nextS = samples.find((n) => n > st.sample_no);
      if (!st.sample_revealed) job = sql`update round_state set sample_revealed=true where id=1`;
      else job = nextS !== undefined ? showSample(nextS) : firstQ();
    } else if (st.phase === 'question') job = sql`update round_state set phase='explain', ends_at=${iso(st.explain_seconds)} where id=1`;
    else if (st.phase === 'explain') job = sql`update round_state set phase='reveal', ends_at=null where id=1`;
    else if (st.phase === 'reveal') {
      const nextQ = qnos.find((n) => n > st.qno);
      job = nextQ !== undefined ? startQ(nextQ) : sql`update round_state set phase='done', ends_at=null where id=1`;
    }
    if (!job) return json({ error: 'Add questions for the teams first' }, 400);
    await job;
  } else if (action === 'start_q' && Number.isInteger(qno)) {
    await startQ(qno);
  } else if (action === 'lock') {
    await sql`update round_state set ends_at=now() where id=1 and phase='question'`;
  } else if (action === 'extend') {
    await sql`update round_state set ends_at=greatest(coalesce(ends_at, now()), now()) + interval '15 seconds' where id=1 and phase in ('question','explain')`;
  } else if (action === 'stop') {
    await sql`update round_state set phase='idle', ends_at=null where id=1`;
  } else if (action === 'reset_team' && Number.isInteger(team_id)) {
    await sql`delete from round_answers where team_id=${team_id}`;
  } else if (action === 'clear_marks') {
    await sql`update round_answers set marks=null`;
  } else if (action === 'delete_pairs') {
    // Removes every sample and team pair, their images, all picks and marks, and returns the round to waiting.
    await sql`delete from round_answers`;
    await sql`delete from round_pairs`;
    await sql`delete from round_images`;
    await sql`update round_state set phase='idle', qno=0, sample_no=1, sample_revealed=false, started_at=null, ends_at=null where id=1`;
  } else if (action === 'reset') {
    await sql`delete from round_answers`;
    await sql`update round_state set phase='idle', qno=0, sample_no=1, sample_revealed=false, started_at=null, ends_at=null where id=1`;
  } else return json({ error: 'Unknown action' }, 400);
  after(() => broadcastRound());
  return json({ ok: true });
}
