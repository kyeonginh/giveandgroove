import {guide} from '../server/guide.js';
import {adminStatus} from '../server/operator.js';

function reply(status) {
  return Response.json(status === 200 ? {html: guide} : {error: status}, {
    status, headers: {'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff'}
  });
}

export async function serveGuide(request, transport = fetch) {
  return reply(await adminStatus(request, transport));
}

export const onRequest = ({request}) => serveGuide(request);
