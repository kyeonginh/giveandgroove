import {adminStatus} from '../server/operator.js';
import {wrappingKey} from '../server/ending-key.js';
import {envelope} from '../server/ending-envelope.js';

const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
const headers = {'Cache-Control':'private, no-store','Content-Type':'application/octet-stream',
  'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};

async function mediaKey(env) {
  // A dedicated media secret takes precedence, including after a credential rotation.
  if (env.ENDING_MEDIA_KEY) {
    const key = bytes(env.ENDING_MEDIA_KEY);
    if (key.length !== 32) throw new Error('Invalid media key');
    return key;
  }
  const sealed = bytes(envelope);
  const key = await wrappingKey(env.WALL_STAFF_PASSWORD, sealed.slice(0,32));
  return crypto.subtle.decrypt({name:'AES-GCM',iv:sealed.slice(32,44)}, key, sealed.slice(44));
}

export async function serveMusic(request, env, transport = fetch) {
  const probe = request.method === 'HEAD';
  if (!probe) {
    const status = await adminStatus(request, transport);
    if (status !== 200) return new Response(null,{status,headers});
  }
  try {
    const key = await mediaKey(env);
    return new Response(probe ? null : key,{status:probe ? 204 : 200,headers});
  } catch {
    return new Response(null,{status:503,headers});
  }
}
export const onRequest = ({request,env}) => serveMusic(request,env);
