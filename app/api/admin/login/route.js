import { json, setCookie, clearCookie, adminToken } from '@/lib/auth';
export const dynamic = 'force-dynamic';

export async function POST(req) {
  const { password } = await req.json().catch(() => ({}));
  if (!process.env.ADMIN_PASSWORD) return json({ error: 'ADMIN_PASSWORD is not set on the server' }, 500);
  if (password !== process.env.ADMIN_PASSWORD) return json({ error: 'Wrong password' }, 401);
  await setCookie('admin', adminToken(), 60 * 60 * 12);
  return json({ ok: true });
}
export async function DELETE() {
  await clearCookie('admin');
  return json({ ok: true });
}
