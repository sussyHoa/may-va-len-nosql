'use client';

import React, { useEffect, useState } from 'react';
import { formatVnd } from '@handmade/shared-types';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

interface FlashSaleItem {
  slug: string;
  name: string;
  categoryName: string;
  imageUrl?: string;
  originalPriceVnd: number;
  salePriceVnd: number;
  discountPercent: number;
  totalSlots: number;
  remainingSlots: number;
  ttlSeconds: number;
  redisKey: string;
}

interface LeaderboardItem {
  rank: number;
  slug: string;
  name: string;
  categoryName: string;
  priceVnd: number;
  imageUrl?: string;
  score: number;
}

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const h = String(Math.floor(safe / 3600)).padStart(2, '0');
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return `${h}:${m}:${s}`;
}

function getOrCreateGuestSession(): string {
  if (typeof window === 'undefined') return 'guest-flash-demo';
  const existing = window.localStorage.getItem('may_len_guest_session');
  if (existing) return existing;
  const created = `guest-${Math.random().toString(36).slice(2, 10)}`;
  window.localStorage.setItem('may_len_guest_session', created);
  return created;
}

export function FlashSaleLeaderboard() {
  const [deals, setDeals] = useState<FlashSaleItem[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardItem[]>([]);
  const [countdown, setCountdown] = useState<number>(6 * 3600);
  const [claimingSlug, setClaimingSlug] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function loadLiveRedisData() {
    try {
      const [fsRes, lbRes] = await Promise.all([
        fetch(`${API_BASE}/nosql-lab/flash-sale`, { cache: 'no-store' }),
        fetch(`${API_BASE}/nosql-lab/leaderboard?limit=6`, { cache: 'no-store' }),
      ]);
      if (fsRes.ok) {
        const fsJson = (await fsRes.json()) as { items: FlashSaleItem[] };
        setDeals(fsJson.items ?? []);
        if (fsJson.items?.[0]?.ttlSeconds) {
          setCountdown(fsJson.items[0].ttlSeconds);
        }
      }
      if (lbRes.ok) {
        const lbJson = (await lbRes.json()) as { items: LeaderboardItem[] };
        setLeaderboard(lbJson.items ?? []);
      }
    } catch {
      // ignore offline preview
    }
  }

  useEffect(() => {
    void loadLiveRedisData();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleClaimDeal(deal: FlashSaleItem) {
    setClaimingSlug(deal.slug);
    setNotice(null);
    try {
      const claimRes = await fetch(`${API_BASE}/nosql-lab/flash-sale/claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: deal.slug }),
      });
      const claimData = (await claimRes.json()) as {
        remainingSlots?: number;
        message?: string;
      };
      if (!claimRes.ok) {
        setNotice(claimData.message ?? 'Không thể giữ suất Flash Sale.');
        return;
      }

      // Add claimed deal directly to Redis cart
      const sessionId = getOrCreateGuestSession();
      await fetch(`${API_BASE}/carts/items`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-session-id': sessionId,
        },
        body: JSON.stringify({
          productSlug: deal.slug,
          quantity: 1,
        }),
      }).catch(() => undefined);

      setNotice(
        `⚡ Đã săn thành công "${deal.name}" giá ${formatVnd(deal.salePriceVnd)} (Redis atomic DECR còn ${claimData.remainingSlots} suất) và thêm vào giỏ hàng!`,
      );
      await loadLiveRedisData();
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setClaimingSlug(null);
    }
  }

  if (deals.length === 0 && leaderboard.length === 0) {
    return null;
  }

  return (
    <section className="section" id="flash-sale">
      <div className="container" style={{ display: 'grid', gap: '36px' }}>
        {/* Flash Sale Block (Redis Atomic Counter + TTL) */}
        <div
          className="surface"
          style={{
            padding: '28px',
            borderRadius: 'var(--radius-lg)',
            border: '2px solid rgba(236, 104, 71, 0.28)',
            background:
              'linear-gradient(135deg, rgba(255,244,233,0.92) 0%, rgba(255,255,255,0.98) 100%)',
          }}
        >
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '16px',
              marginBottom: '20px',
            }}
          >
            <div>
              <span className="eyebrow">⚡ Redis Atomic DECR • Chống bán vượt suất</span>
              <h2 style={{ margin: '4px 0 0' }}>Flash Sale Khung Giờ Vàng</h2>
            </div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                padding: '10px 18px',
                borderRadius: '999px',
                background: '#1b365d',
                color: '#fff',
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              <span>Kết thúc sau (Redis TTL):</span>
              <span style={{ color: '#ffd166', fontSize: '1.08rem' }}>
                {formatCountdown(countdown)}
              </span>
            </div>
          </div>

          {notice ? (
            <div
              role="status"
              style={{
                marginBottom: '18px',
                padding: '12px 16px',
                borderRadius: '14px',
                background: '#ecfdf5',
                border: '1px solid #6ee7b7',
                color: '#065f46',
                fontWeight: 600,
              }}
            >
              {notice}{' '}
              <a href="/cart" style={{ textDecoration: 'underline', marginLeft: '6px' }}>
                Xem giỏ hàng Redis →
              </a>
            </div>
          ) : null}

          <div className="product-grid">
            {deals.map((deal) => {
              const pct = Math.round((deal.remainingSlots / Math.max(1, deal.totalSlots)) * 100);
              return (
                <article
                  key={deal.slug}
                  className="surface"
                  style={{
                    borderRadius: '18px',
                    overflow: 'hidden',
                    display: 'grid',
                    border: '1px solid var(--line)',
                  }}
                >
                  <div style={{ position: 'relative', height: '165px', background: '#fff4e9' }}>
                    {deal.imageUrl ? (
                      <img
                        src={deal.imageUrl}
                        alt={deal.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      />
                    ) : null}
                    <span
                      style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        padding: '4px 10px',
                        borderRadius: '999px',
                        background: '#dc2626',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '.78rem',
                      }}
                    >
                      -{deal.discountPercent}%
                    </span>
                  </div>
                  <div style={{ padding: '16px', display: 'grid', gap: '8px' }}>
                    <span className="muted" style={{ fontSize: '.76rem' }}>
                      Key: <code>{deal.redisKey}</code>
                    </span>
                    <a href={`/products/${deal.slug}`} style={{ fontWeight: 700, fontSize: '1rem' }}>
                      {deal.name}
                    </a>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
                      <span className="money" style={{ fontWeight: 800, fontSize: '1.08rem', color: '#dc2626' }}>
                        {formatVnd(deal.salePriceVnd)}
                      </span>
                      <span className="muted" style={{ textDecoration: 'line-through', fontSize: '.84rem' }}>
                        {formatVnd(deal.originalPriceVnd)}
                      </span>
                    </div>
                    <div style={{ display: 'grid', gap: '4px' }}>
                      <div
                        style={{
                          height: '8px',
                          borderRadius: '999px',
                          background: '#fee2e2',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #ea580c, #dc2626)',
                          }}
                        />
                      </div>
                      <span className="muted" style={{ fontSize: '.78rem' }}>
                        Còn <strong>{deal.remainingSlots}</strong>/{deal.totalSlots} suất ưu đãi
                      </span>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary"
                      disabled={deal.remainingSlots <= 0 || claimingSlug === deal.slug}
                      onClick={() => handleClaimDeal(deal)}
                      style={{ width: '100%', justifyContent: 'center', marginTop: '4px' }}
                    >
                      {deal.remainingSlots <= 0
                        ? 'Đã hết suất'
                        : claimingSlug === deal.slug
                          ? 'Đang giữ suất...'
                          : '⚡ Săn deal ngay'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Redis ZSET Leaderboard Block */}
        {leaderboard.length > 0 ? (
          <div>
            <div className="section-head">
              <div>
                <span className="eyebrow">🔥 Redis Sorted Set (ZSET • leaderboard:hot_products)</span>
                <h2>Bảng xếp hạng sản phẩm được yêu thích thời gian thực</h2>
              </div>
              <a className="btn btn-outline" href="/studio">
                🎨 Mở Xưởng phối len tự động →
              </a>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                gap: '14px',
              }}
            >
              {leaderboard.map((item) => (
                <a
                  key={item.slug}
                  href={`/products/${item.slug}`}
                  className="surface"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '14px',
                    padding: '14px',
                    borderRadius: '16px',
                    border: '1px solid var(--line)',
                  }}
                >
                  <span
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '50%',
                      display: 'grid',
                      placeItems: 'center',
                      fontWeight: 900,
                      flexShrink: 0,
                      background:
                        item.rank === 1
                          ? '#f59e0b'
                          : item.rank === 2
                            ? '#94a3b8'
                            : item.rank === 3
                              ? '#b45309'
                              : '#e2e8f0',
                      color: item.rank <= 3 ? '#fff' : '#1f2937',
                    }}
                  >
                    #{item.rank}
                  </span>
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: '10px',
                        objectFit: 'cover',
                        flexShrink: 0,
                      }}
                    />
                  ) : null}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div
                      style={{
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.name}
                    </div>
                    <div className="muted" style={{ fontSize: '.82rem' }}>
                      {formatVnd(item.priceVnd)} • <strong>{item.score} điểm hot</strong>
                    </div>
                  </div>
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
