import { neon } from '@neondatabase/serverless';
let s;
export function getSql() {
  if (!s) s = neon(process.env.DATABASE_URL);
  return s;
}
