import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type FilterQuery, type Model, type SortOrder } from 'mongoose';
import type {
  CatalogStats,
  CreateProductInput,
  ProductDetail,
  ProductListQuery,
  ProductSummary,
  UpdateProductInput,
} from '@handmade/shared-types';
import { Product, type ProductDocument } from './product.schema.js';

export const PRODUCTS_REPOSITORY = Symbol('PRODUCTS_REPOSITORY');

export interface ProductsRepositoryPort {
  findMany(query: ProductListQuery): Promise<{ items: ProductSummary[]; total: number }>;
  findBySlug(slug: string): Promise<ProductDetail | null>;
  create(input: CreateProductInput): Promise<ProductDetail>;
  updateById(id: string, input: UpdateProductInput): Promise<ProductDetail | null>;
  deleteById(id: string): Promise<boolean>;
  getStats?(): Promise<CatalogStats>;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function inferProductType(categorySlug: string): 'yarn' | 'tool' | 'handmade' | 'kit' {
  if (categorySlug === 'len-soi') return 'yarn';
  if (categorySlug === 'dung-cu') return 'tool';
  if (categorySlug === 'bo-kit-diy') return 'kit';
  return 'handmade';
}

function toProductSummary(doc: Product & { _id: unknown }): ProductSummary {
  return {
    id: String(doc._id),
    code: doc.code,
    slug: doc.slug,
    name: doc.name,
    productType: doc.productType ?? inferProductType(doc.categorySlug),
    categorySlug: doc.categorySlug,
    categoryName: doc.categoryName,
    priceVnd: Math.trunc(doc.priceVnd),
    compareAtPriceVnd:
      doc.compareAtPriceVnd !== undefined && doc.compareAtPriceVnd !== null
        ? Math.trunc(doc.compareAtPriceVnd)
        : undefined,
    stock: Math.trunc(doc.stock),
    status: doc.status ?? 'active',
    tag: doc.tag ?? undefined,
    imageUrl: doc.imageUrl ?? undefined,
    visualTheme: doc.visualTheme ?? 'coral',
    ratingAverage: Number(doc.ratingAverage ?? 4.9),
    ratingCount: Math.trunc(doc.ratingCount ?? 0),
    featured: Boolean(doc.featured),
  };
}

function toProductDetail(
  doc: Product & { _id: unknown },
  relatedProducts: ProductSummary[] = [],
): ProductDetail {
  return {
    ...toProductSummary(doc),
    shortDescription: doc.shortDescription ?? '',
    descriptionTitle: doc.descriptionTitle ?? '',
    descriptionParagraphs: Array.isArray(doc.descriptionParagraphs) ? doc.descriptionParagraphs : [],
    recommendedUses: Array.isArray(doc.recommendedUses) ? doc.recommendedUses : [],
    careInstructions: Array.isArray(doc.careInstructions) ? doc.careInstructions : [],
    benefits: Array.isArray(doc.benefits) ? doc.benefits : [],
    specifications: Array.isArray(doc.specifications) ? doc.specifications : [],
    attributes:
      doc.attributes && typeof doc.attributes === 'object' ? doc.attributes : undefined,
    variants: Array.isArray(doc.variants)
      ? doc.variants.map((variant) => ({
          sku: variant.sku,
          color: variant.color,
          colorHex: variant.colorHex,
          material: variant.material,
          weightOrSize: variant.weightOrSize,
          dyeLot: variant.dyeLot,
          leadTimeOverrideDays: variant.leadTimeOverrideDays,
          priceVnd: Math.trunc(variant.priceVnd),
          stock: Math.trunc(variant.stock),
        }))
      : [],
    recentReviews: Array.isArray(doc.recentReviews) ? doc.recentReviews.slice(0, 3) : [],
    relatedProducts,
  };
}

@Injectable()
export class MongooseProductsRepository implements ProductsRepositoryPort {
  constructor(
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  async findMany(query: ProductListQuery): Promise<{ items: ProductSummary[]; total: number }> {
    const filter: FilterQuery<ProductDocument> = {};

    if (query.status) {
      filter.status = query.status;
    }
    if (query.category) {
      filter.categorySlug = query.category;
    }
    if (query.productType) {
      filter.productType = query.productType;
    }
    if (query.dyeLot) {
      filter['variants.dyeLot'] = query.dyeLot;
    }
    if (query.minPriceVnd !== undefined || query.maxPriceVnd !== undefined) {
      const priceFilter: Record<string, number> = {};
      if (query.minPriceVnd !== undefined) priceFilter.$gte = query.minPriceVnd;
      if (query.maxPriceVnd !== undefined) priceFilter.$lte = query.maxPriceVnd;
      filter.priceVnd = priceFilter;
    }
    if (query.featured !== undefined) {
      filter.featured = query.featured;
    }
    if (query.search) {
      const regex = new RegExp(escapeRegExp(query.search), 'i');
      filter.$or = [{ name: regex }, { code: regex }, { shortDescription: regex }];
    }

    const sortSpec: Record<string, SortOrder> =
      query.sort === 'price-asc'
        ? { priceVnd: 1, _id: 1 }
        : query.sort === 'price-desc'
          ? { priceVnd: -1, _id: 1 }
          : query.sort === 'newest'
            ? { createdAt: -1, _id: 1 }
            : { ratingCount: -1, featured: -1, _id: 1 };

    const skip = (query.page - 1) * query.limit;

    const [docs, total] = await Promise.all([
      this.productModel.find(filter).sort(sortSpec).skip(skip).limit(query.limit).lean().exec(),
      this.productModel.countDocuments(filter).exec(),
    ]);

    return {
      items: docs.map((doc) => toProductSummary(doc as Product & { _id: unknown })),
      total,
    };
  }

  async findBySlug(slug: string): Promise<ProductDetail | null> {
    const doc = await this.productModel.findOne({ slug }).lean().exec();
    if (!doc) {
      return null;
    }

    const sameCategoryDocs = await this.productModel
      .find({
        slug: { $ne: slug },
        status: 'active',
        categorySlug: doc.categorySlug,
      })
      .sort({ ratingCount: -1 })
      .limit(4)
      .lean()
      .exec();

    let relatedDocs = [...sameCategoryDocs];
    if (relatedDocs.length < 4) {
      const excludedSlugs = [slug, ...relatedDocs.map((item) => item.slug)];
      const extraDocs = await this.productModel
        .find({
          slug: { $nin: excludedSlugs },
          status: 'active',
        })
        .sort({ ratingCount: -1 })
        .limit(4 - relatedDocs.length)
        .lean()
        .exec();
      relatedDocs = [...relatedDocs, ...extraDocs];
    }

    const relatedSummaries = relatedDocs.map((item) =>
      toProductSummary(item as Product & { _id: unknown }),
    );

    return toProductDetail(doc as Product & { _id: unknown }, relatedSummaries);
  }

  async create(input: CreateProductInput): Promise<ProductDetail> {
    try {
      const created = await this.productModel.create(input);
      const lean = created.toObject();
      return toProductDetail(lean as Product & { _id: unknown }, []);
    } catch (error: unknown) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: number }).code === 11000
      ) {
        throw new ConflictException('Mã sản phẩm hoặc slug đã tồn tại');
      }
      throw error;
    }
  }

  async updateById(id: string, input: UpdateProductInput): Promise<ProductDetail | null> {
    const filter: FilterQuery<ProductDocument> = isValidObjectId(id)
      ? { $or: [{ _id: id }, { slug: id }, { code: id }] }
      : { $or: [{ slug: id }, { code: id }] };

    const updated = await this.productModel
      .findOneAndUpdate(filter, { $set: input }, { new: true })
      .lean()
      .exec();

    if (!updated) {
      return null;
    }
    return toProductDetail(updated as Product & { _id: unknown }, []);
  }

  async deleteById(id: string): Promise<boolean> {
    const filter: FilterQuery<ProductDocument> = isValidObjectId(id)
      ? { $or: [{ _id: id }, { slug: id }, { code: id }] }
      : { $or: [{ slug: id }, { code: id }] };

    const deleted = await this.productModel.findOneAndDelete(filter).lean().exec();
    return Boolean(deleted);
  }

  async getStats(): Promise<CatalogStats> {
    const rows = await this.productModel
      .aggregate<{
        _id: string;
        categoryName: string;
        productCount: number;
        totalStock: number;
        minPriceVnd: number;
        maxPriceVnd: number;
        avgPriceVnd: number;
        inventoryValueVnd: number;
      }>([
        { $match: { status: 'active' } },
        {
          $group: {
            _id: '$categorySlug',
            categoryName: { $first: '$categoryName' },
            productCount: { $sum: 1 },
            totalStock: { $sum: '$stock' },
            minPriceVnd: { $min: '$priceVnd' },
            maxPriceVnd: { $max: '$priceVnd' },
            avgPriceVnd: { $avg: '$priceVnd' },
            inventoryValueVnd: { $sum: { $multiply: ['$priceVnd', '$stock'] } },
          },
        },
        { $sort: { productCount: -1, _id: 1 } },
      ])
      .exec();

    const byCategory = rows.map((row) => ({
      categorySlug: String(row._id),
      categoryName: String(row.categoryName ?? row._id),
      productCount: Math.trunc(row.productCount),
      totalStock: Math.trunc(row.totalStock),
      minPriceVnd: Math.trunc(row.minPriceVnd),
      maxPriceVnd: Math.trunc(row.maxPriceVnd),
      avgPriceVnd: Math.round(row.avgPriceVnd),
      inventoryValueVnd: Math.trunc(row.inventoryValueVnd),
    }));

    const totalProducts = byCategory.reduce((sum, item) => sum + item.productCount, 0);
    const totalStock = byCategory.reduce((sum, item) => sum + item.totalStock, 0);
    const totalInventoryValueVnd = byCategory.reduce(
      (sum, item) => sum + item.inventoryValueVnd,
      0,
    );
    const weightedPriceSum = byCategory.reduce(
      (sum, item) => sum + item.avgPriceVnd * item.productCount,
      0,
    );

    return {
      totalProducts,
      totalStock,
      averagePriceVnd: totalProducts > 0 ? Math.round(weightedPriceSum / totalProducts) : 0,
      totalInventoryValueVnd,
      byCategory,
    };
  }
}
