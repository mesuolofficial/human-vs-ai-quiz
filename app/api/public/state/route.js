import { json } from '@/lib/auth';
import { finalizeExpired } from '@/lib/quiz';
import { allBlocks } from '@/lib/public';
export const dynamic = 'force-dynamic';

// Open to anyone with the link (used by the big screen). It never contains correct answers.
export async function GET() {
  await finalizeExpired();
  return json({ blocks: await allBlocks(), serverNow: Date.now() });
}
