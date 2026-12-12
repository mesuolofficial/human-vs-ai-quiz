import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
import { getState } from '@/lib/round';
export const dynamic = 'force-dynamic';

// What one team's phone needs. The AI side is sent only in the reveal and done phases.
export async function GET() {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  let st;
  try { st = await getState(); } catch { return json({ phase: 'idle', team: { name: team.name } }); }
  const base = { phase: st.phase, team: { name: team.name }, qno: st.qno, serverNow: Date.now(), endsAt: st.ends_at ? new Date(st.ends_at).getTime() : null };
  if (st.phase === 'idle' || st.phase === 'sample') return json(base);
  const sql = getSql();
  if (st.phase === 'done') {
    const r = (await sql`select count(*) filter (where a.chosen is not null and p.ai_pos = a.chosen)::int as correct,
        (select count(*)::int from round_pairs where team_id=${team.id}) as total
      from round_pairs p left join round_answers a on a.team_id=p.team_id and a.qno=p.qno where p.team_id=${team.id}`)[0];
    return json({ ...base, correctCount: r.correct, total: r.total });
  }
  const [pr, an, tot] = await Promise.all([
    sql`select tok_l, tok_r, ai_pos from round_pairs where team_id=${team.id} and qno=${st.qno}`,
    sql`select chosen, submitted from round_answers where team_id=${team.id} and qno=${st.qno}`,
    sql`select count(*)::int as n from round_pairs where team_id=${team.id}`,
  ]);
  const p = pr[0], a = an[0];
  const reveal = st.phase === 'reveal';
  return json({
    ...base, total: tot[0].n,
    pair: p ? { l: p.tok_l, r: p.tok_r } : null,
    chosen: a ? a.chosen : null, submitted: !!(a && a.submitted),
    aiPos: reveal && p ? p.ai_pos : null,
    correct: reveal && p && a && a.chosen ? a.chosen === p.ai_pos : null,
  });
}
