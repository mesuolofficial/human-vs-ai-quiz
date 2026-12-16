import { getSql } from './db';
import { trigger } from './realtime';
import { finalSnapshot } from './final';

export async function getState() {
  return (await getSql()`select * from round_state where id=1`)[0];
}

// What the big screen may see. The AI side is only included once the host has revealed it.
export async function snapshot() {
  try {
    const sql = getSql();
    const st = (await sql`select * from round_state where id=1`)[0];
    if (!st) return null;
    // What the big screen shows is chosen by the host: auto | quiz | round | board
    const mode = st.screen_mode || 'auto';
    if (mode === 'quiz' || mode === 'final') return null;
    let phase = st.phase;
    if (mode === 'board') phase = 'done';
    else if (mode === 'auto' && phase === 'done') {
      // Auto: once the normal quiz is running, leave the finished round and show the quiz.
      const n = (await sql`select count(*)::int as n from teams where status='in_progress'`)[0].n;
      if (n > 0) return null;
    }
    if (phase === 'idle') return mode === 'round' ? { phase: 'wait', serverNow: Date.now() } : null;
    const out = {
      phase, qno: st.qno, sampleNo: st.sample_no, revealed: st.sample_revealed,
      endsAt: st.ends_at ? new Date(st.ends_at).getTime() : null, serverNow: Date.now(),
      total: 0, teams: [], sample: null, board: null, selectSeconds: st.select_seconds, explainSeconds: st.explain_seconds,
    };
    if (phase === 'sample') {
      const s = (await sql`select tok_l, tok_r, ai_pos, note from round_pairs where team_id is null and qno=${st.sample_no}`)[0];
      out.sample = s ? { l: s.tok_l, r: s.tok_r, note: s.note, aiPos: st.sample_revealed ? s.ai_pos : null } : null;
      return out;
    }
    out.total = (await sql`select count(distinct qno)::int as n from round_pairs where team_id is not null`)[0].n;
    if (phase === 'done') {
      const rows = await sql`select t.id, t.name,
          count(*) filter (where a.chosen is not null and p.ai_pos = a.chosen)::int as correct,
          coalesce(sum(a.marks), 0)::float as marks
        from teams t left join round_answers a on a.team_id = t.id
        left join round_pairs p on p.team_id = t.id and p.qno = a.qno
        group by t.id, t.name order by t.id`;
      rows.sort((x, y) => y.marks - x.marks || y.correct - x.correct);
      out.board = rows.map((r, i) => ({ id: r.id, name: r.name, correct: r.correct, marks: r.marks, rank: i + 1 }));
      return out;
    }
    const reveal = phase === 'reveal';
    const rows = await sql`select t.id, t.name, p.tok_l, p.tok_r, p.ai_pos, a.chosen, a.submitted
      from teams t
      left join round_pairs p on p.team_id = t.id and p.qno = ${st.qno}
      left join round_answers a on a.team_id = t.id and a.qno = ${st.qno}
      order by t.id`;
    out.teams = rows.map((r) => ({
      id: r.id, name: r.name, l: r.tok_l, r: r.tok_r, chosen: r.chosen, submitted: !!r.submitted,
      aiPos: reveal ? r.ai_pos : null, correct: reveal && r.chosen ? r.chosen === r.ai_pos : null,
    }));
    return out;
  } catch {
    return null; // tables not created yet: the normal quiz screen keeps working
  }
}

// Everything the big screen needs to choose its view: the round, the final round and the host's choice.
export async function screenState() {
  const [round, fin, st] = await Promise.all([snapshot(), finalSnapshot(), getState().catch(() => null)]);
  return { round, final: fin, mode: (st && st.screen_mode) || 'auto' };
}

export async function broadcastRound() {
  await trigger({ type: 'rstate', ...(await screenState()) });
}
