import { after } from 'next/server';
import { broadcastTeam, broadcastAll } from '@/lib/public';
import { getSql } from '@/lib/db';
import { currentTeam, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

// Called by the phone when its countdown reaches zero.
export async function POST() {
  const team = await currentTeam();
  if (!team) return json({ error: 'auth' }, 401);
  await getSql()`update teams set status='completed', finished_at=ends_at
    where id=${team.id} and status='in_progress' and ends_at <= now() + interval '1 second'`;
  after(() => broadcastTeam(team.id));
  return json({ ok: true });
}
