import crypto from 'crypto';
import { getSql } from '@/lib/db';
import { json, setCookie } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  const { username, password } = await req.json().catch(() => ({}));
  if (!username || !password) return json({ error: 'Enter your username and password' }, 400);
  const sql = getSql();
  const t = (await sql`select * from teams where lower(username)=lower(${String(username).trim()})`)[0];
  if (!t || t.password !== String(password)) return json({ error: 'Wrong username or password' }, 401);
  const s = (await sql`select one_device from settings where id=1`)[0];
  let tok = t.session_token;
  // One device at a time: a new login replaces the old session.
  if (s.one_device || !tok) {
    tok = crypto.randomBytes(16).toString('hex');
    await sql`update teams set session_token=${tok} where id=${t.id}`;
  }
  await setCookie('team', `${t.id}.${tok}`, 60 * 60 * 12);
  return json({ ok: true });
}
