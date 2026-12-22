import { connect } from 'cloudflare:sockets';

/**
 * Cloudflare Pages Functions middleware.
 * Injects the native Cloudflare Workers TCP socket implementation into globalThis
 * so shared mail/IMAP modules stay free of direct "cloudflare:sockets" imports
 * and bundle cleanly on Alibaba Cloud ESA Pages, Tencent Cloud EdgeOne Pages, and Vercel.
 */
export const onRequest = async (context: any) => {
  (globalThis as any).__FOX3_CF_SOCKETS__ = { connect };
  return context.next();
};
