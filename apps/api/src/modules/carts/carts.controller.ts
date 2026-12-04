import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Post,
} from '@nestjs/common';
import { CartsService } from './carts.service.js';

@Controller('carts')
export class CartsController {
  constructor(
    @Inject(CartsService)
    private readonly cartsService: CartsService,
  ) {}

  @Get('guest/:sessionId')
  async getGuestCart(@Param('sessionId') sessionId: string) {
    return this.cartsService.getCart('guest', sessionId);
  }

  @Post('guest/:sessionId/items')
  async addGuestCartItem(@Param('sessionId') sessionId: string, @Body() body: unknown) {
    return this.cartsService.upsertCartItem('guest', sessionId, body);
  }

  @Delete('guest/:sessionId/items/:productSlug')
  async removeGuestCartItem(
    @Param('sessionId') sessionId: string,
    @Param('productSlug') productSlug: string,
  ) {
    return this.cartsService.removeCartItem('guest', sessionId, productSlug);
  }

  @Get('user/:userId')
  async getUserCart(@Param('userId') userId: string) {
    return this.cartsService.getCart('user', userId);
  }

  @Post('user/:userId/items')
  async addUserCartItem(@Param('userId') userId: string, @Body() body: unknown) {
    return this.cartsService.upsertCartItem('user', userId, body);
  }

  @Delete('user/:userId/items/:productSlug')
  async removeUserCartItem(
    @Param('userId') userId: string,
    @Param('productSlug') productSlug: string,
  ) {
    return this.cartsService.removeCartItem('user', userId, productSlug);
  }

  @Post('merge')
  async mergeGuestCart(@Body() body: unknown) {
    return this.cartsService.mergeGuestCart(body);
  }
}
