import crypto from 'crypto';
import { getSql } from './db';

export function shuffle(a) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

// Timers are checked lazily: any read after the deadline completes the quiz.
export async function finalizeExpired() {
  await getSql()`update teams set status='completed', finished_at=ends_at
    where status='in_progress' and ends_at + interval '3 seconds' <= now()`;
}

export async function getSettings() {
  return (await getSql()`select * from settings where id=1`)[0];
}

export async function buildReview(teamId, order) {
  const sql = getSql();
  const [qs, ans] = await Promise.all([
    sql`select id, text, options, correct_index from questions`,
    sql`select question_id, selected_index from answers where team_id=${teamId}`,
  ]);
  const qm = new Map(qs.map((q) => [q.id, q]));
  const am = new Map(ans.map((a) => [a.question_id, a]));
  let correct = 0;
  const review = [];
  order.forEach((it, i) => {
    const q = qm.get(it.q);
    if (!q) return;
    const a = am.get(it.q);
    const sel = a && a.selected_index !== null ? a.selected_index : null;
    const ok = sel !== null && sel === q.correct_index;
    if (ok) correct++;
    review.push({
      n: i + 1,
      text: q.text,
      answer: sel === null ? null : q.options[sel],
      correctAnswer: q.options[q.correct_index],
      status: sel === null ? 'timeout' : ok ? 'correct' : 'wrong',
    });
  });
  return { correct, total: order.length, review };
}
