'use client';

import React, { useEffect, useState } from 'react';
import {
  formatVnd,
  MAX_REVIEW_PHOTO_BYTES,
  type ActivityEvent,
  type AuthSession,
  type CartSnapshot,
  type CartItemSnapshot,
  type OrderDetail,
  type PaymentMethod,
  type RecommendationResponse,
  type SavedAddress,
} from '@handmade/shared-types';
import { BankTransferInstructions } from './bank-transfer-instructions';
import { getGuestSessionId, getMemberSession } from './storefront-session';

const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

function emptyCart(ownerType: 'user' | 'guest', ownerId: string): CartSnapshot {
  return {
    ownerType, ownerId, redisKey: `cart:${ownerType}:${ownerId}`, ttlSeconds: 0, items: [],
    itemCount: 0, subtotalVnd: 0, shippingFeeVnd: 0, totalVnd: 0,
  };
}

function readReviewPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Không thể đọc ảnh đã chọn.'));
    reader.readAsDataURL(file);
  });
}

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
  const [guestSessionId, setGuestSessionId] = useState('');
  const [cart, setCart] = useState<CartSnapshot>(
    initialCart ?? emptyCart('guest', ''),
  );
  const [cartLoading, setCartLoading] = useState(!initialCart && !onPlaceOrder);
  const [cartFailed, setCartFailed] = useState(false);
  const [cartAttempt, setCartAttempt] = useState(0);
  const [orders, setOrders] = useState<OrderDetail[]>(initialOrders);
  const [activityLogs, setActivityLogs] = useState<ActivityEvent[]>(initialActivity);
  const [recommendations, setRecommendations] = useState<RecommendationResponse | null>(
    initialRecommendations,
  );

  useEffect(() => {
    if (onPlaceOrder || onCancelOrder) return;
    setGuestSessionId(getGuestSessionId());
    const member = getMemberSession();
    setSession(member);
    if (member) {
      setRecipientName(member.user.fullName);
      setPhone(member.user.phone ?? '');
    }
  }, [onPlaceOrder, onCancelOrder]);

  useEffect(() => {
    if (!guestSessionId || onPlaceOrder || onCancelOrder) return;
    let active = true;
    const owner = session ? `user/${encodeURIComponent(session.user.id)}` : `guest/${guestSessionId}`;
    const headers = session ? { Authorization: `Bearer ${session.accessToken}` } : undefined;

    setCartLoading(true);
    setCartFailed(false);

    async function loadCart() {
      try {
        const res = await fetch(`${DEFAULT_API_BASE}/carts/${owner}`, {
          cache: 'no-store', headers, signal: AbortSignal.timeout(8000),
        });
        if (!res.ok) throw new Error('Cart request failed');
        const liveCart = (await res.json()) as CartSnapshot;
        if (active) setCart(liveCart);
      } catch {
        if (active) setCartFailed(true);
      } finally {
        if (active) setCartLoading(false);
      }
    }

    async function hydrateLiveNoSqlState() {
      try {
        const [ordersResult, recResult, actResult] = await Promise.allSettled([
          session ? fetch(`${DEFAULT_API_BASE}/orders`, { cache: 'no-store', headers }) : null,
          fetch(`${DEFAULT_API_BASE}/recommendations/len-milk-cotton-125g?limit=4`, {
            cache: 'no-store',
          }),
          fetch(`${DEFAULT_API_BASE}/activity?actorId=${guestSessionId}&limit=10`, {
            cache: 'no-store',
          }),
        ]);
        if (!active) return;
        const ordersRes = ordersResult.status === 'fulfilled' ? ordersResult.value : undefined;
        const recRes = recResult.status === 'fulfilled' ? recResult.value : undefined;
        const actRes = actResult.status === 'fulfilled' ? actResult.value : undefined;
        if (ordersRes?.ok) {
          const liveOrders = (await ordersRes.json()) as { items: OrderDetail[] };
          setOrders(liveOrders.items);
        }
        if (recRes?.ok) {
          setRecommendations((await recRes.json()) as RecommendationResponse);
        }
        if (actRes?.ok) {
          const liveAct = (await actRes.json()) as { items: ActivityEvent[] };
          setActivityLogs(liveAct.items);
        }
      } catch {
        // Secondary content must not change cart availability.
      }
    }

    void loadCart();
    void hydrateLiveNoSqlState();
    return () => {
      active = false;
    };
  }, [guestSessionId, session, onPlaceOrder, onCancelOrder, cartAttempt]);

  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [addressLabel, setAddressLabel] = useState('');
  const [recipientName, setRecipientName] = useState(initialSession?.user.fullName ?? '');
  const [phone, setPhone] = useState(initialSession?.user.phone ?? '');
  const [street, setStreet] = useState('');
  const [district, setDistrict] = useState('');
  const [city, setCity] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [vnpayAvailable, setVnpayAvailable] = useState(false);
  const [bankTransferAvailable, setBankTransferAvailable] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [reviewOrderCode, setReviewOrderCode] = useState<string | null>(null);
  const [savingReview, setSavingReview] = useState(false);
  const [placingOrder, setPlacingOrder] = useState(false);
  const [vouchers, setVouchers] = useState<string[]>([]);
  const [voucherCode, setVoucherCode] = useState('');
  const [changingCart, setChangingCart] = useState(false);

  async function changeQuantity(item: CartItemSnapshot, quantity: number) {
    if (changingCart || !guestSessionId) return;
    setChangingCart(true);
    try {
      const owner = session ? `user/${encodeURIComponent(session.user.id)}` : `guest/${guestSessionId}`;
      const response = await fetch(`${DEFAULT_API_BASE}/carts/${owner}/items`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...(session ? { Authorization: `Bearer ${session.accessToken}` } : {}),
        },
        body: JSON.stringify({
          productSlug: item.productSlug, variantSku: item.variantSku, quantity, customOptions: item.customOptions,
        }),
      });
      if (!response.ok) throw new Error('Không thể cập nhật giỏ hàng.');
      setCart(await response.json());
    } catch (error) {
      setStatusMessage((error as Error).message);
    } finally {
      setChangingCart(false);
    }
  }


  useEffect(() => {
    if (!session) return;
    const controller = new AbortController();
    void fetch(`${DEFAULT_API_BASE}/auth/addresses`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      signal: controller.signal,
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { items: SavedAddress[] } | null) => { if (data) setAddresses(data.items); })
      .catch(() => undefined);
    void fetch(`${DEFAULT_API_BASE}/reviews/vouchers`, {
      headers: { Authorization: `Bearer ${session.accessToken}` },
      signal: controller.signal,
    })
      .then((response) => response.ok ? response.json() : null)
      .then((data: { items: string[] } | null) => { if (data) setVouchers(data.items); })
      .catch(() => undefined);
    return () => controller.abort();
  }, [session]);

  function selectAddress(id: string) {
    setSelectedAddressId(id);
    const address = addresses.find((entry) => entry.id === id);
    if (!address) return;
    setRecipientName(address.recipientName);
    setPhone(address.phone);
    setStreet(address.street);
    setDistrict(address.district);
    setCity(address.city);
  }

  async function saveAddress() {
    if (!session) return;
    try {
      const response = await fetch(`${DEFAULT_API_BASE}/auth/addresses`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({ label: addressLabel, recipientName, phone, street, district, city }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message ?? 'Không lưu được địa chỉ.');
      setAddresses((current) => [...current, data]);
      setSelectedAddressId(data.id);
      setAddressLabel('');
      setStatusMessage('Đã lưu địa chỉ.');
    } catch (error) {
      setStatusMessage((error as Error).message);
    }
  }

  async function removeSelectedAddress() {
    if (!session || !selectedAddressId) return;
    try {
      const response = await fetch(`${DEFAULT_API_BASE}/auth/addresses/${encodeURIComponent(selectedAddressId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      if (!response.ok) throw new Error('Không xóa được địa chỉ.');
      setAddresses((current) => current.filter(({ id }) => id !== selectedAddressId));
      setSelectedAddressId('');
      setStatusMessage('Đã xóa địa chỉ đã lưu.');
    } catch (error) {
      setStatusMessage((error as Error).message);
    }
  }

  useEffect(() => {
    if (onPlaceOrder) return;
    const controller = new AbortController();
    void fetch(`${DEFAULT_API_BASE}/orders/payment-methods`, { signal: controller.signal })
      .then((response) => response.ok ? response.json() : null)
      .then((data) => {
        setVnpayAvailable(data?.vnpaySandbox === true);
        setBankTransferAvailable(data?.bankTransfer === true);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [onPlaceOrder]);

  async function submitReview(event: React.FormEvent<HTMLFormElement>, order: OrderDetail) {
    event.preventDefault();
    if (!session || savingReview) return;
    const form = new FormData(event.currentTarget);
    const files = form.getAll('photos').filter((value): value is File => value instanceof File && value.size > 0);
    if (files.length > 3 || files.some((file) => file.size > MAX_REVIEW_PHOTO_BYTES ||
      !['image/jpeg', 'image/png', 'image/webp'].includes(file.type))) {
      setStatusMessage('Chọn tối đa 3 ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 256 KB.');
      return;
    }
    setSavingReview(true);
    try {
      const productSlug = form.get('productSlug');
      const response = await fetch(`${DEFAULT_API_BASE}/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          orderCode: order.orderCode, productSlug, authorName: session.user.fullName,
          rating: Number(form.get('rating')), title: form.get('title'), comment: form.get('comment'),
          variantLabel: order.items.find((item) => item.productSlug === productSlug)?.variantLabel,
          photos: await Promise.all(files.map(readReviewPhoto)),
        }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message ?? 'Không thể gửi đánh giá.');
      }
      const saved = (await response.json()) as { voucherCode?: string };
      setReviewOrderCode(null);
      if (saved.voucherCode) setVouchers((current) => [saved.voucherCode!, ...current]);
      setStatusMessage(saved.voucherCode ? `Đã gửi đánh giá. Bạn nhận được voucher giảm 10% ${saved.voucherCode}.` : 'Đã gửi đánh giá.');
    } catch (error) {
      setStatusMessage((error as Error).message);
    } finally {
      setSavingReview(false);
    }
  }

  async function handleCheckoutSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (placingOrder) return;
    setCheckoutError('');
    if (!recipientName.trim() || !phone.trim() || !street.trim()) {
      setCheckoutError('Vui lòng điền đầy đủ thông tin nhận hàng.');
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

    setPlacingOrder(true);
    try {
      if (!session) throw new Error('Vui lòng đăng nhập trước khi đặt hàng.');
      if (!cart.items.length) throw new Error('Giỏ hàng đang trống.');
      const res = await fetch(`${DEFAULT_API_BASE}/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.accessToken}` },
        body: JSON.stringify({
          userId: session?.user.id,
          guestSessionId,
          customerEmail: session.user.email,
          paymentMethod,
          ...(voucherCode ? { voucherCode } : {}),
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
      setCart(emptyCart('user', session.user.id));
      setVouchers((current) => current.filter((code) => code !== voucherCode));
      setVoucherCode('');
      setStatusMessage(`Đã tạo đơn ${created.orderCode}.`);
      if (created.bankTransfer) document.getElementById('my-orders')?.scrollIntoView({ block: 'start' });
      if (created.paymentUrl) window.location.assign(created.paymentUrl);
    } catch (error) {
      setCheckoutError((error as Error).message);
    } finally {
      setPlacingOrder(false);
    }
  }

  async function handleCancelOrder(orderCode: string) {
    try {
      if (onCancelOrder) {
        await onCancelOrder(orderCode);
      } else {
        if (!session) throw new Error('Vui lòng đăng nhập để hủy đơn.');
        const response = await fetch(`${DEFAULT_API_BASE}/orders/${encodeURIComponent(orderCode)}/cancel`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${session.accessToken}` },
        });
        if (!response.ok) throw new Error('Không thể hủy đơn hàng.');
        const cancelled = (await response.json()) as OrderDetail;
        if (cancelled.voucherCode) setVouchers((current) => Array.from(new Set([cancelled.voucherCode!, ...current])));
        setOrders((current) => current.map((order) => order.orderCode === orderCode ? cancelled : order));
        setStatusMessage(`Đã hủy đơn hàng ${orderCode} và hoàn tồn kho`);
        return;
      }
    } catch (error) {
      setStatusMessage((error as Error).message);
      return;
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
          <h1>Giỏ hàng và thanh toán</h1>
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
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
          gap: '24px',
          marginBottom: '32px',
        }}
      >
        <section className="surface" style={{ padding: '24px' }} aria-label="Giỏ hàng Redis">

          <h2>Giỏ hàng của bạn</h2>
          {onPlaceOrder && <p className="muted">Redis Key: <code>{cart.redisKey}</code> • TTL còn lại: <strong>{cart.ttlSeconds}s</strong></p>}
          {cartLoading && <p role="status">Đang tải giỏ hàng…</p>}
          {cartFailed && <div role="alert"><p>Chưa tải được giỏ hàng. Kiểm tra kết nối rồi thử lại.</p><button className="btn btn-outline" type="button" onClick={() => setCartAttempt((attempt) => attempt + 1)}>Thử lại</button></div>}
          {!cartLoading && !cartFailed && cart.items.length === 0 && <div><p>Giỏ hàng đang trống.</p><a className="btn btn-outline" href="/products">Khám phá sản phẩm</a></div>}
          {cart.items.map((item) => (
            <div
              key={JSON.stringify([item.productSlug, item.variantSku, item.customOptions])}
              className="cart-line"
            >
              <div>
                <strong>{item.productName}</strong>
                <div className="muted" style={{ fontSize: '.82rem' }}>
                  {item.variantLabel} × {item.quantity}
                  {item.dyeLot ? ` • Lô ${item.dyeLot}` : ''}
                </div>
                {item.customOptions ? (
                  <div style={{ fontSize: '.78rem', color: '#1e654f', marginTop: '2px' }}>
                    Cá nhân hóa:{' '}
                    {[
                      item.customOptions.engravedName
                        ? `Thêu "${item.customOptions.engravedName}"`
                        : null,
                      item.customOptions.dressColor ? `Màu ${item.customOptions.dressColor}` : null,
                      item.customOptions.embroideryColor ? `Chỉ ${item.customOptions.embroideryColor}` : null,
                      item.customOptions.note,
                    ]
                      .filter(Boolean)
                      .join(' • ')}
                  </div>
                ) : null}
                <div className="cart-line-actions">
                  <button className="btn btn-outline" type="button" disabled={changingCart}
                    aria-label={`Giảm số lượng ${item.productName}`}
                    onClick={() => changeQuantity(item, item.quantity - 1)}>−</button>
                  <button className="btn btn-outline" type="button" disabled={changingCart || item.quantity >= 99}
                    aria-label={`Tăng số lượng ${item.productName}`}
                    onClick={() => changeQuantity(item, item.quantity + 1)}>+</button>
                  <button className="btn btn-outline" type="button" disabled={changingCart}
                    onClick={() => changeQuantity(item, 0)}>Xóa</button>
                </div>
              </div>
              <strong className="money">{formatVnd(item.lineTotalVnd)}</strong>
            </div>
          ))}
          {(!cartLoading && !cartFailed && cart.items.length > 0 || onPlaceOrder) && <div className="cart-total">
            <span>Tổng tiền gồm phí giao hàng</span>
            <strong className="money">{formatVnd(cart.totalVnd)}</strong>
          </div>}
        </section>

        <section className="surface" style={{ padding: '24px' }} aria-label="Thanh toán">
          <h2>Thông tin giao hàng</h2>
          {cartLoading || cartFailed ? <p className="muted">Thông tin thanh toán sẽ xuất hiện khi giỏ hàng tải xong.</p> : !session && !onPlaceOrder && cart.items.length > 0 ? <div className="checkout-signin">
            <p>Đăng nhập để đặt hàng và theo dõi đơn của bạn.</p>
            <a className="btn btn-primary" href="/account?next=cart">Đăng nhập để thanh toán</a>
          </div> : onPlaceOrder || cart.items.length > 0 ? (
          <form onSubmit={handleCheckoutSubmit} style={{ display: 'grid', gap: '12px' }}>
            {session && addresses.length > 0 && (
              <div>
                <label className="field">Địa chỉ đã lưu
                  <select value={selectedAddressId} onChange={(event) => selectAddress(event.target.value)}>
                    <option value="">Nhập địa chỉ khác</option>
                    {addresses.map(({ id, label, city }) => <option key={id} value={id}>{label} · {city}</option>)}
                  </select>
                </label>
                {selectedAddressId && <button type="button" className="btn btn-outline"
                  onClick={removeSelectedAddress}>Xóa địa chỉ đã lưu</button>}
              </div>
            )}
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
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                style={{ width: '100%', minHeight: '40px', padding: '0 10px' }}
              >
                <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                {bankTransferAvailable && <option value="BANK_TRANSFER">Chuyển khoản ngân hàng</option>}
                {vnpayAvailable && <option value="VNPAY_QR">Thanh toán VNPAY QR (Sandbox)</option>}
              </select>
            </label>
            {paymentMethod === 'BANK_TRANSFER' && <p className="muted">Số tài khoản, số tiền và nội dung chuyển khoản sẽ hiện sau khi tạo đơn.</p>}
            {session && <div className="field">
              <label>Tên địa chỉ<input value={addressLabel} maxLength={60} placeholder="Nhà, văn phòng..."
                onChange={(event) => setAddressLabel(event.target.value)} /></label>
              <button type="button" className="btn btn-outline" disabled={!addressLabel.trim()}
                onClick={saveAddress}>Lưu địa chỉ giao hàng</button>
            </div>}
            {vouchers.length > 0 && <label className="field">Voucher đánh giá giảm 10%
              <select value={voucherCode} onChange={(event) => setVoucherCode(event.target.value)}>
                <option value="">Chọn voucher</option>
                {vouchers.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </label>}
            {checkoutError && <p className="auth-error" role="alert">{checkoutError}</p>}
            <button type="submit" className="btn btn-primary" disabled={placingOrder}>
              {placingOrder ? 'Đang đặt hàng…' : paymentMethod === 'BANK_TRANSFER' ? 'Tạo đơn chuyển khoản' : paymentMethod === 'VNPAY_QR' ? 'Tiếp tục đến VNPAY' : 'Đặt hàng COD'} • {formatVnd(cart.totalVnd - (voucherCode ? Math.floor(cart.subtotalVnd / 10) : 0))}
            </button>
          </form>
          ) : <p className="muted">Thêm sản phẩm vào giỏ để tiếp tục.</p>}
        </section>

      </div>

        <section id="my-orders" className="surface" style={{ padding: '24px' }} aria-label="Đơn hàng của tôi">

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
                    <span>{order.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản ngân hàng' : order.paymentMethod}{order.paymentStatus === 'PAID' ? ' · Đã thanh toán' : ''}</span>
                    {order.status === 'PENDING' && order.bankTransfer && <BankTransferInstructions order={order} />}
                  </div>
                  {order.trackingNumber && <p>Mã vận đơn <strong>{order.trackingNumber}</strong></p>}
                  {order.craftingAssignedTo ? (
                    <div style={{ fontSize: '.8rem', color: '#1e654f', marginBottom: '6px' }}>
                      Thợ phụ trách: <strong>{order.craftingAssignedTo.artisanName}</strong>
                      {order.craftingAssignedTo.estimatedCompletionDate && (
                        <p>Dự kiến hoàn thành {order.craftingAssignedTo.estimatedCompletionDate}</p>
                      )}
                      {order.craftingAssignedTo.progressPhotoUrl &&
                        /^https?:\/\//i.test(order.craftingAssignedTo.progressPhotoUrl) && (
                        <img src={order.craftingAssignedTo.progressPhotoUrl} alt="Ảnh tiến độ chế tác" width={144} loading="lazy" />
                      )}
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
                          <strong>{step.status}</strong>{' '}
                          <time dateTime={step.timestamp}>
                            {new Date(step.timestamp).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                          </time>
                          {step.note ? ` — ${step.note}` : ''}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {order.status === 'PENDING' && (order.paymentMethod === 'COD' || order.paymentStatus === 'FAILED') ? (
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => handleCancelOrder(order.orderCode)}
                    >
                      Hủy đơn {order.orderCode}
                    </button>
                  ) : null}
                  {session && order.status === 'COMPLETED' && order.items.length > 0 && (
                    <button type="button" className="btn btn-outline" onClick={() =>
                      setReviewOrderCode((current) => current === order.orderCode ? null : order.orderCode)}>
                      Viết đánh giá
                    </button>
                  )}
                  {reviewOrderCode === order.orderCode && (
                    <form onSubmit={(event) => void submitReview(event, order)}>
                      <label className="field">Sản phẩm
                        <select name="productSlug">{[...new Map(order.items.map((item) =>
                          [item.productSlug, item.productName])).entries()].map(([slug, name]) =>
                          <option value={slug} key={slug}>{name}</option>)}</select>
                      </label>
                      <label className="field">Số sao
                        <select name="rating" defaultValue="5">
                          {[5, 4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating}</option>)}
                        </select>
                      </label>
                      <label className="field">Tiêu đề<input name="title" required minLength={2} maxLength={120} /></label>
                      <label className="field">Nhận xét<textarea name="comment" required minLength={5} maxLength={2000} /></label>
                      <label className="field">Ảnh đánh giá (tối đa 3, mỗi ảnh 256 KB)
                        <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple />
                      </label>
                      <button type="submit" className="btn btn-primary" disabled={savingReview}>Gửi đánh giá</button>
                    </form>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

      {recommendations ? (
        <section className="surface cart-recommendations" style={{ padding: '24px', marginBottom: '24px' }}>
          <h2>Có thể bạn cũng thích</h2>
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
                <a href={`/products/${encodeURIComponent(item.productSlug)}`}><strong>{item.productName}</strong></a>
                <span className="money" style={{ fontWeight: 800 }}>
                  {formatVnd(item.priceVnd)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {activityLogs.length > 0 ? (
        <details className="surface" style={{ padding: '24px' }}>
          <summary>Nhật ký kỹ thuật của phiên mua hàng</summary>
          <ul>
            {activityLogs.map((log) => (
              <li key={log.eventId}>
                <code>{log.dayBucket}</code> • <strong>{log.actionType}</strong> •{' '}
                {log.productSlug ?? log.searchQuery} ({log.storageEngine})
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </div>
  );
}
