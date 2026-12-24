import { onRequest as handleFoxApi } from './functions/api/[[route]]';

/**
 * Alibaba Cloud ESA Pages Edge Function entry.
 * Explicitly references env.ADMIN_PASSWORD / env.ADMIN_USERNAME so ESA's
 * lazy env parser resolves them, and forwards the original env Proxy intact
 * (never spreading or iterating it with Object.entries).
 */
export default {
  async fetch(request: Request, env?: Record<string, any>, ctx?: any): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const globalEnv = (globalThis as any)?.env;
      const baseEnv = env && typeof env === 'object' ? env : (globalEnv && typeof globalEnv === 'object' ? globalEnv : {});
      // Explicit property access triggers lazy env resolution in Alibaba Cloud ESA Edge Routines.
      const directAdminPassword = env?.ADMIN_PASSWORD ?? globalEnv?.ADMIN_PASSWORD;
      const directAdminUsername = env?.ADMIN_USERNAME ?? globalEnv?.ADMIN_USERNAME;
      const runtimeEnv = new Proxy({}, {
        get(_target, prop) {
          if (prop === 'ADMIN_PASSWORD' && directAdminPassword !== undefined && directAdminPassword !== null && directAdminPassword !== '') {
            return directAdminPassword;
          }
          if (prop === 'ADMIN_USERNAME' && directAdminUsername !== undefined && directAdminUsername !== null && directAdminUsername !== '') {
            return directAdminUsername;
          }
          try {
            const val = baseEnv[prop];
            return typeof val === 'function' ? val.bind(baseEnv) : val;
          } catch {
            return undefined;
          }
        },
        has(_target, prop) {
          if (prop === 'ADMIN_PASSWORD' && directAdminPassword !== undefined && directAdminPassword !== null && directAdminPassword !== '') {
            return true;
          }
          if (prop === 'ADMIN_USERNAME' && directAdminUsername !== undefined && directAdminUsername !== null && directAdminUsername !== '') {
            return true;
          }
          try {
            return prop in baseEnv;
          } catch {
            return false;
          }
        },
      });
      return handleFoxApi({
        request,
        env: runtimeEnv,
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
