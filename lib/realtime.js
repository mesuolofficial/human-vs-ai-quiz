import crypto from 'crypto';

// Sends one event to the Pusher channel "quiz" using Pusher's REST API (no extra package).
// If the Pusher keys are not set, it does nothing and the public screen falls back to polling.
export async function trigger(payload) {
  const { PUSHER_APP_ID: id, PUSHER_KEY: key, PUSHER_SECRET: secret, PUSHER_CLUSTER: cluster } = process.env;
  if (!id || !key || !secret || !cluster) { console.warn('Pusher is not configured: missing PUSHER_* environment variables'); return; }
  const body = JSON.stringify({ name: 'update', channel: 'quiz', data: JSON.stringify(payload) });
  const path = `/apps/${id}/events`;
  const params = {
    auth_key: key,
    auth_timestamp: String(Math.floor(Date.now() / 1000)),
    auth_version: '1.0',
    body_md5: crypto.createHash('md5').update(body).digest('hex'),
  };
  const qs = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  const sig = crypto.createHmac('sha256', secret).update(`POST\n${path}\n${qs}`).digest('hex');
  try {
    const res = await fetch(`https://api-${cluster}.pusher.com${path}?${qs}&auth_signature=${sig}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body,
    });
    if (!res.ok) console.error('Pusher rejected the event', res.status, await res.text());
  } catch (e) {
    console.error('Pusher request failed', e);
  }
}
