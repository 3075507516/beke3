import { onRequest as handleFoxApi } from '../functions/api/[[route]]';

export async function GET(request: Request): Promise<Response> {
  return handleFoxApi({
    request,
    env: {},
    params: {},
    waitUntil: () => {},
    next: () => new Response('Not Found', { status: 404 }),
    data: {},
  });
}
