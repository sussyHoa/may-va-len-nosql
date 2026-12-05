import { Body, Controller, Delete, Get, Post, Query } from '@nestjs/common';
import { NosqlLabService } from './nosql-lab.service.js';

@Controller('nosql-lab')
export class NosqlLabController {
  constructor(private readonly nosqlLabService: NosqlLabService) {}

  @Get('overview')
  async getOverview() {
    return this.nosqlLabService.getOverview();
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
}
