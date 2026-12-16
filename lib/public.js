import { getSql } from './db';
import { trigger } from './realtime';

// One team's block as shown on the public screen. Never includes the correct answer.
async function blockFor(t, sql, qc) {
  const order = t.question_order || [];
  const b = {
    id: t.id, name: t.name, status: t.status, ts: Date.now(),
    total: order.length || qc, index: t.current_index,
    endsAt: t.ends_at ? new Date(t.ends_at).getTime() : null,
    correct: 0, question: null, selectedPos: null,
    startedAt: null, duration: null, usedSeconds: null, results: [],
  };
  // Time used: start to finish, never more than the time limit.
  const st = t.started_at ? new Date(t.started_at).getTime() : null;
  if (st) {
    b.startedAt = st;
    if (b.endsAt) b.duration = Math.round((b.endsAt - st) / 1000);
    if (t.status === 'completed' && t.finished_at) {
      const en = Math.min(new Date(t.finished_at).getTime(), b.endsAt || Infinity);
      b.usedSeconds = Math.max(0, Math.round((en - st) / 1000));
    }
  }
  if (t.status === 'not_started') return b;
  const it = t.status === 'in_progress' ? order[t.current_index] : null;
  const [c, qr, ar, rr] = await Promise.all([
    sql`select count(*)::int as n from answers a join questions q on q.id=a.question_id
      where a.team_id=${t.id} and a.selected_index=q.correct_index and (a.submitted or ${t.status === 'completed'})`,
    it ? sql`select text, options from questions where id=${it.q}` : [],
    it ? sql`select selected_index from answers where team_id=${t.id} and question_id=${it.q}` : [],
    sql`select question_id, selected_index, is_correct, submitted from answers where team_id=${t.id}`,
  ]);
  b.correct = c[0].n;
  // One entry per question of this team: 'c' correct, 'w' wrong, null not answered yet.
  const byQ = new Map(rr.map((x) => [x.question_id, x]));
  b.results = order.map((o) => {
    const x = byQ.get(o.q);
    return x && (x.submitted || (t.status === 'completed' && x.selected_index !== null)) ? (x.is_correct ? 'c' : 'w') : null;
  });
  if (it && qr[0]) {
    b.question = { text: qr[0].text, options: it.o.map((i) => qr[0].options[i]) };
    b.selectedPos = ar[0] && ar[0].selected_index !== null ? it.o.indexOf(ar[0].selected_index) : null;
  }
  return b;
}

export async function allBlocks() {
  const sql = getSql();
  const [teams, qcr] = await Promise.all([sql`select * from teams order by id`, sql`select count(*)::int as n from questions`]);
  return Promise.all(teams.map((t) => blockFor(t, sql, qcr[0].n)));
}

export async function broadcastTeam(id, flash) {
  const sql = getSql();
  const [tr, qcr] = await Promise.all([sql`select * from teams where id=${id}`, sql`select count(*)::int as n from questions`]);
  if (!tr[0]) return;
  await trigger({ type: 'block', block: await blockFor(tr[0], sql, qcr[0].n), flash: flash || null });
}

export async function broadcastAll() {
  await trigger({ type: 'all', blocks: await allBlocks() });
}