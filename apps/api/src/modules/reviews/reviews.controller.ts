import { Body, Controller, Get, Inject, Param, Patch, Post, Query } from '@nestjs/common';
import { ReviewsService } from './reviews.service.js';

@Controller('reviews')
export class ReviewsController {
  constructor(
    @Inject(ReviewsService)
    private readonly reviewsService: ReviewsService,
  ) {}

  @Get()
  async listReviews(@Query('productSlug') productSlug?: string) {
    return this.reviewsService.listReviews(productSlug);
  }

  @Post()
  async createReview(@Body() body: unknown) {
    return this.reviewsService.createReview(body);
  }

  @Patch(':id/reply')
  async replyToReview(@Param('id') id: string, @Body() body: { reply?: string }) {
    return this.reviewsService.replyToReview(id, body?.reply ?? '');
  }

  @Post('sync-ratings')
  async syncRatings() {
    return this.reviewsService.syncProductRatings();
  }
}
