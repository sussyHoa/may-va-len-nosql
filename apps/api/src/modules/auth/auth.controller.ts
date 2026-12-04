import { Body, Controller, Get, Headers, Inject, Post, UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service.js';

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService)
    private readonly authService: AuthService,
  ) {}

  @Post('register')
  async register(@Body() body: unknown) {
    return this.authService.register(body);
  }

  @Post('login')
  async login(@Body() body: unknown) {
    return this.authService.login(body);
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
  async listUsers() {
    return this.authService.listUsers();
  }
}
