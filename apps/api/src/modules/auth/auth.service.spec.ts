import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from './auth.service.js';
import type { UsersRepositoryPort } from './users.repository.js';

class InMemoryUsersRepository implements UsersRepositoryPort {
  private users: Array<{
    id: string;
    fullName: string;
    email: string;
    passwordHash: string;
    phone?: string;
    role: 'customer' | 'admin';
    status: 'active' | 'blocked';
    createdAt: string;
  }> = [];

  async findByEmail(email: string) {
    return this.users.find((u) => u.email === email) ?? null;
  }

  async findById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }

  private resetTokens = new Map<string, { id: string; expiresAt: Date }>();

  async savePasswordReset(id: string, tokenHash: string, expiresAt: Date) {
    for (const [hash, reset] of this.resetTokens) {
      if (reset.id === id) this.resetTokens.delete(hash);
    }
    this.resetTokens.set(tokenHash, { id, expiresAt });
  }

  async hasValidPasswordReset(tokenHash: string) {
    const reset = this.resetTokens.get(tokenHash);
    return Boolean(reset && reset.expiresAt > new Date());
  }

  async consumePasswordReset(tokenHash: string, passwordHash: string) {
    const reset = this.resetTokens.get(tokenHash);
    if (!reset || reset.expiresAt <= new Date()) return false;
    const user = await this.findById(reset.id);
    if (!user || !this.resetTokens.delete(tokenHash)) return false;
    user.passwordHash = passwordHash;
    return true;
  }

  async findAll() {
    return this.users.map(({ passwordHash: _p, ...rest }) => rest);
  }

  async create(input: {
    fullName: string;
    email: string;
    passwordHash: string;
    phone?: string;
    role: 'customer' | 'admin';
  }) {
    const existing = await this.findByEmail(input.email);
    if (existing) {
      throw new ConflictException('Email đã được đăng ký');
    }
    const created = {
      id: `user-${this.users.length + 1}`,
      ...input,
      status: 'active' as const,
      createdAt: new Date().toISOString(),
    };
    this.users.push(created);
    return created;
  }
}

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(() => {
    service = new AuthService(new InMemoryUsersRepository());
  });

  it('registers a customer, hashes the password, and issues JWT access and refresh tokens', async () => {
    const session = await service.register({
      fullName: 'An Nguyễn',
      email: 'an.nguyen@email.com',
      password: 'password123',
      phone: '0901234567',
    });

    expect(session.user.email).toBe('an.nguyen@email.com');
    expect(session.user.role).toBe('customer');
    expect(session.accessToken.split('.')).toHaveLength(3);
    expect(session.refreshToken.split('.')).toHaveLength(3);

    const verified = service.verifyAccessToken(session.accessToken);
    expect(verified.sub).toBe(session.user.id);
    expect(verified.role).toBe('customer');
  });

  it('logs in with valid credentials and rejects wrong passwords', async () => {
    await service.register({
      fullName: 'Thu Hà',
      email: 'thuha@email.com',
      password: 'password123',
    });

    const loggedIn = await service.login({
      email: 'thuha@email.com',
      password: 'password123',
    });
    expect(loggedIn.user.fullName).toBe('Thu Hà');

    await expect(
      service.login({
        email: 'thuha@email.com',
        password: 'wrong-password',
      }),
    ).rejects.toThrow(new UnauthorizedException('Email hoặc mật khẩu không chính xác'));
    await expect(service.login({ email: 'unknown@example.invalid', password: 'wrong-password' }))
      .rejects.toThrow(new UnauthorizedException('Email hoặc mật khẩu không chính xác'));
  });
});

it('resets the password from the emailed URL and rejects reusing or expiring the link', async () => {
  const service = new AuthService(new InMemoryUsersRepository());
  const email = 'preview-test@example.invalid';
  await service.register({ email, fullName: 'Preview test', password: 'initial-password' });
  vi.useFakeTimers();
  vi.stubEnv('AUTH_RESET_ORIGIN', 'https://preview.example.invalid');
  vi.stubEnv('AUTH_RESET_FROM', 'test@example.invalid');
  vi.stubEnv('RESEND_API_KEY', 'fake-key');
  const send = vi.fn(async (_url: string, _options?: RequestInit) => Response.json({ id: 'fake-delivery' }));
  vi.stubGlobal('fetch', send);
  try {
    async function requestToken() {
      const request = service.requestPasswordReset(email);
      await vi.advanceTimersByTimeAsync(5500);
      await request;
      const body = JSON.parse(String(send.mock.lastCall?.[1]?.body)) as { to: string[]; text: string };
      expect(body.to).toEqual([email]);
      const token = /#reset=([0-9a-f]{64})/.exec(body.text)?.[1];
      expect(token).toBeTruthy();
      return token;
    }
    const token = await requestToken();
    await expect(service.passwordResetStatus(token)).resolves.toEqual({ valid: true });
    await expect(service.confirmPasswordReset({ token, password: 'changed-password' })).resolves.toHaveProperty('message');
    await expect(service.passwordResetStatus(token)).rejects.toThrow('đã hết hạn');
    await expect(service.confirmPasswordReset({ token, password: 'another-password' })).rejects.toThrow('đã hết hạn');
    await expect(service.login({ email, password: 'initial-password' })).rejects.toThrow(UnauthorizedException);
    await expect(service.login({ email, password: 'changed-password' })).resolves.toMatchObject({ user: { email } });
    const expiredToken = await requestToken();
    await vi.advanceTimersByTimeAsync(15 * 60 * 1000);
    await expect(service.passwordResetStatus(expiredToken)).rejects.toThrow('đã hết hạn');
    await expect(service.confirmPasswordReset({ token: expiredToken, password: 'another-password' })).rejects.toThrow('đã hết hạn');
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
