import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, type FilterQuery, type Model } from 'mongoose';
import type {
  CraftingAssignment,
  OrderAnalyticsResponse,
  OrderDetail,
  OrderStatus,
  OrderStatusHistoryEntry,
  ProductType,
  ProductVariant,
  VisualTheme,
} from '@handmade/shared-types';
import { Product, type ProductDocument } from '../products/product.schema.js';
import { Order, type OrderDocument } from './order.schema.js';

export const ORDERS_REPOSITORY = Symbol('ORDERS_REPOSITORY');

export interface AuthoritativeProductSnapshot {
  id: string;
  code: string;
  name: string;
  productType?: ProductType;
  priceVnd: number;
  stock: number;
  visualTheme?: VisualTheme;
  variants?: ProductVariant[];
}

export interface UpdateOrderStatusMeta {
  actor?: string;
  note?: string;
  craftingAssignedTo?: CraftingAssignment;
}

export interface OrdersRepositoryPort {
  getAuthoritativeProduct(slug: string): Promise<AuthoritativeProductSnapshot | null>;
  reserveStockAtomically(slug: string, quantity: number, variantSku?: string): Promise<boolean>;
  restoreStockAtomically(slug: string, quantity: number, variantSku?: string): Promise<void>;
  createOrder(order: Omit<OrderDetail, 'id'>): Promise<OrderDetail>;
  findByCodeOrId(codeOrId: string): Promise<OrderDetail | null>;
  findAll(userId?: string): Promise<OrderDetail[]>;
  markCancelledAndRestoreOnce(codeOrId: string, meta?: UpdateOrderStatusMeta): Promise<OrderDetail | null>;
  updateStatus(
    codeOrId: string,
    status: OrderStatus,
    meta?: UpdateOrderStatusMeta,
  ): Promise<OrderDetail | null>;
  getAnalytics?(): Promise<OrderAnalyticsResponse>;
}

function toOrderDetail(doc: Order & { _id: unknown }): OrderDetail {
  return {
    id: String(doc._id),
    orderCode: doc.orderCode,
    userId: doc.userId,
    customerEmail: doc.customerEmail,
    status: doc.status,
    paymentMethod: doc.paymentMethod === 'VNPAY_QR' ? 'VNPAY_QR' : 'COD',
    shippingAddress: doc.shippingAddress,
    items: doc.items,
    subtotalVnd: Math.trunc(doc.subtotalVnd),
    shippingFeeVnd: Math.trunc(doc.shippingFeeVnd),
    totalVnd: Math.trunc(doc.totalVnd),
    inventoryRestored: Boolean(doc.inventoryRestored),
    statusHistory: Array.isArray(doc.statusHistory) ? doc.statusHistory : [],
    craftingAssignedTo: doc.craftingAssignedTo,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
  };
}

@Injectable()
export class MongooseOrdersRepository implements OrdersRepositoryPort {
  constructor(
    @InjectModel(Order.name)
    private readonly orderModel: Model<OrderDocument>,
    @InjectModel(Product.name)
    private readonly productModel: Model<ProductDocument>,
  ) {}

  async getAuthoritativeProduct(slug: string): Promise<AuthoritativeProductSnapshot | null> {
    const doc = await this.productModel.findOne({ slug }).lean().exec();
    if (!doc) return null;
    return {
      id: String(doc._id),
      code: doc.code,
      name: doc.name,
      productType: doc.productType,
      priceVnd: Math.trunc(doc.priceVnd),
      stock: Math.trunc(doc.stock),
      visualTheme: doc.visualTheme,
      variants: Array.isArray(doc.variants) ? doc.variants : [],
    };
  }

  async reserveStockAtomically(
    slug: string,
    quantity: number,
    variantSku?: string,
  ): Promise<boolean> {
    if (variantSku) {
      const hasVariant = await this.productModel
        .exists({ slug, 'variants.sku': variantSku })
        .exec();
      if (hasVariant) {
        const updatedVariant = await this.productModel
          .findOneAndUpdate(
            {
              slug,
              stock: { $gte: quantity },
              variants: {
                $elemMatch: {
                  sku: variantSku,
                  stock: { $gte: quantity },
                },
              },
            },
            {
              $inc: {
                stock: -quantity,
                'variants.$.stock': -quantity,
              },
            },
            { new: true },
          )
          .lean()
          .exec();
        return Boolean(updatedVariant);
      }
    }

    const updated = await this.productModel
      .findOneAndUpdate(
        { slug, stock: { $gte: quantity } },
        { $inc: { stock: -quantity } },
        { new: true },
      )
      .lean()
      .exec();

    return Boolean(updated);
  }

  async restoreStockAtomically(
    slug: string,
    quantity: number,
    variantSku?: string,
  ): Promise<void> {
    if (variantSku) {
      const restoredVariant = await this.productModel
        .findOneAndUpdate(
          { slug, 'variants.sku': variantSku },
          { $inc: { stock: quantity, 'variants.$.stock': quantity } },
        )
        .lean()
        .exec();
      if (restoredVariant) {
        return;
      }
    }

    await this.productModel
      .findOneAndUpdate({ slug }, { $inc: { stock: quantity } })
      .lean()
      .exec();
  }

  async createOrder(order: Omit<OrderDetail, 'id'>): Promise<OrderDetail> {
    const created = await this.orderModel.create(order);
    return toOrderDetail(created.toObject() as Order & { _id: unknown });
  }

  private buildFilter(codeOrId: string): FilterQuery<OrderDocument> {
    return isValidObjectId(codeOrId)
      ? { $or: [{ _id: codeOrId }, { orderCode: codeOrId }] }
      : { orderCode: codeOrId };
  }

  async findByCodeOrId(codeOrId: string): Promise<OrderDetail | null> {
    const doc = await this.orderModel.findOne(this.buildFilter(codeOrId)).lean().exec();
    return doc ? toOrderDetail(doc as Order & { _id: unknown }) : null;
  }

  async findAll(userId?: string): Promise<OrderDetail[]> {
    const filter: FilterQuery<OrderDocument> = userId ? { userId } : {};
    const docs = await this.orderModel.find(filter).sort({ createdAt: -1 }).lean().exec();
    return docs.map((doc) => toOrderDetail(doc as Order & { _id: unknown }));
  }

  async markCancelledAndRestoreOnce(
    codeOrId: string,
    meta?: UpdateOrderStatusMeta,
  ): Promise<OrderDetail | null> {
    const existing = await this.orderModel.findOne(this.buildFilter(codeOrId)).lean().exec();
    if (!existing) return null;

    if (existing.status !== 'PENDING') {
      throw new ConflictException(
        `Không thể hủy đơn hàng ở trạng thái "${existing.status}" (chỉ hủy được đơn PENDING)`,
      );
    }

    const historyEntry: OrderStatusHistoryEntry = {
      status: 'CANCELLED',
      timestamp: new Date().toISOString(),
      actor: meta?.actor ?? 'customer',
      note: meta?.note ?? 'Hủy đơn và hoàn tồn kho tự động',
    };

    const updated = await this.orderModel
      .findOneAndUpdate(
        {
          _id: existing._id,
          status: 'PENDING',
          inventoryRestored: false,
        },
        {
          $set: {
            status: 'CANCELLED',
            inventoryRestored: true,
          },
          $push: {
            statusHistory: historyEntry,
          },
        },
        { new: true },
      )
      .lean()
      .exec();

    if (!updated) {
      throw new ConflictException('Đơn hàng đã được hủy hoặc hoàn tồn kho trước đó');
    }

    for (const item of updated.items) {
      await this.restoreStockAtomically(item.productSlug, item.quantity, item.variantSku);
    }

    return toOrderDetail(updated as Order & { _id: unknown });
  }

  async updateStatus(
    codeOrId: string,
    status: OrderStatus,
    meta?: UpdateOrderStatusMeta,
  ): Promise<OrderDetail | null> {
    const historyEntry: OrderStatusHistoryEntry = {
      status,
      timestamp: new Date().toISOString(),
      actor: meta?.actor ?? 'admin',
      note: meta?.note,
    };

    const setPayload: Record<string, unknown> = { status };
    if (meta?.craftingAssignedTo) {
      setPayload.craftingAssignedTo = meta.craftingAssignedTo;
    }

    const updated = await this.orderModel
      .findOneAndUpdate(
        this.buildFilter(codeOrId),
        {
          $set: setPayload,
          $push: { statusHistory: historyEntry },
        },
        { new: true },
      )
      .lean()
      .exec();

    return updated ? toOrderDetail(updated as Order & { _id: unknown }) : null;
  }

  async getAnalytics(): Promise<OrderAnalyticsResponse> {
    const [monthlyRows, topYarnRows, customRatioRows] = await Promise.all([
      // Pipeline 1: Monthly Revenue, Orders & AOV
      this.orderModel
        .aggregate<{
          month: string;
          totalRevenueVnd: number;
          totalOrders: number;
          totalItemsSold: number;
          averageOrderValueVnd: number;
        }>([
          { $match: { status: { $ne: 'CANCELLED' } } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: '%Y-%m',
                  date: { $ifNull: ['$createdAt', new Date()] },
                },
              },
              totalRevenueVnd: { $sum: '$totalVnd' },
              totalItemsSold: { $sum: { $sum: '$items.quantity' } },
              totalOrders: { $sum: 1 },
              averageOrderValueVnd: { $avg: '$totalVnd' },
            },
          },
          {
            $project: {
              _id: 0,
              month: '$_id',
              totalRevenueVnd: { $trunc: '$totalRevenueVnd' },
              totalOrders: 1,
              totalItemsSold: 1,
              averageOrderValueVnd: { $round: ['$averageOrderValueVnd', 0] },
            },
          },
          { $sort: { month: 1 } },
        ])
        .exec(),

      // Pipeline 2: Top 5 Yarn SKUs Sold ($unwind -> $group -> $limit 5)
      this.orderModel
        .aggregate<{
          sku: string;
          productName: string;
          totalQuantitySold: number;
          totalSalesValueVnd: number;
        }>([
          { $match: { status: { $ne: 'CANCELLED' } } },
          { $unwind: '$items' },
          {
            $match: {
              $or: [
                { 'items.productType': 'yarn' },
                { 'items.productCode': { $regex: '^LEN-', $options: 'i' } },
              ],
            },
          },
          {
            $group: {
              _id: { sku: '$items.variantSku', productName: '$items.productName' },
              totalQuantitySold: { $sum: '$items.quantity' },
              totalSalesValueVnd: { $sum: '$items.lineTotalVnd' },
            },
          },
          { $sort: { totalQuantitySold: -1, totalSalesValueVnd: -1 } },
          { $limit: 5 },
          {
            $project: {
              _id: 0,
              sku: '$_id.sku',
              productName: '$_id.productName',
              totalQuantitySold: 1,
              totalSalesValueVnd: { $trunc: '$totalSalesValueVnd' },
            },
          },
        ])
        .exec(),

      // Pipeline 3: Custom Handmade vs Standard Order Ratio ($facet)
      this.orderModel
        .aggregate<{
          orderType: string;
          orderCount: number;
          totalRevenueVnd: number;
          percentageOfOrders: number;
        }>([
          { $match: { status: { $ne: 'CANCELLED' } } },
          {
            $project: {
              totalVnd: 1,
              hasCustomization: {
                $anyElementTrue: {
                  $map: {
                    input: { $ifNull: ['$items', []] },
                    as: 'it',
                    in: {
                      $gt: [
                        {
                          $size: {
                            $objectToArray: { $ifNull: ['$$it.customOptions', {}] },
                          },
                        },
                        0,
                      ],
                    },
                  },
                },
              },
            },
          },
          {
            $group: {
              _id: '$hasCustomization',
              orderCount: { $sum: 1 },
              totalRevenueVnd: { $sum: '$totalVnd' },
            },
          },
          {
            $facet: {
              breakdown: [
                {
                  $project: {
                    orderType: {
                      $cond: [
                        { $eq: ['$_id', true] },
                        'Đơn làm theo yêu cầu (Custom Handmade)',
                        'Đơn tiêu chuẩn (Mua sẵn)',
                      ],
                    },
                    orderCount: 1,
                    totalRevenueVnd: { $trunc: '$totalRevenueVnd' },
                  },
                },
              ],
              total: [
                {
                  $group: {
                    _id: null,
                    grandOrders: { $sum: '$orderCount' },
                  },
                },
              ],
            },
          },
          { $unwind: '$breakdown' },
          {
            $project: {
              _id: 0,
              orderType: '$breakdown.orderType',
              orderCount: '$breakdown.orderCount',
              totalRevenueVnd: '$breakdown.totalRevenueVnd',
              percentageOfOrders: {
                $round: [
                  {
                    $multiply: [
                      {
                        $divide: [
                          '$breakdown.orderCount',
                          { $max: [{ $arrayElemAt: ['$total.grandOrders', 0] }, 1] },
                        ],
                      },
                      100,
                    ],
                  },
                  2,
                ],
              },
            },
          },
        ])
        .exec(),
    ]);

    return {
      monthlyRevenue: monthlyRows,
      topYarns: topYarnRows,
      customOrderRatio: customRatioRows,
    };
  }
}
