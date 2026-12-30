import { receive } from './receive';
import type { Env } from './env';

/* Cloudflare serves the files of the site by itself. Only what is sent to /api, and what is not there, comes here. */
const worker = {
  fetch(request: Request, env: Env): Response | Promise<Response> {
    if (new URL(request.url).pathname !== '/api/message') return env.ASSETS.fetch(request);
    if (request.method === 'POST') return receive(request, env);
    return new Response(null, { status: 405, headers: { Allow: 'POST' } });
  },
};

export default worker;
