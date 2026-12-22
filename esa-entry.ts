import { onRequest as handleFoxApi } from './functions/api/[[route]]';

/**
 * Alibaba Cloud ESA Pages Edge Function entry.
 * Routes /api and /api/* requests to the shared Web-standard handler
 * (supporting single-variable ADMIN_PASSWORD login and session tokens)
 * and delegates all other requests to static assets.
 */
export default {
  async fetch(request: Request, env: Record<string, any> = {}, ctx?: any): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      return handleFoxApi({
        request,
        env,
        params: {},
        waitUntil: typeof ctx?.waitUntil === 'function' ? ctx.waitUntil.bind(ctx) : () => {},
        next: () => (env?.ASSETS?.fetch ? env.ASSETS.fetch(request) : new Response('Not Found', { status: 404 })),
        data: {},
      });
    }
    if (env?.ASSETS?.fetch) {
      return env.ASSETS.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
