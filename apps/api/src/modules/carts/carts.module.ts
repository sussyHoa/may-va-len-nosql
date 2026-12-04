import { Module } from '@nestjs/common';
import { RedisModule } from '../../database/redis/redis.module.js';
import { ProductsModule } from '../products/products.module.js';
import { CartsController } from './carts.controller.js';
import { CartsService } from './carts.service.js';

@Module({
  imports: [RedisModule, ProductsModule],
  controllers: [CartsController],
  providers: [CartsService],
  exports: [CartsService],
})
export class CartsModule {}
