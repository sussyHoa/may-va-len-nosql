import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import {
  CreateOrderInputSchema,
  UpdateOrderStatusInputSchema,
  type CartItemSnapshot,
  type OrderAnalyticsResponse,
  type OrderDetail,
} from '@handmade/shared-types';
import {
  FREE_SHIPPING_THRESHOLD_VND,
  STANDARD_SHIPPING_FEE_VND,
} from '../carts/carts.service.js';
import { ORDERS_REPOSITORY, type OrdersRepositoryPort } from './orders.repository.js';

export const ORDER_SIDE_EFFECTS_PORT = Symbol('ORDER_SIDE_EFFECTS_PORT');

export interface OrderSideEffectsPort {
  onOrderCommitted(order: OrderDetail, guestSessionId?: string): Promise<void>;
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(ORDERS_REPOSITORY)
    private readonly ordersRepository: OrdersRepositoryPort,
    @Optional()
    @Inject(ORDER_SIDE_EFFECTS_PORT)
    private readonly sideEffects?: OrderSideEffectsPort,
  ) {}

  async placeOrder(rawInput: unknown): Promise<OrderDetail> {
    const parsed = CreateOrderInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException({
        message: parsed.error.issues[0]?.message ?? 'Thông tin đặt hàng không hợp lệ',
        issues: parsed.error.issues,
      });
    }

    const input = parsed.data;
    const reservedItems: Array<{ slug: string; quantity: number; variantSku?: string }> = [];
    const snapshotItems: CartItemSnapshot[] = [];

    try {
      for (const line of input.items) {
        const authoritative = await this.ordersRepository.getAuthoritativeProduct(
          line.productSlug,
        );
        if (!authoritative) {
          throw new NotFoundException(`Sản phẩm "${line.productSlug}" không tồn tại`);
        }

        const matchedVariant = line.variantSku
          ? authoritative.variants?.find((v) => v.sku === line.variantSku)
          : authoritative.variants?.[0];

        const reserved = await this.ordersRepository.reserveStockAtomically(
          line.productSlug,
          line.quantity,
          matchedVariant?.sku,
        );
        if (!reserved) {
          throw new ConflictException(
            `Sản phẩm "${authoritative.name}" không đủ tồn kho cho số lượng ${line.quantity}`,
          );
        }

        reservedItems.push({
          slug: line.productSlug,
          quantity: line.quantity,
          variantSku: matchedVariant?.sku,
        });

        const unitPriceVnd = matchedVariant?.priceVnd ?? authoritative.priceVnd;
        snapshotItems.push({
          productId: authoritative.id,
          productSlug: line.productSlug,
          productCode: authoritative.code,
          productName: authoritative.name,
          productType: authoritative.productType,
          variantSku: matchedVariant?.sku ?? line.variantSku ?? `${authoritative.code}-STD`,
          variantLabel: matchedVariant
            ? `${matchedVariant.color} • ${matchedVariant.weightOrSize}`
            : (line.variantSku ?? 'Tiêu chuẩn'),
          dyeLot: matchedVariant?.dyeLot,
          unitPriceVnd,
          quantity: line.quantity,
          lineTotalVnd: unitPriceVnd * line.quantity,
          visualTheme: authoritative.visualTheme ?? 'coral',
          ...(line.customOptions ? { customOptions: line.customOptions } : {}),
        });
      }
    } catch (error) {
      // Roll back already reserved items if a subsequent line fails
      for (const item of reservedItems) {
        await this.ordersRepository.restoreStockAtomically(
          item.slug,
          item.quantity,
          item.variantSku,
        );
      }
      throw error;
    }

    const subtotalVnd = snapshotItems.reduce((sum, item) => sum + item.lineTotalVnd, 0);
    const shippingFeeVnd =
      subtotalVnd >= FREE_SHIPPING_THRESHOLD_VND ? 0 : STANDARD_SHIPPING_FEE_VND;
    const totalVnd = subtotalVnd + shippingFeeVnd;
    const orderCode = `ML-${Date.now().toString().slice(-6)}-${Math.floor(10 + Math.random() * 89)}`;
    const nowIso = new Date().toISOString();

    const committedOrder = await this.ordersRepository.createOrder({
      orderCode,
      userId: input.userId,
      customerEmail: input.customerEmail,
      status: 'PENDING',
      paymentMethod: input.paymentMethod,
      shippingAddress: input.shippingAddress,
      items: snapshotItems,
      subtotalVnd,
      shippingFeeVnd,
      totalVnd,
      inventoryRestored: false,
      statusHistory: [
        {
          status: 'PENDING',
          timestamp: nowIso,
          actor: 'system',
          note:
            input.paymentMethod === 'VNPAY_QR'
              ? 'Khách đặt đơn chờ thanh toán VNPAY QR'
              : 'Khách đặt đơn COD chờ xác nhận',
        },
      ],
      createdAt: nowIso,
    });

    // Best-effort secondary updates (Redis cart cleanup, Cassandra log, Neo4j PURCHASED edge)
    // Must NEVER invalidate a committed MongoDB order
    if (this.sideEffects) {
      try {
        await this.sideEffects.onOrderCommitted(committedOrder, input.guestSessionId);
      } catch {
        // non-blocking by architectural constraint
      }
    }

    return committedOrder;
  }

  async listOrders(userId?: string): Promise<{ items: OrderDetail[] }> {
    const items = await this.ordersRepository.findAll(userId);
    return { items };
  }

  async getOrder(codeOrId: string): Promise<OrderDetail> {
    const found = await this.ordersRepository.findByCodeOrId(codeOrId);
    if (!found) {
      throw new NotFoundException(`Không tìm thấy đơn hàng "${codeOrId}"`);
    }
    return found;
  }

  async getOrderTracking(codeOrId: string) {
    const order = await this.getOrder(codeOrId);
    return {
      orderCode: order.orderCode,
      status: order.status,
      paymentMethod: order.paymentMethod,
      craftingAssignedTo: order.craftingAssignedTo,
      statusHistory: order.statusHistory ?? [],
      createdAt: order.createdAt,
    };
  }

  async cancelOrder(codeOrId: string): Promise<OrderDetail> {
    const cancelled = await this.ordersRepository.markCancelledAndRestoreOnce(codeOrId);
    if (!cancelled) {
      throw new NotFoundException(`Không tìm thấy đơn hàng "${codeOrId}"`);
    }
    return cancelled;
  }

  async updateOrderStatus(
    codeOrId: string,
    rawInput: unknown,
    authenticatedActor?: string,
  ): Promise<OrderDetail> {
    const parsed = UpdateOrderStatusInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new BadRequestException('Trạng thái đơn hàng không hợp lệ');
    }

    const meta = {
      actor: parsed.data.actor ?? authenticatedActor ?? 'admin',
      note: parsed.data.note,
      craftingAssignedTo: parsed.data.craftingAssignedTo,
    };

    if (parsed.data.status === 'CANCELLED') {
      const cancelled = await this.ordersRepository.markCancelledAndRestoreOnce(codeOrId, meta);
      if (!cancelled) {
        throw new NotFoundException(`Không tìm thấy đơn hàng "${codeOrId}"`);
      }
      return cancelled;
    }

    const updated = await this.ordersRepository.updateStatus(codeOrId, parsed.data.status, meta);
    if (!updated) {
      throw new NotFoundException(`Không tìm thấy đơn hàng "${codeOrId}"`);
    }
    return updated;
  }

  async getAnalytics(): Promise<OrderAnalyticsResponse> {
    if (this.ordersRepository.getAnalytics) {
      return this.ordersRepository.getAnalytics();
    }
    return {
      monthlyRevenue: [],
      topYarns: [],
      customOrderRatio: [],
    };
  }
}
