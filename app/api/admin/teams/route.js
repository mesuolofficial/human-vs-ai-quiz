import { after } from 'next/server';
import { broadcastTeam, broadcastAll } from '@/lib/public';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

function clean(b) {
  const name = String(b.name || '').trim(), username = String(b.username || '').trim(), password = String(b.password || '').trim();
  return name && username && password ? { name, username, password } : null;
}
function fail(e) {
  return e && e.code === '23505' ? json({ error: 'That username is already used' }, 409) : json({ error: 'Could not save team' }, 500);
}

export async function GET() {
  const g = await guard(); if (g) return g;
  return json({ teams: await getSql()`select id, name, username, password, status from teams order by id` });
}
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const t = clean(await req.json().catch(() => ({})));
  if (!t) return json({ error: 'Fill in name, username and password' }, 400);
  try {
    await getSql()`insert into teams (name, username, password) values (${t.name}, ${t.username}, ${t.password})`;
  } catch (e) { return fail(e); }
  after(() => broadcastAll());
  return json({ ok: true });
}
export async function PUT(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const t = clean(b);
  if (!t || !Number.isInteger(b.id)) return json({ error: 'Fill in name, username and password' }, 400);
  try {
    await getSql()`update teams set name=${t.name}, username=${t.username}, password=${t.password} where id=${b.id}`;
  } catch (e) { return fail(e); }
  after(() => broadcastAll());
  return json({ ok: true });
}
export async function DELETE(req) {
  const g = await guard(); if (g) return g;
  const { id } = await req.json().catch(() => ({}));
  if (!Number.isInteger(id)) return json({ error: 'Bad id' }, 400);
  await getSql()`delete from teams where id=${id}`;
  after(() => broadcastAll());
  return json({ ok: true });
}
