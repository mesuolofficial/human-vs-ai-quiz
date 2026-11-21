import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// A question has 2 to 10 options; correct_index points at the right one.
function clean(b) {
  const text = String(b.text || '').trim();
  const options = Array.isArray(b.options) ? b.options.map((o) => String(o).trim()) : [];
  const ci = b.correct_index;
  if (!text || options.length < 2 || options.length > 10 || options.some((o) => !o)) return null;
  if (!Number.isInteger(ci) || ci < 0 || ci >= options.length) return null;
  const image = String(b.image_url || '').trim() || null;
  return { text, options, ci, image };
}

export async function GET() {
  const g = await guard(); if (g) return g;
  return json({ questions: await getSql()`select id, text, options, correct_index, image_url from questions order by position, id` });
}
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const sql = getSql();
  const list = Array.isArray(b.bulk) ? b.bulk : [b];
  const items = list.map(clean);
  if (!items.length || items.some((x) => !x)) return json({ error: 'Each question needs text, 2 to 10 options and one correct answer' }, 400);
  for (const q of items) {
    await sql`insert into questions (position, text, options, correct_index, image_url)
      values ((select coalesce(max(position), 0) + 1 from questions), ${q.text}, ${JSON.stringify(q.options)}::jsonb, ${q.ci}, ${q.image})`;
  }
  return json({ ok: true, added: items.length });
}
export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const q = clean(b);
  if (!q || !Number.isInteger(b.id)) return json({ error: 'Each question needs text, 2 to 10 options and one correct answer' }, 400);
  await getSql()`update questions set text=${q.text}, options=${JSON.stringify(q.options)}::jsonb, correct_index=${q.ci}, image_url=${q.image} where id=${b.id}`;
  return json({ ok: true });
}
export async function DELETE(req) {
  const g = await guard(); if (g) return g;
  const { id } = await req.json().catch(() => ({}));
  if (!Number.isInteger(id)) return json({ error: 'Bad id' }, 400);
  await getSql()`delete from questions where id=${id}`;
  return json({ ok: true });
}
