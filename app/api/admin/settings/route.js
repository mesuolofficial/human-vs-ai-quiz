import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getSettings } from '@/lib/quiz';
export const dynamic = 'force-dynamic';

export async function GET() {
  const g = await guard(); if (g) return g;
  return json(await getSettings());
}
export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const d = Math.max(10, Math.min(7200, Math.round(Number(b.duration_seconds)) || 300));
  await getSql()`update settings set duration_seconds=${d}, quiz_open=${!!b.quiz_open},
    shuffle_options=${!!b.shuffle_options}, show_review=${!!b.show_review}, one_device=${!!b.one_device} where id=1`;
  return json({ ok: true });
}
