import { onRequest as handleFoxApi } from '../../functions/api/[[route]]';

/**
 * Tencent Cloud EdgeOne Pages Edge Functions catch-all adapter for /api/*.
 * Delegates all API routes (including ADMIN_PASSWORD login & session checks)
 * to the shared Web-standard handler in functions/api/[[route]].ts.
 */
export async function onRequest(context: any): Promise<Response> {
  return handleFoxApi({
    request: context.request,
    env: context?.env || {},
    params: context?.params || {},
    waitUntil: typeof context?.waitUntil === 'function' ? context.waitUntil.bind(context) : () => {},
    next: typeof context?.next === 'function' ? context.next.bind(context) : () => new Response('Not Found', { status: 404 }),
    data: context?.data || {},
  });
}

export default onRequest;
