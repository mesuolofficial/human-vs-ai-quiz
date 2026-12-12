import crypto from 'crypto';
import { getSql } from '@/lib/db';
import { guard, json } from '@/lib/auth';
export const dynamic = 'force-dynamic';

const tok = () => crypto.randomBytes(12).toString('hex');
const okImg = (i) => i && typeof i.data === 'string' && i.data.length > 100 && i.data.length < 4_000_000;
const mimeOf = (m) => (['image/jpeg', 'image/png', 'image/webp'].includes(m) ? m : 'image/jpeg');
const teamOf = (v) => (v === null || v === undefined ? null : Number(v));

// Saves one pair. The two images get random tokens and a random left/right position.
export async function POST(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const teamId = teamOf(b.team_id), qno = Number(b.qno);
  if ((teamId !== null && !Number.isInteger(teamId)) || !Number.isInteger(qno) || qno < 1 || qno > 20) return json({ error: 'Bad team or question number' }, 400);
  if (!okImg(b.ai) || !okImg(b.real)) return json({ error: 'Upload both images (AI and real)' }, 400);
  const sql = getSql();
  const old = (await sql`select tok_l, tok_r from round_pairs where team_id is not distinct from ${teamId}::int and qno=${qno}`)[0];
  const aiLeft = crypto.randomInt(2) === 0;
  const tAi = tok(), tReal = tok();
  await sql`insert into round_images (token, mime, data) values (${tAi}, ${mimeOf(b.ai.mime)}, decode(${b.ai.data}, 'base64'))`;
  await sql`insert into round_images (token, mime, data) values (${tReal}, ${mimeOf(b.real.mime)}, decode(${b.real.data}, 'base64'))`;
  await sql`delete from round_pairs where team_id is not distinct from ${teamId}::int and qno=${qno}`;
  await sql`insert into round_pairs (team_id, qno, tok_l, tok_r, ai_pos, note)
    values (${teamId}, ${qno}, ${aiLeft ? tAi : tReal}, ${aiLeft ? tReal : tAi}, ${aiLeft ? 'L' : 'R'}, ${String(b.note || '').trim() || null})`;
  if (old) await sql`delete from round_images where token=${old.tok_l} or token=${old.tok_r}`;
  return json({ ok: true });
}

export async function DELETE(req) {
  const g = await guard(); if (g) return g;
  const b = await req.json().catch(() => ({}));
  const teamId = teamOf(b.team_id), qno = Number(b.qno);
  const sql = getSql();
  const old = (await sql`select tok_l, tok_r from round_pairs where team_id is not distinct from ${teamId}::int and qno=${qno}`)[0];
  await sql`delete from round_pairs where team_id is not distinct from ${teamId}::int and qno=${qno}`;
  if (old) await sql`delete from round_images where token=${old.tok_l} or token=${old.tok_r}`;
  return json({ ok: true });
}
