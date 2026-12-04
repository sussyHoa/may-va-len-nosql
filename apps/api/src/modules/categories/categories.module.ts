import { Controller, Get, Inject, Injectable, Module } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { CategorySummary } from '@handmade/shared-types';
import { Category, type CategoryDocument, CategorySchema } from './category.schema.js';

export const CATEGORIES_REPOSITORY = Symbol('CATEGORIES_REPOSITORY');

export interface CategoriesRepositoryPort {
  findAll(): Promise<CategorySummary[]>;
}

@Injectable()
export class MongooseCategoriesRepository implements CategoriesRepositoryPort {
  constructor(
    @InjectModel(Category.name)
    private readonly categoryModel: Model<CategoryDocument>,
  ) {}

  async findAll(): Promise<CategorySummary[]> {
    const docs = await this.categoryModel.find().sort({ name: 1 }).lean().exec();
    return docs.map((doc) => ({
      id: String(doc._id),
      slug: doc.slug,
      name: doc.name,
      description: doc.description,
      accentToken: doc.accentToken,
      productCount: Math.trunc(doc.productCount ?? 0),
    }));
  }
}

@Controller('categories')
export class CategoriesController {
  constructor(
    @Inject(CATEGORIES_REPOSITORY)
    private readonly repository: CategoriesRepositoryPort,
  ) {}

  @Get()
  async listCategories(): Promise<{ items: CategorySummary[] }> {
    const items = await this.repository.findAll();
    return { items };
  }
}

@Module({
  imports: [MongooseModule.forFeature([{ name: Category.name, schema: CategorySchema }])],
  controllers: [CategoriesController],
  providers: [
    MongooseCategoriesRepository,
    {
      provide: CATEGORIES_REPOSITORY,
      useExisting: MongooseCategoriesRepository,
    },
  ],
  exports: [MongooseModule, CATEGORIES_REPOSITORY],
})
export class CategoriesModule {}
