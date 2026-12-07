'use client';

import React, { useEffect, useRef, useState } from 'react';
import { formatVnd, type UserProfile, type OrderDetail, type ProductSummary } from '@handmade/shared-types';
import {
  clearMemberSession,
  getGuestSessionId,
  getMemberSession,
  STOREFRONT_API,
} from '@/features/commerce/storefront-session';

import { BankTransferInstructions } from '@/features/commerce/bank-transfer-instructions';
import { GoogleSignIn } from '@/features/commerce/google-sign-in';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

interface VoucherDto {
  id: string;
  code: string;
  description: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderVnd: number;
}

type StoredUser = UserProfile;

function getGuestActorId(): string {
  return typeof window === 'undefined' ? 'guest-default' : getGuestSessionId();
}

export default function AccountPage() {
  const [tab, setTab] = useState<'profile' | 'orders' | 'wishlist' | 'vouchers' | 'settings'>('profile');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [user, setUser] = useState<StoredUser | null>(null);
  const [touched, setTouched] = useState({ email: false, password: false });
  const [recovery, setRecovery] = useState<'request' | 'confirm' | null>(null);
  const [resetToken, setResetToken] = useState('');
  const [resetFeedback, setResetFeedback] = useState('');
  const [verifiedResetToken, setVerifiedResetToken] = useState('');
  const [orders, setOrders] = useState<OrderDetail[]>([]);
  const [wishlist, setWishlist] = useState<ProductSummary[]>([]);
  const [vouchers, setVouchers] = useState<VoucherDto[]>([]);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [ready, setReady] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const authPending = useRef(false);

  async function loadSharedData(activeUser: StoredUser | null, signedIn: boolean) {
    const actorId = activeUser?.id ?? getGuestActorId();
    const [wlRes, vRes] = await Promise.all([
      fetch(`${STOREFRONT_API}/nosql-lab/wishlist?actorId=${encodeURIComponent(actorId)}`, { cache: 'no-store' }).catch(() => null),
      fetch(`${API_BASE}/vouchers?activeOnly=true`, { cache: 'no-store' }).catch(() => null),
    ]);
    if (wlRes?.ok) {
      const wlJson = (await wlRes.json()) as { items?: ProductSummary[] };
      setWishlist(wlJson.items ?? []);
    }
    if (vRes?.ok) {
      const vJson = (await vRes.json()) as { items?: VoucherDto[] };
      setVouchers(vJson.items ?? []);
    }
    if (signedIn) {
      const ordRes = await fetch(`${STOREFRONT_API}/orders`, {
        cache: 'no-store',
      }).catch(() => null);
      if (ordRes?.ok) {
        const ordJson = (await ordRes.json()) as { items?: OrderDetail[] };
        setOrders(ordJson.items ?? []);
      }
    }
  }

  useEffect(() => {
    const reset = new URLSearchParams(window.location.hash.slice(1)).get('reset');
    if (reset) {
      setResetToken(reset);
      setRecovery('confirm');
      setSubmitting(true);
      void fetch(`${STOREFRONT_API}/auth/password-reset-status`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: reset }), signal: AbortSignal.timeout(12000),
      }).then(async (response) => {
        if (response.ok) { setVerifiedResetToken(reset); return; }
        const failure = await response.json().catch(() => ({}));
        setFeedback(failure.message ?? 'Chưa thể kiểm tra liên kết.');
      }).catch(() => setFeedback('Chưa thể kiểm tra liên kết. Kiểm tra mạng hoặc gửi yêu cầu mới.'))
        .finally(() => setSubmitting(false));
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    } else if (new URLSearchParams(window.location.search).get('recover') === '1') {
      setRecovery('request');
    }
    void getMemberSession().then((member) => {
      setReady(true);
      if (member) {
        setUser(member.user);
        if (new URLSearchParams(window.location.search).get('tab') === 'settings') setTab('settings');
        void loadSharedData(member.user, true);
      }
    });
  }, []);

  const emailError = !email.trim() ? 'Nhập địa chỉ email.' : !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? 'Email chưa đúng định dạng.' : '';
  const passwordError = !password ? 'Nhập mật khẩu.' :
    (authMode === 'register' || recovery === 'confirm') && password.length < 8 ? 'Mật khẩu cần ít nhất 8 ký tự.' : '';

  async function recoverPassword() {
    if (authPending.current || (recovery === 'confirm' && (!resetToken || verifiedResetToken !== resetToken))) return;
    authPending.current = true;
    setSubmitting(true);
    setFeedback(null);
    setResetFeedback('');
    try {
      const response = await fetch(`${STOREFRONT_API}/auth/${recovery === 'confirm' ? 'password-reset-confirm' : 'password-reset'}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(recovery === 'confirm' ? { token: resetToken, password } : { email: email.trim() }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json();
      if (!response.ok) { setFeedback(data.message ?? 'Chưa thể đặt lại mật khẩu.'); return; }
      if (recovery === 'confirm') {
        setPassword('');
        setRecovery(null);
      }
      setResetFeedback(data.message);
    } catch {
      setFeedback('Không kết nối được. Kiểm tra mạng rồi thử lại.');
    } finally {
      authPending.current = false;
      setSubmitting(false);
    }
  }

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    if ((recovery !== 'confirm' && emailError) || (recovery !== 'request' && passwordError)) return;
    if (!recovery && authMode === 'register' && fullName.trim().length < 2) {
      setFeedback('Họ và tên cần ít nhất 2 ký tự.');
      return;
    }
    if (recovery) void recoverPassword();
    else void signIn();
  }

  async function signIn(credential?: string) {
    if (authPending.current) return;
    authPending.current = true;
    setSubmitting(true);
    setFeedback(null);
    try {
      const endpoint = credential ? 'auth/google' : authMode === 'login' ? 'auth/login' : 'auth/register';
      const payload =
        authMode === 'login'
          ? { email, password }
          : { fullName: fullName.trim(), email, password };
      const res = await fetch(`${STOREFRONT_API}/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credential ? { credential } : payload),
        signal: AbortSignal.timeout(10000),
      });
      const json = (await res.json().catch(() => ({}))) as {
        user?: StoredUser;
        message?: string | string[];
      };
      if (!res.ok || !json.user) {
        const msg = Array.isArray(json.message) ? json.message.join(', ') : json.message;
        setFeedback(!credential && authMode === 'login' && res.status === 401
          ? 'Email hoặc mật khẩu không chính xác' : msg ?? 'Chưa thể đăng nhập lúc này. Vui lòng thử lại.');
        return;
      }
      if (json.user.role !== 'customer') {
        setFeedback('Vui lòng sử dụng tài khoản khách hàng.');
        return;
      }
      const merged = await fetch(`${STOREFRONT_API}/carts/merge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guestSessionId: getGuestSessionId() }),
        signal: AbortSignal.timeout(8000),
      }).catch(() => null);
      window.dispatchEvent(new Event('maylen-session-changed'));
      const requested = new URLSearchParams(window.location.search).get('next');
      const destination = requested === 'cart' ? '/cart' : requested;
      if (destination && /^\/(?:products(?:\/[\w-]+)?|cart|studio|orders\/track)(?:\?[^#]*)?$/.test(destination)) {
        if (merged?.ok || destination !== '/cart') { window.location.assign(destination); return; }
      }
      setUser(json.user);
      setFeedback(merged?.ok ? `Xin chào ${json.user.fullName}!` : 'Đã đăng nhập. Giỏ hàng trước khi đăng nhập chưa được gộp.');
      await loadSharedData(json.user, true);
    } catch {
      setFeedback('Không kết nối được để đăng nhập. Kiểm tra mạng rồi thử lại.');
    } finally {
      setPassword('');
      setTouched((previous) => ({ ...previous, password: false }));
      authPending.current = false;
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    try { await clearMemberSession(); } catch (error) { setFeedback((error as Error).message); return; }
    setUser(null);
    setOrders([]);
    setFeedback(null);
  }

  async function handleRemoveWishlist(slug: string) {
    const actorId = user?.id ?? getGuestActorId();
    await fetch(`${STOREFRONT_API}/nosql-lab/wishlist/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ actorId, productSlug: slug }),
    });
    await loadSharedData(user, Boolean(user));
  }

  if (!ready) return <p className="container section" role="status">Đang tải tài khoản…</p>;

  if (!user || recovery) return (
    <section className="container auth-shell">
      <div className="auth-photo" aria-hidden="true" />
      <div className="auth-panel">
        <a href="/products" className="auth-back">← Tiếp tục mua sắm</a>
        <h1>{recovery ? 'Đặt lại mật khẩu' : authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</h1>
        <p className="muted">{recovery === 'request' ? 'Nhập email để nhận liên kết đặt lại mật khẩu.' :
          recovery === 'confirm' ? 'Chọn mật khẩu mới cho tài khoản.' : 'Lưu món bạn thích và theo dõi đơn hàng tại Mây & Len.'}</p>
        <form onSubmit={handleAuthSubmit} className="auth-form" noValidate>
          {!recovery && authMode === 'register' && <label className="field">Họ và tên
            <input autoComplete="name" required minLength={2} value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>}
          {recovery !== 'confirm' && <label className="field">Email
            <input type="email" autoComplete="username" required value={email} aria-invalid={Boolean(touched.email && emailError)}
              aria-describedby={touched.email && emailError ? 'email-error' : undefined}
              onBlur={() => setTouched((v) => ({ ...v, email: true }))} onChange={(event) => setEmail(event.target.value)} />
            {touched.email && emailError && <small id="email-error" className="auth-error">{emailError}</small>}
          </label>}
          {(recovery !== 'request' && recovery !== 'confirm' || recovery === 'confirm' && Boolean(verifiedResetToken)) && <div className="field">
            <label htmlFor="account-password">Mật khẩu</label>
            <div className="password-control">
              <input id="account-password" type={showPassword ? 'text' : 'password'}
                autoComplete={recovery || authMode === 'register' ? 'new-password' : 'current-password'}
                required value={password} aria-invalid={Boolean(touched.password && passwordError)}
                aria-describedby={touched.password && passwordError ? 'password-error' : undefined}
                onBlur={() => setTouched((v) => ({ ...v, password: true }))} onChange={(event) => setPassword(event.target.value)} />
              <button type="button" className="password-toggle" aria-controls="account-password"
                aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onClick={() => setShowPassword(!showPassword)}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
                  <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" /><circle cx="12" cy="12" r="2.5" />
                  {showPassword && <path d="m3 3 18 18" />}
                </svg>
              </button>
            </div>
            {touched.password && passwordError && <small id="password-error" className="auth-error">{passwordError}</small>}
            {!recovery && authMode === 'login' && <button type="button" className="auth-text-button" disabled={submitting}
              onClick={() => { setFeedback(null); setResetFeedback(''); setRecovery('request'); }}>Quên mật khẩu?</button>}
          </div>}
          {feedback && <p className="auth-error" role="alert">{feedback}</p>}
          {resetFeedback && <p role="status">{resetFeedback}</p>}
          {recovery === 'confirm' && !verifiedResetToken ? (
            submitting ? <p role="status">Đang kiểm tra liên kết…</p> :
              <button type="button" className="btn btn-outline" onClick={() => {
                setResetToken('');
                setFeedback(null);
                setRecovery('request');
              }}>Yêu cầu liên kết mới</button>
          ) : <button type="submit" className="btn btn-primary" disabled={submitting} aria-busy={submitting}>
            {submitting && <span className="auth-spinner" aria-hidden="true" />}
            {submitting ? 'Đang xử lý…' : recovery === 'request' ? 'Gửi liên kết' : recovery === 'confirm' ? 'Lưu mật khẩu mới' :
              authMode === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}
          </button>}
        </form>
        {!recovery && <div inert={submitting}><GoogleSignIn onCredential={(credential) => void signIn(credential)} /></div>}
        <p className="auth-switch">{!recovery && (authMode === 'login' ? 'Chưa có tài khoản? ' : 'Đã có tài khoản? ')}
          <button type="button" className="auth-text-button" disabled={submitting} onClick={() => {
            setAuthMode(recovery || authMode === 'register' ? 'login' : 'register');
            setRecovery(null);
            setTouched({ email: false, password: false });
            setPassword('');
            setFeedback(null);
            setResetFeedback('');
          }}>{recovery ? 'Quay lại đăng nhập' : authMode === 'login' ? 'Đăng ký ngay' : 'Đăng nhập'}</button>
        </p>
      </div>
    </section>
  );

  return (
    <>
      <div className="page-hero">
        <div className="container">
          <div className="breadcrumbs">
            <a href="/">Trang chủ</a>
            <span>/</span>
            <span>Tài khoản &amp; Yêu thích</span>
          </div>
          <h1>Tài khoản của bạn</h1>
          <p>Quản lý hồ sơ cá nhân, theo dõi đơn hàng đã đặt, danh sách yêu thích và kho mã giảm giá.</p>
        </div>
      </div>

      <section className="section">
        <div className="container" style={{ display: 'grid', gap: '24px' }}>
          {/* Clean Horizontal Tabs */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            {[
              { id: 'profile', label: user ? `Hồ sơ (${user.fullName})` : 'Đăng nhập / Đăng ký' },
              { id: 'orders', label: `Đơn hàng của tôi (${orders.length})` },
              { id: 'wishlist', label: `Sản phẩm yêu thích (${wishlist.length})` },
              { id: 'settings', label: 'Cài đặt' },
              { id: 'vouchers', label: `Kho mã giảm giá (${vouchers.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                className={tab === item.id ? 'btn btn-primary btn-sm' : 'btn btn-outline btn-sm'}
                onClick={() => setTab(item.id as typeof tab)}
              >
                {item.label}
              </button>
            ))}
          </div>

          {resetFeedback && <p className="surface" role="status" style={{ padding: '14px 18px' }}>{resetFeedback}</p>}
          {feedback ? (
            <div
              role="status"
              style={{
                padding: '12px 16px',
                borderRadius: '12px',
                background: '#e6f4ee',
                border: '1px solid #b7e1ce',
                color: '#1e6b52',
                fontWeight: 600,
              }}
            >
              {feedback}
            </div>
          ) : null}

          {/* TAB 1: PROFILE / LOGIN */}
          {tab === 'profile' ? (
              <div className="surface" style={{ padding: '28px', display: 'grid', gap: '16px', maxWidth: '580px' }}>
                <span className="eyebrow">Thành viên Mây &amp; Len</span>
                <h2 style={{ margin: 0 }}>{user.fullName}</h2>
                <div className="muted">Email: <strong>{user.email}</strong></div>

                <div style={{ display: 'flex', gap: '10px', marginTop: '8px' }}>
                  <a className="btn btn-primary btn-sm" href="/products">
                    Tiếp tục mua sắm
                  </a>
                  <button type="button" className="btn btn-outline btn-sm" onClick={handleLogout}>
                    Đăng xuất
                  </button>
                </div>
              </div>
          ) : null}

          {tab === 'settings' && <div className="surface" style={{ padding: '24px' }}>
            <h2>Cài đặt tài khoản</h2>
            <p>{user?.email}</p>
            <button type="button" className="btn btn-outline" onClick={() => {
              setEmail(user?.email ?? '');
              setFeedback(null);
              setRecovery('request');
            }}>Đặt lại mật khẩu</button>
          </div>}

          {/* TAB 2: ORDER HISTORY */}
          {tab === 'orders' ? (
            <div style={{ display: 'grid', gap: '14px' }}>
              {orders.length === 0 ? (
                <div className="surface" style={{ padding: '28px' }}>
                  <p className="muted" style={{ marginBottom: '12px' }}>
                    {user
                      ? 'Bạn chưa có đơn hàng nào. Khám phá bộ sưu tập len & đồ handmade ngay nhé!'
                      : 'Hãy đăng nhập để xem toàn bộ lịch sử đơn hàng của bạn, hoặc dùng tính năng Tra cứu đơn theo mã.'}
                  </p>
                  <a className="btn btn-primary btn-sm" href="/orders/track">
                    Tra cứu đơn theo mã →
                  </a>
                </div>
              ) : (
                orders.map((order) => (
                  <div
                    key={order.orderCode}
                    className="surface"
                    style={{ padding: '20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}
                  >
                    <div>
                      <strong>{order.orderCode}</strong> • <span className="muted">{order.paymentMethod === 'BANK_TRANSFER' ? 'Chuyển khoản ngân hàng' : order.paymentMethod}</span>
                      <div className="muted" style={{ fontSize: '.86rem' }}>
                        {order.items.length} sản phẩm • Trạng thái: <strong>{order.status}</strong>
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                      <strong className="money" style={{ color: 'var(--coral-dark)', fontSize: '1.05rem' }}>
                        {formatVnd(order.totalVnd)}
                      </strong>
                      <a
                        className="btn btn-outline btn-sm"
                        href={`/orders/track?code=${encodeURIComponent(order.orderCode)}`}
                      >
                        Xem tiến độ
                      </a>
                    </div>
                    {order.bankTransfer && <BankTransferInstructions order={order} />}
                  </div>
                ))
              )}
            </div>
          ) : null}

          {/* TAB 3: REDIS WISHLIST */}
          {tab === 'wishlist' ? (
            wishlist.length === 0 ? (
              <div className="surface" style={{ padding: '28px' }}>
                <p className="muted" style={{ marginBottom: '12px' }}>
                  Danh sách yêu thích hiện đang trống. Bấm nút <strong>Lưu yêu thích</strong> trên trang sản phẩm để lưu lại nhé!
                </p>
                <a className="btn btn-primary btn-sm" href="/products">
                  Khám phá sản phẩm
                </a>
              </div>
            ) : (
              <div className="product-grid">
                {wishlist.map((prod) => (
                  <article key={prod.slug} className="surface" style={{ overflow: 'hidden', display: 'grid' }}>
                    {prod.imageUrl ? (
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        style={{ width: '100%', aspectRatio: '4 / 3', objectFit: 'cover' }}
                      />
                    ) : null}
                    <div style={{ padding: '14px', display: 'grid', gap: '8px' }}>
                      <a href={`/products/${prod.slug}`} style={{ fontWeight: 700 }}>{prod.name}</a>
                      <span className="money" style={{ fontWeight: 800, color: 'var(--coral-dark)' }}>
                        {formatVnd(prod.priceVnd)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => handleRemoveWishlist(prod.slug)}
                      >
                        Bỏ yêu thích
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          ) : null}

          {/* TAB 4: ACTIVE VOUCHERS */}
          {tab === 'vouchers' ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px' }}>
              {vouchers.map((v) => (
                <div
                  key={v.id}
                  className="surface"
                  style={{ padding: '20px', display: 'grid', gap: '8px', borderLeft: '4px solid var(--coral)' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '1.1rem', letterSpacing: '.04em' }}>{v.code}</strong>
                    <span style={{ fontSize: '.78rem', fontWeight: 700, color: 'var(--success)' }}>Đang áp dụng</span>
                  </div>
                  <p className="muted" style={{ fontSize: '.88rem', margin: 0 }}>{v.description}</p>
                  <div style={{ fontSize: '.8rem' }} className="muted">
                    Đơn tối thiểu: <strong className="money">{formatVnd(v.minOrderVnd)}</strong>
                  </div>
                  <a className="btn btn-outline btn-sm" href="/cart" style={{ marginTop: '4px', width: 'fit-content' }}>
                    Dùng ngay tại Giỏ hàng →
                  </a>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
