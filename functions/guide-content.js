import {guide} from '../server/guide.js';

const database = 'https://interaction-tree-default-rtdb.asia-southeast1.firebasedatabase.app';

function reply(status) {
  return Response.json(status === 200 ? {html: guide} : {error: status}, {
    status, headers: {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}
  });
}

export async function serveGuide(request, transport = fetch) {
  if (request.method !== 'GET') return reply(405);
  const uid = request.headers.get('X-Session-Uid') || '';
  const token = /^Bearer ([\w.-]+)$/.exec(request.headers.get('Authorization'))?.[1];
  if (!token || !/^[\w-]{1,128}$/.test(uid)) return reply(401);

  // The Firebase rules restrict this read to the token's own anonymous UID.
  try {
    const response = await transport(database + '/sessions/' + uid + '.json?auth=' + encodeURIComponent(token),
      {redirect: 'manual', signal: AbortSignal.timeout(10000)});
    if (!response.ok) return reply([401,403].includes(response.status) ? 401 : 503);
    const session = await response.json();
    if (session?.level !== 'admin' || !Number.isFinite(session.at) ||
        session.at <= Date.now() - 43200000 || session.at > Date.now() + 30000) return reply(403);
    return reply(200);
  } catch {
    return reply(503);
  }
}

export const onRequest = ({request}) => serveGuide(request);
