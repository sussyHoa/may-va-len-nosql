import { createHmac } from 'node:crypto';
import type { Request, Response } from 'express';
import type { Model } from 'mongoose';
import { afterEach, expect, it, vi } from 'vitest';
import { AuthAttempt, AuthAttemptsService, authClientIp } from './auth-attempts.service.js';

afterEach(() => vi.unstubAllEnvs());

it('accepts a signed storefront address and ignores an unsigned address', () => {
  vi.stubEnv('AUTH_PROXY_SECRET', 'test-only-forwarding-secret');
  const remote = '192.0.2.21';
  const forwarded = '198.51.100.12';
  const timestamp = String(Date.now());
  const headers: Record<string, string> = {
    'X-Storefront-IP': forwarded, 'X-Storefront-Time': timestamp,
  };
  const request = { ip: remote, get: (key: string) => headers[key] } as unknown as Request;
  expect(authClientIp(request)).toBe(remote);
  headers['X-Storefront-Signature'] = createHmac('sha256', process.env.AUTH_PROXY_SECRET!)
    .update(`${forwarded}:${timestamp}`).digest('hex');
  expect(authClientIp(request)).toBe(forwarded);
});

it('rejects attempt six and supplies a retry delay', async () => {
  let count = 0;
  const expiresAt = new Date(Date.now() + 600_000);
  const store = {
    findOneAndUpdate: vi.fn(() => ({ lean: async () => ({ count: ++count, expiresAt }) })),
  } as unknown as Model<AuthAttempt>;
  const req = { ip: '192.0.2.30', get: () => undefined } as unknown as Request;
  const setHeader = vi.fn();
  const res = { setHeader } as unknown as Response;
  const limiter = new AuthAttemptsService(store);
  for (let i = 0; i < 5; i++) await limiter.reserve(req, res, 'login', 5);
  await expect(limiter.reserve(req, res, 'login', 5)).rejects.toMatchObject({ status: 429 });
  expect(setHeader).toHaveBeenCalledWith('Retry-After', expect.any(Number));
});
