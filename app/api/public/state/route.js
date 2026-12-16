import { json } from '@/lib/auth';
import { finalizeExpired, getSettings } from '@/lib/quiz';
import { allBlocks } from '@/lib/public';
import { screenState } from '@/lib/round';
export const dynamic = 'force-dynamic';

// Open to anyone with the link (used by the big screen). It never contains correct answers.
export async function GET() {
  await finalizeExpired();
  const [blocks, scr, st] = await Promise.all([allBlocks(), screenState(), getSettings()]);
  return json({ blocks, ...scr, quizSeconds: st.duration_seconds, serverNow: Date.now() });
}
