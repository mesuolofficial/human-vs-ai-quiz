import { json } from '@/lib/auth';
import { finalizeExpired } from '@/lib/quiz';
import { allBlocks } from '@/lib/public';
import { snapshot } from '@/lib/round';
export const dynamic = 'force-dynamic';

// Open to anyone with the link (used by the big screen). It never contains correct answers.
export async function GET() {
  await finalizeExpired();
  const [blocks, round] = await Promise.all([allBlocks(), snapshot()]);
  return json({ blocks, round, serverNow: Date.now() });
}
