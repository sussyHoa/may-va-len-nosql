import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { NosqlLabService } from './nosql-lab.service.js';

@Controller('nosql-lab')
export class NosqlLabController {
  constructor(private readonly nosqlLabService: NosqlLabService) {}

  @Get('overview')
  async getOverview() {
    return this.nosqlLabService.getOverview();
  }

  @Get('dashboard')
  async getDashboard() {
    return this.nosqlLabService.getAdminDashboard();
  }

  @Delete('redis/cache')
  async flushCache() {
    return this.nosqlLabService.flushRedisProductCache();
  }

  @Get('leaderboard')
  async getLeaderboard(@Query('limit') limit?: string) {
    const parsed = limit ? Number(limit) : 6;
    return this.nosqlLabService.getLeaderboard(Number.isFinite(parsed) ? parsed : 6);
  }

  @Post('leaderboard/bump')
  async bumpLeaderboard(@Body() body: { productSlug?: string; delta?: number }) {
    return this.nosqlLabService.bumpLeaderboard(body.productSlug ?? '', body.delta ?? 1);
  }

  @Get('flash-sale')
  async getFlashSale() {
    return this.nosqlLabService.getFlashSale();
  }

  @Post('flash-sale/claim')
  async claimFlashSale(@Body() body: { slug?: string }) {
    return this.nosqlLabService.claimFlashSale(body.slug ?? '');
  }

  @Post('flash-sale/reset')
  async resetFlashSale(@Body() body: { slug?: string; slots?: number; ttlHours?: number }) {
    return this.nosqlLabService.resetFlashSaleSlot(
      body.slug ?? '',
      body.slots,
      body.ttlHours ?? 6,
    );
  }

  @Get('wishlist')
  async getWishlist(@Query('actorId') actorId?: string) {
    return this.nosqlLabService.getWishlist(actorId ?? 'guest-default');
  }

  @Post('wishlist/toggle')
  async toggleWishlist(@Body() body: { actorId?: string; productSlug?: string }) {
    return this.nosqlLabService.toggleWishlist(
      body.actorId ?? 'guest-default',
      body.productSlug ?? '',
    );
  }

  @Get('orders/track/:orderCode')
  async trackOrder(@Param('orderCode') orderCode: string) {
    return this.nosqlLabService.trackOrderPublic(orderCode);
  }

  @Get('users')
  async listUsers() {
    const items = await this.nosqlLabService.listUsersSummary();
    return { items };
  }

  @Patch('users/:id/role')
  async updateUserRole(@Param('id') id: string, @Body() body: { role?: string }) {
    return this.nosqlLabService.updateUserRole(id, body.role ?? '');
  }
}
