import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CustomerCommerceHub } from './customer-commerce-hub';
import { toDataURL } from 'qrcode';

vi.mock('qrcode', () => ({ toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,QR123') }));

describe('CustomerCommerceHub (Stages 6-9 UI)', () => {
  it('displays Redis cart key & TTL, places a COD order, and cancels a PENDING order', async () => {
    const onPlaceOrder = vi.fn().mockResolvedValue({
      id: 'ord-99',
      orderCode: 'ML-9901',
      status: 'PENDING',
      paymentMethod: 'COD',
      shippingAddress: {
        recipientName: 'Minh Anh',
        phone: '0902345678',
        street: '12 Nguyễn Văn Bảo',
        district: 'Gò Vấp',
        city: 'TP. Hồ Chí Minh',
      },
      items: [],
      subtotalVnd: 136000,
      shippingFeeVnd: 30000,
      totalVnd: 166000,
      inventoryRestored: false,
      createdAt: new Date().toISOString(),
    });
    const onCancelOrder = vi.fn();

    render(
      <CustomerCommerceHub
        onPlaceOrder={onPlaceOrder}
        onCancelOrder={onCancelOrder}
        initialCart={{
          ownerType: 'guest',
          ownerId: 'guest-demo-session',
          redisKey: 'cart:guest:guest-demo-session',
          ttlSeconds: 259200,
          items: [],
          itemCount: 2,
          subtotalVnd: 136000,
          shippingFeeVnd: 30000,
          totalVnd: 166000,
        }}
        initialRecommendations={{
          targetSlug: 'len-milk-cotton-125g',
          sourceEngine: 'neo4j',
          items: [
            {
              productSlug: 'len-milk-cotton-mint',
              productName: 'Len Milk Cotton Mint',
              categorySlug: 'len-soi',
              categoryName: 'Len sợi',
              priceVnd: 68000,
              visualTheme: 'mint',
              reason: 'Khách xem & mua cùng trên đồ thị Neo4j',
              score: 12,
            },
          ],
        }}
      />,
    );

    expect(screen.getByText('cart:guest:guest-demo-session')).toBeInTheDocument();
    expect(screen.getByText('Len Milk Cotton Mint')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Người nhận'), { target: { value: 'Minh Anh' } });
    fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0902345678' } });
    fireEvent.change(screen.getByLabelText('Địa chỉ nhận hàng'), { target: { value: '12 Nguyễn Văn Bảo' } });
    const checkoutBtn = screen.getByRole('button', { name: /Đặt hàng COD • 166\.000đ/i });
    fireEvent.click(checkoutBtn);

    expect(onPlaceOrder).toHaveBeenCalled();
    const cancelBtn = await screen.findByRole('button', { name: /Hủy đơn ML-9901/i });
    fireEvent.click(cancelBtn);

    expect(onCancelOrder).toHaveBeenCalledWith('ML-9901');
    expect(await screen.findByText('CANCELLED')).toBeInTheDocument();
  });
});

it('offers an in-page retry when the cart request fails and recovers to an empty cart', async () => {
  vi.stubGlobal('localStorage', { getItem: () => 'guest-mobile-test' });
  const cart = {
    ownerType: 'guest', ownerId: 'guest-mobile-test', items: [], itemCount: 0,
    subtotalVnd: 0, shippingFeeVnd: 0, totalVnd: 0,
  };
  let cartRequests = 0;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url.includes('/carts/guest/')) {
      if (++cartRequests === 1) throw new TypeError('Network unavailable');
      return Response.json(cart);
    }
    return new Response(null, { status: 503 });
  }));
  try {
    render(<CustomerCommerceHub />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Kiểm tra kết nối');
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Giỏ hàng đang trống.')).toBeVisible();
    expect(screen.queryByRole('button', { name: /Đặt hàng/ })).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('shows the order total, transfer reference, and downloadable VietQR after bank checkout', async () => {
  const item = {
    productSlug: 'test-yarn', productName: 'Len kiểm thử', variantSku: 'TEST',
    variantLabel: 'Màu kem', quantity: 1, unitPriceVnd: 68000, lineTotalVnd: 68000,
  };
  const totals = { subtotalVnd: 68000, shippingFeeVnd: 30000, totalVnd: 98000 };
  const order = {
    id: 'order-test', orderCode: 'ML-QR-TEST', status: 'PENDING',
    paymentMethod: 'BANK_TRANSFER', paymentStatus: 'UNPAID',
    bankTransfer: { bank: 'Ngân hàng thử', accountNumber: '001234', accountName: 'TEST', qrPayload: 'TEST-STATIC-QR' },
    items: [item], ...totals, createdAt: '2026-01-01T00:00:00Z',
  };
  const placeOrder = vi.fn((body: unknown) => Response.json(order));
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url.endsWith('/auth/profile')) {
      return Response.json({ id: 'test-customer', email: 'shopper@example.com', fullName: 'Minh Anh', phone: '0902345678' });
    }
    if (url.endsWith('/orders/payment-methods')) return Response.json({ bankTransfer: true });
    if (url.endsWith('/carts/user/test-customer')) {
      return Response.json({ ownerId: 'test-customer', ownerType: 'user', items: [item], itemCount: 1, ...totals });
    }
    if (url.endsWith('/orders')) {
      return init?.method === 'POST' ? placeOrder(JSON.parse(init.body as string)) : Response.json({ items: [] });
    }
    return new Response(null, { status: 503 });
  }));
  try {
    render(<CustomerCommerceHub />);
    await screen.findByRole('option', { name: 'Chuyển khoản ngân hàng / VietQR' });
    expect(screen.queryByRole('img', { name: /VietQR/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Địa chỉ nhận hàng'), { target: { value: '12 Đường Kiểm Thử' } });
    fireEvent.change(screen.getByLabelText('Phương thức thanh toán'), { target: { value: 'BANK_TRANSFER' } });
    fireEvent.click(screen.getByRole('button', { name: /Tạo đơn chuyển khoản • 98\.000đ/ }));

    expect(placeOrder).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      paymentMethod: 'BANK_TRANSFER',
      items: [{ productSlug: 'test-yarn', variantSku: 'TEST', quantity: 1 }],
    }));
    expect(await screen.findByRole('img', { name: /Mã VietQR/ })).toHaveAttribute('src', 'data:image/png;base64,QR123');
    expect(toDataURL).toHaveBeenCalledWith(order.bankTransfer.qrPayload, expect.objectContaining({ margin: 4 }));
    expect(screen.getByRole('link', { name: 'Tải mã QR' })).toHaveAttribute('download', 'may-va-len-vietqr.png');
    expect(screen.getByText('98.000đ', { selector: '.bank-instructions dd' })).toBeVisible();
    expect(screen.getByText('ML-QR-TEST', { selector: '.bank-instructions strong' })).toBeVisible();
    expect(screen.getByText('Giỏ hàng đang trống.')).toBeVisible();
  } finally {
    vi.unstubAllGlobals();
  }
});
