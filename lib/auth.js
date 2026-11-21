import { cookies } from 'next/headers';
import crypto from 'crypto';
import { getSql } from './db';

const prod = process.env.NODE_ENV === 'production';
export const json = (d, s = 200) => Response.json(d, { status: s });

export function adminToken() {
  return crypto.createHash('sha256').update((process.env.ADMIN_PASSWORD || '') + '|' + (process.env.AUTH_SECRET || '')).digest('hex');
}
export async function isAdmin() {
  if (!process.env.ADMIN_PASSWORD) return false;
  const t = (await cookies()).get('admin')?.value;
  if (!t) return false;
  const a = Buffer.from(t), b = Buffer.from(adminToken());
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
export async function guard() {
  return (await isAdmin()) ? null : json({ error: 'Unauthorized' }, 401);
}
export async function currentTeam() {
  const v = (await cookies()).get('team')?.value;
  if (!v) return null;
  const [id, tok] = v.split('.');
  const n = Number(id);
  if (!Number.isInteger(n) || !tok) return null;
  const r = await getSql()`select * from teams where id=${n} and session_token=${tok}`;
  return r[0] || null;
}
export async function setCookie(name, value, maxAge) {
  (await cookies()).set(name, value, { httpOnly: true, sameSite: 'lax', secure: prod, path: '/', maxAge });
}
export async function clearCookie(name) {
  (await cookies()).delete(name);
}
