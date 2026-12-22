import { onRequest as handleFoxApi } from '../functions/api/[[route]]';

function buildForwardedRequest(request: Request): Request {
  const url = new URL(request.url);
  if (url.pathname === '/api/index' && url.searchParams.has('__fox_path')) {
    const rawSubPath = url.searchParams.get('__fox_path') || '';
    const cleanedSubPath = rawSubPath.replace(/^\/+/, '');
    url.searchParams.delete('__fox_path');
    url.pathname = cleanedSubPath ? `/api/${cleanedSubPath}` : '/api';
    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    return new Request(url.toString(), {
      method: request.method,
      headers: request.headers,
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
    } as RequestInit);
  }
  return request;
}

/**
 * Vercel Web-standard catch-all handler for /api/*.
 * Reads ADMIN_PASSWORD and optional integrations from process.env inside handleFoxApi.
 */
export default {
  async fetch(request: Request): Promise<Response> {
    const forwardedRequest = buildForwardedRequest(request);
    return handleFoxApi({
      request: forwardedRequest,
      env: {},
      params: {},
      waitUntil: () => {},
      next: () => new Response('Not Found', { status: 404 }),
      data: {},
    });
  },
};
