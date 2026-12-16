import { getSql } from './db';

export async function getFinalState() {
  return (await getSql()`select * from final_state where id=1`)[0];
}

// What the big screen may see in the final round: only the question that is showing now.
// Team number n gets the pair of questions n*2 and n*2+1 from the questions that are switched on.
export async function finalSnapshot() {
  try {
    const sql = getSql();
    const st = (await sql`select * from final_state where id=1`)[0];
    if (!st || st.phase === 'idle' || !st.team_id) return null;
    const [tm, idx, qs] = await Promise.all([
      sql`select name from teams where id=${st.team_id}`,
      sql`select count(*)::int as n from teams where id < ${st.team_id}`,
      sql`select text from final_questions where active order by position, id`,
    ]);
    if (!tm[0]) return null;
    const teamIndex = idx[0].n;
    const q = qs[teamIndex * 2 + (st.step - 1)];
    return {
      phase: st.phase, step: st.step, teamName: tm[0].name, teamIndex, question: q ? q.text : null,
      seconds: st.seconds, endsAt: st.ends_at ? new Date(st.ends_at).getTime() : null, serverNow: Date.now(),
    };
  } catch {
    return null;
  }
}
