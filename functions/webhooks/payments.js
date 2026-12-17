import {configured, recordSale} from '../../server/wall-sales.js';

// SHA-256 fingerprint only. The original 256-bit random secret is never published.
const verifier = 'b67c4d9909335d0abdaf6e6bbec27b99b9f07d4ccc35ddf7ad296e1a1635171d';
const encoder = new TextEncoder();
const maxBytes = 65536;

function response(status, result, extra = {}) {
  return new Response(JSON.stringify({result}), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Giveandgroove-Receiver': 'payhere-v2',
      ...extra
    }
  });
}

async function matchesKey(key, digest) {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(key)));
  let mismatch = 0;
  for (let i = 0; i < bytes.length; i++) {
    mismatch |= bytes[i] ^ parseInt(digest.slice(i * 2, i * 2 + 2), 16);
  }
  return mismatch === 0;
}

async function readPayload(request) {
  if (!request.body) return response(400, 'invalid');
  const bytes = new Uint8Array(maxBytes);
  const reader = request.body.getReader();
  let size = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    if (size + value.length > maxBytes) {
      await reader.cancel();
      return response(413, 'too_large');
    }
    bytes.set(value, size);
    size += value.length;
  }
  return JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(bytes.subarray(0, size)));
}

export async function receive(request, env, transport) {
  const digest = env.PAYHERE_WEBHOOK_SHA256 ?? verifier;
  if (request.method !== 'POST') return response(405, 'post_only', {Allow:'POST',
    'X-Giveandgroove-Wall':configured(env) ? 'configured' : 'pending'});
  const key = request.headers.get('X-Payhere-Webhook-Key');
  if (!key || key.includes(',')) return response(401, 'unauthorized');
  // Payhere generates its key only after registration. Ask for a retry
  // during provisioning, never acknowledge unverified notifications.
  if (!/^[a-f0-9]{64}$/.test(digest)) return response(429, 'pending', {'Retry-After':'60'});
  if (!await matchesKey(key, digest)) return response(401, 'unauthorized');
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return response(415, 'json_required');
  }
  let event;
  try {
    event = await readPayload(request);
  } catch {
    return response(400, 'invalid');
  }
  if (event instanceof Response) return event;
  if (!event?.event_id || event.event_id !== request.headers.get('X-Payhere-Request-ID') ||
      typeof event.sid !== 'string' || (!event.sid.trim() || event.sid !== event.sid.trim()) || event.version !== 2 ||
      event.event_type !== 'payment.status_changed') return response(400, 'invalid');
  const p = event.data;
  if (typeof p?.pid !== 'string' || !/^[a-f0-9]{32}$/i.test(p.pid) ||
      !['CAPTURE','REFUND','PARTIAL_REFUND'].includes(p.payment_status) ||
      !Number.isFinite(p.captured_amount) || p.captured_amount < 0 ||
      (p.payment_status === 'CAPTURE' && (typeof p.captured_at !== 'string' ||
       !/Z$/.test(p.captured_at) || !Number.isFinite(Date.parse(p.captured_at))))) {
    return response(400, 'invalid');
  }
  if (p.payment_status !== 'CAPTURE' || p.captured_amount === 0) return response(200,'ignored');
  try {
    const result = await recordSale(env,event,transport);
    console.info('payhere.sale',result);
    return response(200,result);
  } catch {
    // Do not log exceptions: Firebase request URLs contain bearer tokens.
    // Ask Payhere to retry instead of acknowledging a missing write.
    console.warn('payhere.sale','pending');
    return response(429,'pending',{'Retry-After':'60'});
  }
}

export function onRequest({request, env}) {
  return receive(request, env);
}
