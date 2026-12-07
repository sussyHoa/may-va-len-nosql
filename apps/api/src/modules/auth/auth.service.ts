import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash, createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import {
  LoginInputSchema,
  RegisterInputSchema,
  SavedAddressInputSchema,
  type AuthSession,
  type UserProfile,
  type UserRole,
} from '@handmade/shared-types';
import { z } from 'zod';
import { OAuth2Client } from 'google-auth-library';
import { USERS_REPOSITORY, type UsersRepositoryPort } from './users.repository.js';

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access' | 'refresh';
  exp: number;
}

const ACCESS_TTL_SECONDS = 3600;
const REFRESH_TTL_SECONDS = 7 * 24 * 3600;
export const DEMO_ADMIN_PASSWORD = 'handmade_admin_2026';

function base64UrlEncode(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function base64UrlDecode(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const storedKey = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedKey.length) return false;
  return timingSafeEqual(derived, storedKey);
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly missingAccountHash = hashPassword(randomBytes(32).toString('hex'));
  private readonly google = new OAuth2Client();
  private readonly secret: string;

  constructor(
    @Inject(USERS_REPOSITORY)
    private readonly usersRepository: UsersRepositoryPort,
  ) {
    const configuredSecret = process.env.JWT_SECRET;
    if (process.env.NODE_ENV === 'production' && (configuredSecret?.length ?? 0) < 32) {
      throw new Error('Production requires JWT_SECRET with at least 32 characters');
    }
    this.secret = configuredSecret ?? 'handmade-nosql-dev-jwt-secret';
  }

  private signJwt(claims: Omit<JwtClaims, 'exp'>, ttlSeconds: number): string {
    const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        ...claims,
        exp: Math.floor(Date.now() / 1000) + ttlSeconds,
      }),
    );
    const signature = createHmac('sha256', this.secret)
      .update(`${header}.${payload}`)
      .digest('base64url');
    return `${header}.${payload}.${signature}`;
  }

  verifyAccessToken(token: string): JwtClaims {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException('Token không hợp lệ');
    }
    const [header, payload, signature] = parts as [string, string, string];
    const expectedSig = createHmac('sha256', this.secret)
      .update(`${header}.${payload}`)
      .digest('base64url');

    if (!/^[A-Za-z0-9_-]{43}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
      throw new UnauthorizedException('Chữ ký token không hợp lệ');
    }

    const decoded = JSON.parse(base64UrlDecode(payload)) as JwtClaims;
    if (decoded.type !== 'access') {
      throw new UnauthorizedException('Cần sử dụng access token');
    }
    if (decoded.exp <= Math.floor(Date.now() / 1000)) {
      throw new UnauthorizedException('Token đã hết hạn');
    }
    return decoded;
  }

  authenticate(authorization: string | undefined, ...roles: UserRole[]): JwtClaims {
    if (!authorization?.startsWith('Bearer ')) throw new UnauthorizedException('Thiếu access token');
    const claims = this.verifyAccessToken(authorization.slice(7).trim());
    if (roles.length && !roles.includes(claims.role)) throw new ForbiddenException('Không đủ quyền truy cập');
    return claims;
  }

  private buildSession(user: UserProfile): AuthSession {
    const accessToken = this.signJwt(
      { sub: user.id, email: user.email, role: user.role, type: 'access' },
      ACCESS_TTL_SECONDS,
    );
    const refreshToken = this.signJwt(
      { sub: user.id, email: user.email, role: user.role, type: 'refresh' },
      REFRESH_TTL_SECONDS,
    );
    return {
      accessToken,
      refreshToken,
      expiresInSeconds: ACCESS_TTL_SECONDS,
      user,
    };
  }

  async register(rawInput: unknown, role: UserRole = 'customer'): Promise<AuthSession> {
    const parsed = RegisterInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException({
        message: parsed.error.issues[0]?.message ?? 'Thông tin đăng ký không hợp lệ',
        issues: parsed.error.issues,
      });
    }

    const created = await this.usersRepository.create({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      passwordHash: hashPassword(parsed.data.password),
      phone: parsed.data.phone,
      role,
    });

    const { passwordHash: _p, ...profile } = created;
    return this.buildSession(profile);
  }

  async login(rawInput: unknown): Promise<AuthSession> {
    const parsed = LoginInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException({
        message: parsed.error.issues[0]?.message ?? 'Thông tin đăng nhập không hợp lệ',
      });
    }

    const found = await this.usersRepository.findByEmail(parsed.data.email);
    const passwordMatches = verifyPassword(parsed.data.password, found?.passwordHash ?? this.missingAccountHash);
    if (!found || found.status !== 'active' ||
      (process.env.NODE_ENV === 'production' && found.role === 'admin' && parsed.data.password === DEMO_ADMIN_PASSWORD) ||
      !passwordMatches) {
      throw new UnauthorizedException('Email hoặc mật khẩu không chính xác');
    }

    const { passwordHash: _p, ...profile } = found;
    return this.buildSession(profile);
  }

  async loginWithGoogle(credential: unknown): Promise<AuthSession> {
    const audience = process.env.GOOGLE_CLIENT_ID?.trim();
    if (!audience) throw new ServiceUnavailableException('Đăng nhập Google hiện chưa khả dụng');
    if (typeof credential !== 'string' || credential.length > 8192) {
      throw new BadRequestException('Thông tin đăng nhập Google không hợp lệ');
    }

    const ticket = await this.google.verifyIdToken({ idToken: credential, audience }).catch(() => {
      throw new UnauthorizedException('Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn');
    });
    const identity = ticket.getPayload();
    if (!identity?.sub || !identity.email || !identity.email_verified) {
      throw new UnauthorizedException('Google chưa xác minh email của tài khoản này');
    }

    let user = await this.usersRepository.findByGoogleSubject?.(identity.sub);
    if (!user) {
      try {
        user = await this.usersRepository.create({
          email: identity.email,
          fullName: identity.name?.trim().slice(0, 100) || 'Khách hàng Mây & Len',
          passwordHash: hashPassword(randomBytes(32).toString('hex')),
          googleSubject: identity.sub,
          role: 'customer',
        });
      } catch (error) {
        if (!(error instanceof ConflictException)) throw error;
        user = await this.usersRepository.findByGoogleSubject?.(identity.sub);
        if (!user) throw new ConflictException('Email đã có tài khoản. Bạn hãy đăng nhập bằng mật khẩu.');
      }
    }
    if (user.status !== 'active' || user.role !== 'customer') {
      throw new ForbiddenException('Tài khoản này không thể đăng nhập bằng Google');
    }
    const { passwordHash: _p, ...profile } = user;
    return this.buildSession(profile);
  }

  async getProfile(id: string, ...roles: UserRole[]): Promise<UserProfile> {
    const user = await this.usersRepository.findById(id);
    if (!user || user.status !== 'active' || !roles.includes(user.role)) {
      throw new UnauthorizedException('Phiên đăng nhập không còn hiệu lực');
    }
    const { passwordHash: _passwordHash, ...profile } = user;
    return profile;
  }

  async requestPasswordReset(email: unknown) {
    const parsed = z.string().trim().email().max(254).safeParse(email);
    if (!parsed.success) throw new BadRequestException('Email chưa đúng định dạng.');
    const key = process.env.RESEND_API_KEY;
    const from = process.env.AUTH_RESET_FROM;
    const origin = process.env.AUTH_RESET_ORIGIN;
    if (!key || !from || !origin) throw new ServiceUnavailableException('Email đặt lại mật khẩu chưa khả dụng.');
    const resetUrl = new URL('/account', origin);
    if (resetUrl.protocol !== 'https:') throw new ServiceUnavailableException('Email đặt lại mật khẩu chưa khả dụng.');
    const result = { message: 'Nếu email có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu.' };
    const waitForResponse = new Promise<void>((resolve) => setTimeout(resolve, 5500));
    const user = await this.usersRepository.findByEmail(parsed.data);
    if (!user || user.role !== 'customer' || user.status !== 'active') {
      await waitForResponse;
      return result;
    }
    const token = randomBytes(32).toString('hex');
    await this.usersRepository.savePasswordReset?.(user.id, createHash('sha256').update(token).digest('hex'),
      new Date(Date.now() + 15 * 60 * 1000));
    resetUrl.hash = new URLSearchParams({ reset: token }).toString();
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from, to: [user.email], subject: 'Đặt lại mật khẩu Mây & Len',
          text: `Liên kết đặt lại mật khẩu có hiệu lực trong 15 phút: ${resetUrl}. Nếu bạn không yêu cầu, hãy bỏ qua email này.`,
        }),
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) this.logger.warn(`Password reset mail failed: HTTP ${response.status}`);
    } catch {
      this.logger.warn('Password reset mail could not reach the provider');
    }
    await waitForResponse;
    return result;
  }

  async passwordResetStatus(token: unknown) {
    const parsed = z.string().regex(/^[0-9a-f]{64}$/).safeParse(token);
    if (!parsed.success || !await this.usersRepository.hasValidPasswordReset?.(
      createHash('sha256').update(parsed.data).digest('hex'),
    )) {
      throw new BadRequestException('Liên kết đã hết hạn hoặc đã được sử dụng.');
    }
    return { valid: true };
  }

  async confirmPasswordReset(body: unknown) {
    const parsed = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/), password: z.string().min(8).max(128) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException('Liên kết hoặc mật khẩu mới không hợp lệ.');
    const tokenHash = createHash('sha256').update(parsed.data.token).digest('hex');
    if (!await this.usersRepository.consumePasswordReset?.(tokenHash, hashPassword(parsed.data.password))) {
      throw new BadRequestException('Liên kết đã hết hạn hoặc đã được sử dụng.');
    }
    return { message: 'Đã đặt lại mật khẩu. Bạn có thể đăng nhập bằng mật khẩu mới.' };
  }

  async listUsers(): Promise<{ items: UserProfile[] }> {
    const items = await this.usersRepository.findAll();
    return { items };
  }

  async getArtisanName(id: string): Promise<string> {
    const user = /^[a-fA-F0-9]{24}$/.test(id) ? await this.usersRepository.findById(id) : null;
    if (!user || user.role !== 'artisan' || user.status !== 'active') {
      throw new BadRequestException('Thợ thủ công được chọn không hợp lệ');
    }
    return user.fullName;
  }

  async getAddresses(id: string) {
    return { items: await this.usersRepository.listAddresses?.(id) ?? [] };
  }

  async addAddress(id: string, body: unknown) {
    const parsed = SavedAddressInputSchema.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.issues[0]?.message);
    const address = { ...parsed.data, id: randomUUID() };
    if (!await this.usersRepository.addAddress?.(id, address)) {
      throw new ConflictException('Sổ địa chỉ đã đủ 8 địa chỉ');
    }
    return address;
  }

  async removeAddress(id: string, addressId: string) {
    if (!await this.usersRepository.removeAddress?.(id, addressId)) {
      throw new NotFoundException('Không tìm thấy địa chỉ');
    }
    return { deleted: true };
  }
}
