import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
import { getSettings, buildReview } from '@/lib/quiz';
export const dynamic = 'force-dynamic';

export async function GET() {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  const sql = getSql();
  let status = team.status;
  // Time is up (with a short grace period): complete the quiz now.
  if (status === 'in_progress' && Date.now() > new Date(team.ends_at).getTime() + 3000) {
    await sql`update teams set status='completed', finished_at=ends_at where id=${team.id} and status='in_progress'`;
    status = 'completed';
  }
  const base = { team: { name: team.name }, status };

  if (status === 'not_started') {
    const [s, c] = await Promise.all([getSettings(), sql`select count(*)::int as n from questions`]);
    return json({ ...base, open: s.quiz_open, duration: s.duration_seconds, total: s.questions_per_team > 0 ? Math.min(s.questions_per_team, c[0].n) : c[0].n });
  }
  const order = team.question_order || [];
  if (status === 'completed') {
    const [s, r] = await Promise.all([getSettings(), buildReview(team.id, order)]);
    return json({ ...base, correct: r.correct, total: r.total, review: s.show_review ? r.review : null });
  }
  const idx = team.current_index;
  const it = order[idx];
  if (!it) {
    await sql`update teams set status='completed', finished_at=now() where id=${team.id}`;
    return json({ ...base, status: 'completed', correct: 0, total: order.length, review: null });
  }
  const [qr, ar] = await Promise.all([
    sql`select id, text, options, image_url from questions where id=${it.q}`,
    sql`select selected_index from answers where team_id=${team.id} and question_id=${it.q}`,
  ]);
  const q = qr[0];
  if (!q) return json({ error: 'Question missing' }, 500);
  const a = ar[0];
  return json({
    ...base,
    serverNow: Date.now(),
    endsAt: new Date(team.ends_at).getTime(),
    index: idx,
    total: order.length,
    question: { id: q.id, text: q.text, image: q.image_url, options: it.o.map((i) => q.options[i]) },
    selectedPos: a && a.selected_index !== null ? it.o.indexOf(a.selected_index) : null,
  });
}
