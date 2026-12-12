import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getState } from '@/lib/round';
export const dynamic = 'force-dynamic';

const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
const letter = (c) => (c === 'L' ? 'A' : c === 'R' ? 'B' : '');

export async function GET(req) {
  const g = await guard(); if (g) return g;
  const sql = getSql();
  const [st, teams, pairs, ans] = await Promise.all([
    getState(),
    sql`select id, name from teams order by id`,
    sql`select team_id, qno, ai_pos from round_pairs where team_id is not null order by qno`,
    sql`select team_id, qno, chosen, marks from round_answers`,
  ]);
  const qnos = [...new Set(pairs.map((p) => p.qno))].sort((a, b) => a - b);
  const rows = teams.map((t) => {
    let correctCount = 0, marksTotal = 0;
    const cells = qnos.map((q) => {
      const p = pairs.find((x) => x.team_id === t.id && x.qno === q);
      const a = ans.find((x) => x.team_id === t.id && x.qno === q);
      const chosen = a ? a.chosen : null;
      const correct = p && chosen ? chosen === p.ai_pos : null;
      const marks = a && a.marks !== null ? Number(a.marks) : null;
      if (correct) correctCount++;
      if (marks) marksTotal += marks;
      return { qno: q, assigned: !!p, chosen, correct, marks };
    });
    return { id: t.id, name: t.name, cells, correctCount, marksTotal };
  });
  // Rank: judges' marks first, then more correct picks.
  const ranked = [...rows].sort((a, b) => b.marksTotal - a.marksTotal || b.correctCount - a.correctCount);
  rows.forEach((r) => { r.rank = ranked.indexOf(r) + 1; });
  if (new URL(req.url).searchParams.get('csv')) {
    const lines = ['Team,Question,Pick,Result,Judge Marks'];
    rows.forEach((r) => {
      r.cells.forEach((c) => lines.push([r.name, c.qno, letter(c.chosen), c.correct === null ? '' : c.correct ? 'Correct' : 'Wrong', c.marks ?? ''].map(esc).join(',')));
      lines.push([r.name, 'TOTAL', '', `${r.correctCount} correct`, r.marksTotal].map(esc).join(','));
    });
    return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="ai-round-results.csv"' } });
  }
  return json({ teams: rows, qnos, maxMarks: st.max_marks });
}
