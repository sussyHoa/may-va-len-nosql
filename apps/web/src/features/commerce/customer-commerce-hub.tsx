'use client';

import React, { useEffect, useState } from 'react';
import {
  formatVnd,
  type ActivityEvent,
  type AuthSession,
  type CartSnapshot,
  type OrderDetail,
  type RecommendationResponse,
} from '@handmade/shared-types';

const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

export interface CustomerCommerceHubProps {
  initialSession?: AuthSession | null;
  initialCart?: CartSnapshot | null;
  initialOrders?: OrderDetail[];
  initialActivity?: ActivityEvent[];
  initialRecommendations?: RecommendationResponse | null;
  onPlaceOrder?: (payload: {
    recipientName: string;
    phone: string;
    street: string;
    district: string;
    city: string;
  }) => Promise<OrderDetail> | OrderDetail;
  onCancelOrder?: (orderCode: string) => Promise<void> | void;
}

export function CustomerCommerceHub({
  initialSession = null,
  initialCart = null,
  initialOrders = [],
  initialActivity = [],
  initialRecommendations = null,
  onPlaceOrder,
  onCancelOrder,
}: CustomerCommerceHubProps) {
  const [session, setSession] = useState<AuthSession | null>(initialSession);
  const [guestSessionId] = useState('guest-demo-session');
  const [cart, setCart] = useState<CartSnapshot>(
    initialCart ?? {
      ownerType: 'guest',
      ownerId: 'guest-demo-session',
      redisKey: 'cart:guest:guest-demo-session',
      ttlSeconds: 259200,
      items: [
        {
          productId: 'prod-1',
          productSlug: 'len-milk-cotton-125g',
          productCode: 'LEN-001',
          productName: 'Len Milk Cotton 125g',
          variantSku: 'LEN-001-CORAL-125',
          variantLabel: 'Cam san hô • 125g',
          unitPriceVnd: 68000,
          quantity: 2,
          lineTotalVnd: 136000,
          visualTheme: 'coral',
        },
      ],
      itemCount: 2,
      subtotalVnd: 136000,
      shippingFeeVnd: 30000,
      totalVnd: 166000,
    },
  );
  const [orders, setOrders] = useState<OrderDetail[]>(initialOrders);
  const [activityLogs, setActivityLogs] = useState<ActivityEvent[]>(initialActivity);
  const [recommendations, setRecommendations] = useState<RecommendationResponse | null>(
    initialRecommendations,
  );

  useEffect(() => {
    if (onPlaceOrder || onCancelOrder) return;
    if (typeof window === 'undefined' || typeof fetch !== 'function') return;
    let active = true;

    async function hydrateLiveNoSqlState() {
      try {
        const [cartRes, ordersRes, recRes, actRes] = await Promise.all([
          fetch(`${DEFAULT_API_BASE}/carts/guest/${guestSessionId}`, { cache: 'no-store' }),
          fetch(`${DEFAULT_API_BASE}/orders`, { cache: 'no-store' }),
          fetch(`${DEFAULT_API_BASE}/recommendations/len-milk-cotton-125g?limit=4`, {
            cache: 'no-store',
          }),
          fetch(`${DEFAULT_API_BASE}/activity?actorId=${guestSessionId}&limit=10`, {
            cache: 'no-store',
          }),
        ]);
        if (!active) return;
        if (cartRes.ok) {
          const liveCart = (await cartRes.json()) as CartSnapshot;
          if (liveCart.items.length > 0) setCart(liveCart);
        }
        if (ordersRes.ok) {
          const liveOrders = (await ordersRes.json()) as { items: OrderDetail[] };
          setOrders(liveOrders.items);
        }
        if (recRes.ok) {
          setRecommendations((await recRes.json()) as RecommendationResponse);
        }
        if (actRes.ok) {
          const liveAct = (await actRes.json()) as { items: ActivityEvent[] };
          setActivityLogs(liveAct.items);
        }
      } catch {
        // Keep default state gracefully if API is offline
      }
    }

    void hydrateLiveNoSqlState();
    return () => {
      active = false;
    };
  }, [guestSessionId, onPlaceOrder, onCancelOrder]);

  const [email, setEmail] = useState('minhanh@email.com');
  const [password, setPassword] = useState('handmade_customer_2026');
  const [recipientName, setRecipientName] = useState('Minh Anh');
  const [phone, setPhone] = useState('0902345678');
  const [street, setStreet] = useState('12 Nguyễn Văn Bảo, Phường 4');
  const [district, setDistrict] = useState('Gò Vấp');
  const [city, setCity] = useState('TP. Hồ Chí Minh');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'VNPAY_QR'>('COD');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  async function handleLogin(event: React.FormEvent) {
    event.preventDefault();
    try {
      const res = await fetch(`${DEFAULT_API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        throw new Error('Đăng nhập thất bại');
      }
      const data = (await res.json()) as AuthSession;
      setSession(data);

      const mergeRes = await fetch(`${DEFAULT_API_BASE}/carts/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestSessionId,
          userId: data.user.id,
        }),
      });
      if (mergeRes.ok) {
        setCart((await mergeRes.json()) as CartSnapshot);
      }
      setStatusMessage(`Xin chào ${data.user.fullName}! Đã gộp giỏ hàng vào Redis key cart:user:${data.user.id}`);
    } catch (error) {
      setStatusMessage((error as Error).message);
    }
  }

  async function handleCheckoutSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!recipientName.trim() || !phone.trim() || !street.trim()) {
      setStatusMessage('Vui lòng điền đầy đủ thông tin nhận hàng COD');
      return;
    }

    if (onPlaceOrder) {
      const created = await onPlaceOrder({
        recipientName,
        phone,
        street,
        district,
        city,
      });
      setOrders((prev) => [created, ...prev]);
      setStatusMessage(`Đặt hàng COD thành công: ${created.orderCode}`);
      return;
    }

    try {
      const res = await fetch(`${DEFAULT_API_BASE}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: session?.user.id,
          guestSessionId,
          customerEmail: session?.user.email ?? email,
          paymentMethod,
          shippingAddress: {
            recipientName,
            phone,
            street,
            district,
            city,
          },
          items: cart.items.map((item) => ({
            productSlug: item.productSlug,
            variantSku: item.variantSku,
            quantity: item.quantity,
            ...(item.customOptions ? { customOptions: item.customOptions } : {}),
          })),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { message?: string };
        throw new Error(err.message ?? 'Đặt hàng thất bại');
      }
      const created = (await res.json()) as OrderDetail;
      setOrders((prev) => [created, ...prev]);
      setStatusMessage(`Đặt hàng COD thành công: ${created.orderCode}`);
    } catch (error) {
      setStatusMessage((error as Error).message);
    }
  }

  async function handleCancelOrder(orderCode: string) {
    if (onCancelOrder) {
      await onCancelOrder(orderCode);
    } else {
      await fetch(`${DEFAULT_API_BASE}/orders/${encodeURIComponent(orderCode)}/cancel`, {
        method: 'POST',
      });
    }
    setOrders((prev) =>
      prev.map((order) =>
        order.orderCode === orderCode
          ? { ...order, status: 'CANCELLED', inventoryRestored: true }
          : order,
      ),
    );
    setStatusMessage(`Đã hủy đơn hàng ${orderCode} và hoàn tồn kho`);
  }

  return (
    <div className="container section">
      <div className="section-head">
        <div>
          <span className="eyebrow">Trải nghiệm đa cơ sở dữ liệu NoSQL</span>
          <h1>Giỏ hàng Redis • Thanh toán COD • Đơn hàng &amp; Gợi ý Neo4j</h1>
        </div>
      </div>

      {statusMessage ? (
        <div
          role="status"
          className="surface"
          style={{
            padding: '14px 18px',
            marginBottom: '24px',
            background: '#d9f4e9',
            color: '#1e654f',
            fontWeight: 700,
          }}
        >
          {statusMessage}
        </div>
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '24px',
          marginBottom: '32px',
        }}
      >
        <section className="surface" style={{ padding: '24px' }} aria-label="Giỏ hàng Redis">
          <span className="eyebrow">Redis Key-Value Store (TTL)</span>
          <h2>Giỏ hàng của bạn</h2>
          <p className="muted" style={{ fontSize: '.86rem' }}>
            Redis Key: <code>{cart.redisKey}</code> • TTL còn lại: <strong>{cart.ttlSeconds}s</strong>
          </p>
          {cart.items.map((item) => (
            <div
              key={`${item.productSlug}-${item.variantSku}`}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                padding: '12px 0',
                borderBottom: '1px solid var(--line)',
              }}
            >
              <div>
                <strong>{item.productName}</strong>
                <div className="muted" style={{ fontSize: '.82rem' }}>
                  {item.variantLabel} × {item.quantity}
                  {item.dyeLot ? ` • Lô ${item.dyeLot}` : ''}
                </div>
                {item.customOptions?.engravedName || item.customOptions?.dressColor ? (
                  <div style={{ fontSize: '.78rem', color: '#1e654f', marginTop: '2px' }}>
                    Custom:{' '}
                    {[
                      item.customOptions.engravedName
                        ? `Thêu "${item.customOptions.engravedName}"`
                        : null,
                      item.customOptions.dressColor ? `Màu ${item.customOptions.dressColor}` : null,
                      item.customOptions.note,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                ) : null}
              </div>
              <strong className="money">{formatVnd(item.lineTotalVnd)}</strong>
            </div>
          ))}
          <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'space-between' }}>
            <span>Tổng thanh toán (kèm phí ship):</span>
            <strong className="money">{formatVnd(cart.totalVnd)}</strong>
          </div>
        </section>

        <section className="surface" style={{ padding: '24px' }} aria-label="Tài khoản JWT">
          <span className="eyebrow">Xác thực JWT &amp; Gộp giỏ Redis</span>
          <h2>{session ? `Xin chào, ${session.user.fullName}` : 'Đăng nhập thành viên'}</h2>
          {session ? (
            <p className="muted">
              Email: <strong>{session.user.email}</strong> • Quyền: <strong>{session.user.role}</strong>
            </p>
          ) : (
            <form onSubmit={handleLogin} style={{ display: 'grid', gap: '12px' }}>
              <label>
                Email
                <input
                  aria-label="Email đăng nhập"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{ width: '100%', minHeight: '42px', padding: '0 12px' }}
                />
              </label>
              <label>
                Mật khẩu
                <input
                  aria-label="Mật khẩu đăng nhập"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  style={{ width: '100%', minHeight: '42px', padding: '0 12px' }}
                />
              </label>
              <button type="submit" className="btn btn-primary">
                Đăng nhập &amp; Gộp giỏ hàng
              </button>
            </form>
          )}
        </section>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: '24px',
          marginBottom: '32px',
        }}
      >
        <section className="surface" style={{ padding: '24px' }} aria-label="Thanh toán COD">
          <span className="eyebrow">MongoDB Atomic Stock Reservation</span>
          <h2>Thanh toán khi nhận hàng (COD)</h2>
          <form onSubmit={handleCheckoutSubmit} style={{ display: 'grid', gap: '12px' }}>
            <label>
              Người nhận
              <input
                aria-label="Người nhận"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
              />
            </label>
            <label>
              Số điện thoại
              <input
                aria-label="Số điện thoại"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
              />
            </label>
            <label>
              Địa chỉ
              <input
                aria-label="Địa chỉ nhận hàng"
                value={street}
                onChange={(e) => setStreet(e.target.value)}
                style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
              />
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
              <label>
                Quận / Huyện
                <input
                  aria-label="Quận Huyện"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
                />
              </label>
              <label>
                Tỉnh / Thành phố
                <input
                  aria-label="Tỉnh Thành phố"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
                />
              </label>
            </div>
            <label>
              Phương thức thanh toán
              <select
                aria-label="Phương thức thanh toán"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as 'COD' | 'VNPAY_QR')}
                style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
              >
                <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                <option value="VNPAY_QR">Chuyển khoản VNPAY QR</option>
              </select>
            </label>
            <button type="submit" className="btn btn-primary">
              Đặt hàng {paymentMethod} • {formatVnd(cart.totalVnd)}
            </button>
          </form>
        </section>

        <section className="surface" style={{ padding: '24px' }} aria-label="Đơn hàng của tôi">
          <span className="eyebrow">Lịch sử đơn hàng MongoDB</span>
          <h2>Đơn hàng của tôi ({orders.length})</h2>
          {orders.length === 0 ? (
            <p className="muted">Chưa có đơn hàng nào.</p>
          ) : (
            <div style={{ display: 'grid', gap: '12px' }}>
              {orders.map((order) => (
                <article
                  key={order.orderCode}
                  style={{
                    padding: '14px',
                    borderRadius: '14px',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>{order.orderCode}</strong>
                    <span>{order.status}</span>
                  </div>
                  <div className="muted" style={{ fontSize: '.84rem', margin: '6px 0' }}>
                    Tổng tiền: <strong className="money">{formatVnd(order.totalVnd)}</strong> •{' '}
                    <span>{order.paymentMethod}</span>
                  </div>
                  {order.craftingAssignedTo ? (
                    <div style={{ fontSize: '.8rem', color: '#1e654f', marginBottom: '6px' }}>
                      Thợ phụ trách: <strong>{order.craftingAssignedTo.artisanName}</strong>
                    </div>
                  ) : null}
                  {order.statusHistory && order.statusHistory.length > 0 ? (
                    <ol
                      style={{
                        margin: '8px 0',
                        paddingLeft: '18px',
                        fontSize: '.78rem',
                        color: 'var(--muted)',
                      }}
                    >
                      {order.statusHistory.map((step, i) => (
                        <li key={`${order.orderCode}-step-${i}`}>
                          <strong>{step.status}</strong> ({step.actor})
                          {step.note ? ` — ${step.note}` : ''}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {order.status === 'PENDING' ? (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleCancelOrder(order.orderCode)}
                    >
                      Hủy đơn {order.orderCode}
                    </button>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      {recommendations ? (
        <section className="surface" style={{ padding: '24px', marginBottom: '24px' }}>
          <span className="eyebrow">
            Neo4j Graph Recommendations ({recommendations.sourceEngine})
          </span>
          <h2>Gợi ý kết nối đồ thị cho {recommendations.targetSlug}</h2>
          <div className="product-grid" style={{ marginTop: '16px' }}>
            {recommendations.items.map((item) => (
              <div
                key={item.productSlug}
                style={{
                  padding: '16px',
                  borderRadius: '16px',
                  border: '1px solid var(--line)',
                }}
              >
                <strong>{item.productName}</strong>
                <p className="muted" style={{ fontSize: '.8rem', margin: '6px 0' }}>
                  {item.reason}
                </p>
                <span className="money" style={{ fontWeight: 800 }}>
                  {formatVnd(item.priceVnd)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {activityLogs.length > 0 ? (
        <section className="surface" style={{ padding: '24px' }}>
          <span className="eyebrow">Cassandra Time-Series Activity Log</span>
          <h2>Nhật ký hoạt động gần đây (`handmade_activity.hoat_dong_nguoi_dung_theo_ngay`)</h2>
          <ul>
            {activityLogs.map((log) => (
              <li key={log.eventId}>
                <code>{log.dayBucket}</code> • <strong>{log.actionType}</strong> •{' '}
                {log.productSlug ?? log.searchQuery} ({log.storageEngine})
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
