import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// POST { text }: one question per line (numbers like "1." are removed).
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const { text } = await req.json().catch(() => ({}));
  const lines = String(text || '').split('\n').map((l) => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean);
  if (!lines.length) return json({ error: 'Nothing to add' }, 400);
  const sql = getSql();
  for (const t of lines) {
    await sql`insert into final_questions (position, text, active)
      values ((select coalesce(max(position), 0) + 1 from final_questions), ${t}, false)`;
  }
  return json({ ok: true, added: lines.length });
}

// PUT { id, active }
export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const { id, active } = await req.json().catch(() => ({}));
  if (!Number.isInteger(id)) return json({ error: 'Bad id' }, 400);
  await getSql()`update final_questions set active=${!!active} where id=${id}`;
  return json({ ok: true });
}

export async function DELETE(req) {
  const g = await guard(); if (g) return g;
  const { id } = await req.json().catch(() => ({}));
  if (!Number.isInteger(id)) return json({ error: 'Bad id' }, 400);
  await getSql()`delete from final_questions where id=${id}`;
  return json({ ok: true });
}
