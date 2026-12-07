// @vitest-environment node
import { NextRequest } from 'next/server';
import { afterEach, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const origin = 'https://store.example';
const credentials = { user: { id: 'member-preview', role: 'customer' }, accessToken: 'private-token', expiresInSeconds: 3600 };
const params = (path: string) => ({ params: Promise.resolve({ path: path.split('/') }) });

afterEach(() => vi.unstubAllGlobals());

it('keeps Google tokens in an HttpOnly cookie and returns only the customer profile', async () => {
  const upstream = vi.fn().mockResolvedValue(Response.json(credentials));
  vi.stubGlobal('fetch', upstream);
  const res = await POST(new NextRequest(origin + '/api/storefront/auth/google', {
    method: 'POST', headers: { origin }, body: JSON.stringify({ credential: 'test-fixture' }),
  }), params('auth/google'));
  expect(res.status).toBe(200);
  expect(res.headers.get('set-cookie')).toMatch(/HttpOnly/i);
  expect(res.headers.get('set-cookie')).toMatch(/SameSite=lax/i);
  expect(await res.json()).toEqual({ user: credentials.user });
  expect(upstream.mock.calls[0]?.[0]).toContain('/auth/google');
});

it('rejects cross-site sign-in and returns 401 for a missing browser session', async () => {
  const upstream = vi.fn();
  vi.stubGlobal('fetch', upstream);
  const login = new NextRequest(origin + '/api/storefront/auth/login', {
    method: 'POST', headers: { origin: 'https://different.example' },
  });
  expect((await POST(login, params('auth/login'))).status).toBe(403);
  expect((await GET(new NextRequest(origin + '/api/storefront/auth/profile'), params('auth/profile'))).status).toBe(401);
  expect(upstream).not.toHaveBeenCalled();
});
