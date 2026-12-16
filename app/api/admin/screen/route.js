import { after } from 'next/server';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
import { getState, broadcastRound } from '@/lib/round';
export const dynamic = 'force-dynamic';

const MODES = ['auto', 'quiz', 'round', 'board', 'final'];

export async function GET() {
  const g = await guard(); if (g) return g;
  try { return json({ mode: (await getState()).screen_mode || 'auto' }); } catch { return json({ mode: 'auto' }); }
}

export async function POST(req) {
  const g = await guard(); if (g) return g;
  const { mode } = await req.json().catch(() => ({}));
  if (!MODES.includes(mode)) return json({ error: 'Unknown screen mode' }, 400);
  try {
    await getSql()`update round_state set screen_mode=${mode} where id=1`;
  } catch {
    return json({ error: 'Run schema_screen.sql in the Neon SQL Editor first (one line), then try again.' }, 500);
  }
  after(() => broadcastRound());
  return json({ ok: true });
}
