import { onRequest as handleFoxApi } from './functions/api/[[route]]';

function readProp(obj: any, key: string): any {
  if (!obj || typeof obj !== 'object') return undefined;
  try {
    return obj[key];
  } catch {
    return undefined;
  }
}

function isNonEmpty(val: any): boolean {
  return val !== undefined && val !== null && val !== '';
}

/**
 * Alibaba Cloud ESA Pages Edge Function entry.
 * Uses Alibaba Cloud ESA's official signature: fetch(request, context, env),
 * where runtime variables and encrypted secrets are passed in the 3rd argument `env`.
 * Also falls back to the 2nd argument / globalThis.env for compatibility.
 */
export default {
  async fetch(
    request: Request,
    context?: Record<string, any>,
    env?: Record<string, any>,
  ): Promise<Response> {
    const url = new URL(request.url);
    const globalEnv = (globalThis as any)?.env;
    const isSecondCtx = typeof context?.waitUntil === 'function';
    const isThirdCtx = typeof env?.waitUntil === 'function';

    // Explicit dot-access on `env` (3rd arg) triggers Alibaba Cloud ESA's lazy env parser.
    const esaAdminPassword = env ? env.ADMIN_PASSWORD : undefined;
    const esaAdminUsername = env ? env.ADMIN_USERNAME : undefined;
    const ctxAdminPassword = context ? context.ADMIN_PASSWORD : undefined;
    const ctxAdminUsername = context ? context.ADMIN_USERNAME : undefined;

    const primaryEnv = !isThirdCtx && env && typeof env === 'object'
      ? env
      : !isSecondCtx && context && typeof context === 'object'
        ? context
        : (globalEnv && typeof globalEnv === 'object' ? globalEnv : {});
    const secondaryEnv = primaryEnv === env ? context : env;
    const execCtx = isSecondCtx ? context : (isThirdCtx ? env : undefined);

    const resolveAssets = () => {
      const a1 = readProp(primaryEnv, 'ASSETS');
      if (a1 && typeof a1.fetch === 'function') return a1;
      const a2 = readProp(secondaryEnv, 'ASSETS');
      if (a2 && typeof a2.fetch === 'function') return a2;
      const a3 = readProp(globalEnv, 'ASSETS');
      if (a3 && typeof a3.fetch === 'function') return a3;
      return null;
    };

    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const directAdminPassword = isNonEmpty(esaAdminPassword)
        ? esaAdminPassword
        : isNonEmpty(ctxAdminPassword)
          ? ctxAdminPassword
          : readProp(globalEnv, 'ADMIN_PASSWORD');
      const directAdminUsername = isNonEmpty(esaAdminUsername)
        ? esaAdminUsername
        : isNonEmpty(ctxAdminUsername)
          ? ctxAdminUsername
          : readProp(globalEnv, 'ADMIN_USERNAME');

      const runtimeEnv = new Proxy({}, {
        get(_target, prop) {
          if (prop === 'ADMIN_PASSWORD' && isNonEmpty(directAdminPassword)) {
            return directAdminPassword;
          }
          if (prop === 'ADMIN_USERNAME' && isNonEmpty(directAdminUsername)) {
            return directAdminUsername;
          }
          if (typeof prop !== 'string') return undefined;
          const v1 = readProp(primaryEnv, prop);
          if (isNonEmpty(v1)) return typeof v1 === 'function' ? v1.bind(primaryEnv) : v1;
          const v2 = readProp(secondaryEnv, prop);
          if (isNonEmpty(v2)) return typeof v2 === 'function' ? v2.bind(secondaryEnv) : v2;
          const v3 = readProp(globalEnv, prop);
          if (isNonEmpty(v3)) return typeof v3 === 'function' ? v3.bind(globalEnv) : v3;
          return v1;
        },
        has(_target, prop) {
          if (prop === 'ADMIN_PASSWORD' && isNonEmpty(directAdminPassword)) return true;
          if (prop === 'ADMIN_USERNAME' && isNonEmpty(directAdminUsername)) return true;
          if (typeof prop !== 'string') return false;
          try {
            if (primaryEnv && prop in primaryEnv) return true;
          } catch {}
          try {
            if (secondaryEnv && prop in secondaryEnv) return true;
          } catch {}
          try {
            if (globalEnv && prop in globalEnv) return true;
          } catch {}
          return false;
        },
      });

      const assets = resolveAssets();
      return handleFoxApi({
        request,
        env: runtimeEnv,
        params: {},
        waitUntil: typeof execCtx?.waitUntil === 'function' ? execCtx.waitUntil.bind(execCtx) : () => {},
        next: () => (assets ? assets.fetch(request) : new Response('Not Found', { status: 404 })),
        data: {},
      });
    }

    const assets = resolveAssets();
    if (assets) {
      return assets.fetch(request);
    }
    return new Response('Not Found', { status: 404 });
  },
};
