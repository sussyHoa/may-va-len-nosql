import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Model } from 'mongoose';
import { Category, type CategoryDocument } from '../categories/category.schema.js';
import { Product, type ProductDocument } from './product.schema.js';

interface SeedPayload {
  categories: Array<Record<string, unknown>>;
  products: Array<Record<string, unknown>>;
}

@Injectable()
export class CatalogBootstrapService implements OnModuleInit {
  private readonly logger = new Logger(CatalogBootstrapService.name);

  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.SKIP_CATALOG_SEED === 'true') {
      return;
    }

    try {
      const existingProducts = await this.productModel.countDocuments().exec();
      if (existingProducts > 0) {
        return;
      }

      const currentDir = dirname(fileURLToPath(import.meta.url));
      const seedPath = resolve(
        currentDir,
        '../../../../../database-scripts/mongodb/seed/catalog.json',
      );
      if (!existsSync(seedPath)) {
        return;
      }

      const payload = JSON.parse(readFileSync(seedPath, 'utf8')) as SeedPayload;

      for (const category of payload.categories) {
        await this.categoryModel
          .updateOne({ slug: category.slug }, { $set: category }, { upsert: true })
          .exec();
      }

      for (const product of payload.products) {
        await this.productModel
          .updateOne({ slug: product.slug }, { $set: product }, { upsert: true })
          .exec();
      }

      this.logger.log(
        `Seeded ${payload.categories.length} categories and ${payload.products.length} products into MongoDB`,
      );
    } catch (error) {
      this.logger.warn(`Catalog auto-seed skipped: ${(error as Error).message}`);
    }
  }
}
