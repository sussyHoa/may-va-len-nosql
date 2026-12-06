import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { NextRequest, NextResponse } from 'next/server';
import type { AuthSession } from '@handmade/shared-types';

const api = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';
const secure = process.env.NODE_ENV === 'production';
const cookie = secure ? '__Host-maylen-session' : 'maylen-session';
const mutations = new Set(['POST', 'PATCH', 'DELETE']);
const signIn = /^auth\/(login|register|google)$/;
const publicPosts = /^auth\/(password-reset|password-reset-confirm|password-reset-status)$/;
const routes: Record<string, RegExp> = {
  GET: /^(auth\/profile|auth\/addresses|carts\/(guest|user)\/[\w-]+|orders(?:\/[\w-]+)?|reviews\/vouchers|nosql-lab\/wishlist)$/,
  POST: /^(auth\/addresses|carts\/merge|carts\/(guest|user)\/[\w-]+\/items|orders(?:\/[\w-]+\/cancel)?|reviews|nosql-lab\/wishlist\/toggle)$/,
  PATCH: /^carts\/(guest|user)\/[\w-]+\/items$/,
  DELETE: /^auth\/addresses\/[\w-]+$/,
};

function reply(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } });
}

async function forward(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join('/');
  const method = req.method;
  const mutating = mutations.has(method);
  if (mutating && req.headers.get('origin') !== req.nextUrl.origin) {
    return reply({ message: 'Yêu cầu không hợp lệ.' }, 403);
  }

  const options = { httpOnly: true, secure, sameSite: 'lax' as const, path: '/' };
  if (path === 'auth/logout' && method === 'POST') {
    const response = reply({ ok: true });
    response.cookies.set(cookie, '', { ...options, maxAge: 0 });
    return response;
  }

  const authenticating = method === 'POST' && signIn.test(path);
  const reset = method === 'POST' && publicPosts.test(path);
  if (!authenticating && !reset && !routes[method]?.test(path)) {
    return reply({ message: 'Không tìm thấy chức năng.' }, 404);
  }

  const token = req.cookies.get(cookie)?.value;
  if (!token && path === 'auth/profile') return reply({ message: 'Vui lòng đăng nhập.' }, 401);
  const headers = new Headers();
  if (mutating) headers.set('Content-Type', 'application/json');
  if (token && !authenticating && !reset) headers.set('Authorization', `Bearer ${token}`);
  const proxySecret = process.env.AUTH_PROXY_SECRET;
  const clientIp = req.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim();
  if ((authenticating || reset) && proxySecret && clientIp && isIP(clientIp)) {
    const time = String(Date.now());
    headers.set('X-Storefront-IP', clientIp);
    headers.set('X-Storefront-Time', time);
    headers.set('X-Storefront-Signature', createHmac('sha256', proxySecret).update(`${clientIp}:${time}`).digest('hex'));
  }

  try {
    const upstream = await fetch(`${api}/${path}${method === 'GET' ? req.nextUrl.search : ''}`, {
      method, headers, body: mutating ? await req.text() : undefined,
      cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    const body = await upstream.json().catch(() => ({ message: 'Dịch vụ hiện chưa khả dụng.' }));
    if (!authenticating || !upstream.ok) {
      const response = reply(body, upstream.status);
      const retryAfter = upstream.headers.get('Retry-After');
      if (retryAfter) response.headers.set('Retry-After', retryAfter);
      return response;
    }
    const session = body as AuthSession;
    if (session.user?.role !== 'customer' || !session.accessToken) {
      return reply({ message: 'Email hoặc mật khẩu không chính xác' }, 401);
    }
    const response = reply({ user: session.user });
    response.cookies.set(cookie, session.accessToken, { ...options, maxAge: session.expiresInSeconds });
    return response;
  } catch {
    return reply({ message: 'Không kết nối được. Kiểm tra mạng rồi thử lại.' }, 503);
  }
}

export { forward as GET, forward as POST, forward as PATCH, forward as DELETE };
