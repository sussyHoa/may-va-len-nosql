import { Body, Controller, Delete, Get, Headers, Inject, Param, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { AuthAttemptsService } from './auth-attempts.service.js';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService)
    private readonly authService: AuthService,
    @Inject(AuthAttemptsService) private readonly attempts: AuthAttemptsService,
  ) {}

  @Post('register')
  async register(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.attempts.reserve(req, res, 'register', 5);
    return this.authService.register(body);
  }

  @Post('login')
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const release = await this.attempts.reserve(req, res, 'login', 5);
    const session = await this.authService.login(body);
    await release().catch(() => undefined);
    return session;
  }

  @Post('google')
  async loginWithGoogle(@Body('credential') credential: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.attempts.reserve(req, res, 'google', 20);
    return this.authService.loginWithGoogle(credential);
  }

  @Post('password-reset')
  async requestReset(@Body('email') email: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.attempts.reserve(req, res, 'request-reset', 5);
    return this.authService.requestPasswordReset(email);
  }

  @Post('password-reset-status')
  async resetStatus(@Body('token') token: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.attempts.reserve(req, res, 'reset-status', 30);
    return this.authService.passwordResetStatus(token);
  }

  @Post('password-reset-confirm')
  async confirmReset(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.attempts.reserve(req, res, 'confirm-reset', 5);
    return this.authService.confirmPasswordReset(body);
  }

  @Get('profile')
  async getProfile(@Headers('authorization') authorization?: string) {
    return this.authService.getProfile(this.authService.authenticate(authorization, 'customer').sub, 'customer');
  }

  @Get('staff-profile')
  async getStaffProfile(@Headers('authorization') authorization?: string) {
    const actor = this.authService.authenticate(authorization, 'admin', 'artisan');
    return this.authService.getProfile(actor.sub, 'admin', 'artisan');
  }

  @Get('me')
  async getCurrentUser(@Headers('authorization') authHeader?: string) {
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Thiếu Bearer token');
    }
    const token = authHeader.slice('Bearer '.length).trim();
    return this.authService.verifyAccessToken(token);
  }

  @Get('users')
  async listUsers(@Headers('authorization') authorization?: string) {
    this.authService.authenticate(authorization, 'admin');
    return this.authService.listUsers();
  }

  @Post('artisans')
  async createArtisan(@Body() body: unknown, @Headers('authorization') authorization?: string) {
    this.authService.authenticate(authorization, 'admin');
    const { user } = await this.authService.register(body, 'artisan');
    return user;
  }

  @Get('addresses')
  async getAddresses(@Headers('authorization') authorization?: string) {
    return this.authService.getAddresses(this.authService.authenticate(authorization, 'customer').sub);
  }

  @Post('addresses')
  async addAddress(@Body() body: unknown, @Headers('authorization') authorization?: string) {
    return this.authService.addAddress(this.authService.authenticate(authorization, 'customer').sub, body);
  }

  @Delete('addresses/:id')
  async removeAddress(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    return this.authService.removeAddress(this.authService.authenticate(authorization, 'customer').sub, id);
  }
}
