import { json, clearCookie } from '@/lib/auth';
export async function POST() {
  await clearCookie('team');
  return json({ ok: true });
}
