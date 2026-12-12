import { getSql } from '@/lib/db';
export const dynamic = 'force-dynamic';

// Images are served by a random token, so the file name never hints which one is AI.
export async function GET(req, { params }) {
  const { token } = await params;
  if (!/^[a-f0-9]{8,64}$/.test(token || '')) return new Response('Not found', { status: 404 });
  const r = (await getSql()`select mime, encode(data, 'base64') as b64 from round_images where token=${token}`)[0];
  if (!r) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(r.b64, 'base64'), {
    headers: { 'Content-Type': r.mime, 'Cache-Control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
  });
}
