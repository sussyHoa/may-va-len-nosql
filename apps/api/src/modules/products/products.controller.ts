import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ProductsService } from './products.service.js';

@Controller('products')
export class ProductsController {
  constructor(
    @Inject(ProductsService)
    private readonly productsService: ProductsService,
  ) {}

  @Get()
  async listProducts(@Query() query: Record<string, unknown>) {
    return this.productsService.listProducts(query);
  }

  @Get('stats')
  async getCatalogStats() {
    return this.productsService.getCatalogStats();
  }

  @Get(':slug')
  async getProductBySlug(@Param('slug') slug: string) {
    return this.productsService.getProductBySlug(slug);
  }

  @Post()
  async createProduct(@Body() body: unknown) {
    return this.productsService.createProduct(body);
  }

  @Patch(':id')
  async updateProduct(@Param('id') id: string, @Body() body: unknown) {
    return this.productsService.updateProduct(id, body);
  }

  @Delete(':id')
  async deleteProduct(@Param('id') id: string) {
    return this.productsService.deleteProduct(id);
  }
}
