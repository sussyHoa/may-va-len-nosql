'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { formatVnd } from '@handmade/shared-types';

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

interface RedisKeySnapshot {
  key: string;
  ttlSeconds: number;
  group: 'cart' | 'cache' | 'leaderboard' | 'flashsale' | 'other';
}

interface LeaderboardItem {
  rank: number;
  slug: string;
  name: string;
  priceVnd: number;
  score: number;
}

interface GraphNode {
  id: string;
  label: string;
  type: 'Category' | 'Product' | 'User';
  meta?: string;
}

interface GraphEdge {
  source: string;
  target: string;
  type: string;
}

interface CassandraEvent {
  actorId: string;
  dayBucket: string;
  occurredAt: string;
  actionType: string;
  productSlug: string | null;
  searchQuery: string | null;
}

interface LowDyeLotAlert {
  productSlug: string;
  productName: string;
  sku: string;
  color: string;
  dyeLot: string;
  stock: number;
}

interface NosqlLabOverview {
  generatedAt: string;
  redis: {
    totalKeys: number;
    keys: RedisKeySnapshot[];
    leaderboard: LeaderboardItem[];
  };
  neo4j: {
    engine: 'neo4j' | 'mongodb-fallback';
    nodes: GraphNode[];
    edges: GraphEdge[];
  };
  cassandra: {
    engine: 'cassandra' | 'empty';
    totalEvents: number;
    actionCounts: Record<string, number>;
    recentEvents: CassandraEvent[];
  };
  mongodb: {
    totalProducts: number;
    lowDyeLotAlerts: LowDyeLotAlert[];
    categoryBreakdown: Array<{
      categorySlug: string;
      categoryName: string;
      productCount: number;
      totalStock: number;
    }>;
  };
}

function formatTtl(sec: number): string {
  if (sec <= 0) return 'Không TTL';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export default function NosqlLabPage() {
  const [data, setData] = useState<NosqlLabOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [actionFilter, setActionFilter] = useState<string>('');
  const [notice, setNotice] = useState<string | null>(null);

  async function refreshLab() {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/nosql-lab/overview`, { cache: 'no-store' });
      if (res.ok) {
        const json = (await res.json()) as NosqlLabOverview;
        setData(json);
        setElapsedSec(0);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void refreshLab();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleFlushCache() {
    setNotice(null);
    const res = await fetch(`${API_BASE}/nosql-lab/redis/cache`, { method: 'DELETE' });
    if (res.ok) {
      const json = (await res.json()) as { deletedCount: number };
      setNotice(`🧹 Đã xóa ${json.deletedCount} key cache sản phẩm (cache:*) khỏi Redis.`);
      await refreshLab();
    }
  }

  // Compute deterministic radial layout for Neo4j graph SVG
  const graphLayout = useMemo(() => {
    if (!data) return { positions: new Map<string, { x: number; y: number }>(), nodes: [], edges: [] };
    const nodes = data.neo4j.nodes.slice(0, 28);
    const nodeIds = new Set(nodes.map((n) => n.id));
    const edges = data.neo4j.edges.filter((e) => nodeIds.has(e.source) && nodeIds.has(e.target));

    const categories = nodes.filter((n) => n.type === 'Category');
    const products = nodes.filter((n) => n.type === 'Product');
    const users = nodes.filter((n) => n.type === 'User');

    const positions = new Map<string, { x: number; y: number }>();
    const cx = 360;
    const cy = 190;

    categories.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, categories.length) - Math.PI / 2;
      positions.set(n.id, { x: cx + Math.cos(angle) * 68, y: cy + Math.sin(angle) * 58 });
    });
    products.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, products.length);
      positions.set(n.id, { x: cx + Math.cos(angle) * 165, y: cy + Math.sin(angle) * 128 });
    });
    users.forEach((n, i) => {
      const angle = (2 * Math.PI * i) / Math.max(1, users.length) + 0.35;
      positions.set(n.id, { x: cx + Math.cos(angle) * 285, y: cy + Math.sin(angle) * 158 });
    });

    return { positions, nodes, edges };
  }, [data]);

  const filteredCassandraEvents = useMemo(() => {
    if (!data) return [];
    return data.cassandra.recentEvents.filter((ev) =>
      actionFilter ? ev.actionType === actionFilter : true,
    );
  }, [data, actionFilter]);

  const maxCatStock = useMemo(() => {
    if (!data) return 1;
    return Math.max(1, ...data.mongodb.categoryBreakdown.map((c) => c.totalStock));
  }, [data]);

  return (
    <div style={{ display: 'grid', gap: '22px' }}>
      <div className="admin-head">
        <div>
          <span className="eyebrow">Polyglot Persistence Command Center</span>
          <h1>🔬 Trung tâm Quan sát &amp; Soi 4 CSDL NoSQL Trực Tiếp</h1>
          <p>
            Giám sát trực tiếp dữ liệu sống từ <strong>MongoDB</strong>, <strong>Redis (TTL)</strong>,{' '}
            <strong>Apache Cassandra</strong> và <strong>Neo4j Graph</strong> trên cùng một bảng điều khiển.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-outline" onClick={handleFlushCache}>
            🧹 Xóa Cache Redis
          </button>
          <button type="button" className="btn btn-primary" onClick={refreshLab} disabled={loading}>
            {loading ? 'Đang tải...' : '↻ Làm mới dữ liệu 4 CSDL'}
          </button>
        </div>
      </div>

      {notice ? (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            borderRadius: '14px',
            background: '#ecfdf5',
            border: '1px solid #6ee7b7',
            color: '#065f46',
            fontWeight: 600,
          }}
        >
          {notice}
        </div>
      ) : null}

      {!data ? (
        <div className="admin-card" style={{ padding: '24px' }}>
          Đang kết nối tới cụm 4 cơ sở dữ liệu NoSQL...
        </div>
      ) : (
        <>
          {/* 1. NEO4J INTERACTIVE GRAPH VISUALIZER */}
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>🕸️ Neo4j — Đồ thị Quan hệ Tương tác ({graphLayout.nodes.length} nút • {graphLayout.edges.length} cạnh)</h2>
                <span className="muted" style={{ fontSize: '.84rem' }}>
                  Engine: <strong>{data.neo4j.engine}</strong> • Bấm vào bất kỳ nút nào để soi chi tiết quan hệ
                </span>
              </div>
              <div style={{ display: 'flex', gap: '10px', fontSize: '.8rem', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#f59e0b' }} /> Category
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#ec6847' }} /> Product
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: '#1b365d' }} /> User
                </span>
              </div>
            </div>

            <div style={{ padding: '0 20px 20px', display: 'grid', gap: '14px' }}>
              <div
                style={{
                  borderRadius: '16px',
                  border: '1px solid var(--line)',
                  background: 'radial-gradient(circle at center, #fffdf9 0%, #f8fafc 100%)',
                  overflow: 'hidden',
                }}
              >
                <svg viewBox="0 0 720 380" style={{ width: '100%', height: '360px', display: 'block' }}>
                  {graphLayout.edges.map((edge, idx) => {
                    const p1 = graphLayout.positions.get(edge.source);
                    const p2 = graphLayout.positions.get(edge.target);
                    if (!p1 || !p2) return null;
                    const strokeColor =
                      edge.type === 'PURCHASED'
                        ? '#16a34a'
                        : edge.type === 'VIEWED'
                          ? '#2563eb'
                          : edge.type === 'SIMILAR_TO'
                            ? '#ea580c'
                            : '#cbd5e1';
                    return (
                      <line
                        key={`${edge.source}-${edge.target}-${idx}`}
                        x1={p1.x}
                        y1={p1.y}
                        x2={p2.x}
                        y2={p2.y}
                        stroke={strokeColor}
                        strokeWidth={edge.type === 'BELONGS_TO' ? 1.2 : 2}
                        strokeOpacity={edge.type === 'BELONGS_TO' ? 0.55 : 0.85}
                      />
                    );
                  })}

                  {graphLayout.nodes.map((node) => {
                    const pos = graphLayout.positions.get(node.id);
                    if (!pos) return null;
                    const fill =
                      node.type === 'Category'
                        ? '#f59e0b'
                        : node.type === 'User'
                          ? '#1b365d'
                          : '#ec6847';
                    const radius = node.type === 'Category' ? 18 : node.type === 'User' ? 14 : 11;
                    const isSelected = selectedNode?.id === node.id;
                    return (
                      <g
                        key={node.id}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setSelectedNode(node)}
                      >
                        <circle
                          cx={pos.x}
                          cy={pos.y}
                          r={isSelected ? radius + 4 : radius}
                          fill={fill}
                          stroke={isSelected ? '#000' : '#fff'}
                          strokeWidth={isSelected ? 3 : 2}
                        />
                        <text
                          x={pos.x}
                          y={pos.y + radius + 12}
                          textAnchor="middle"
                          fontSize="9.5"
                          fontWeight={node.type === 'Category' ? '700' : '500'}
                          fill="#1f2937"
                        >
                          {node.label.length > 18 ? `${node.label.slice(0, 17)}…` : node.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {selectedNode ? (
                <div
                  style={{
                    padding: '12px 16px',
                    borderRadius: '12px',
                    background: '#f0f5ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '10px',
                  }}
                >
                  <div>
                    <strong>Nút đang chọn:</strong> [{selectedNode.type}] <strong>{selectedNode.label}</strong>{' '}
                    <span className="muted">({selectedNode.id})</span>
                  </div>
                  <span className="status done">
                    {graphLayout.edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id).length}{' '}
                    liên kết trực tiếp
                  </span>
                </div>
              ) : null}
            </div>
          </section>

          {/* 2. REDIS LIVE KEYS & TTL + LEADERBOARD */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '20px' }}>
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>⚡ Redis — Key Sống &amp; TTL Đếm Ngược ({data.redis.totalKeys})</h2>
              </div>
              <div className="table-wrap" style={{ maxHeight: '320px', overflowY: 'auto' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Nhóm</th>
                      <th>Redis Key</th>
                      <th>TTL còn lại</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.redis.keys.map((item) => {
                      const liveTtl = item.ttlSeconds > 0 ? Math.max(0, item.ttlSeconds - elapsedSec) : 0;
                      return (
                        <tr key={item.key}>
                          <td>
                            <span className="status done">{item.group}</span>
                          </td>
                          <td>
                            <code style={{ fontSize: '.82rem' }}>{item.key}</code>
                          </td>
                          <td style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                            {formatTtl(liveTtl)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* 3. MONGODB CATEGORY STOCK CHART & LOW DYE-LOT ALERT */}
            <section className="admin-card">
              <div className="admin-card-head">
                <h2>🍃 MongoDB — Phân bổ Kho &amp; Cảnh báo Hết Lô Nhuộm</h2>
              </div>
              <div style={{ padding: '0 20px 20px', display: 'grid', gap: '16px' }}>
                <div style={{ display: 'grid', gap: '10px' }}>
                  {data.mongodb.categoryBreakdown.map((cat) => (
                    <div key={cat.categorySlug} style={{ display: 'grid', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '.88rem' }}>
                        <strong>{cat.categoryName} ({cat.productCount} SP)</strong>
                        <span>{cat.totalStock} sản phẩm tồn</span>
                      </div>
                      <div style={{ height: '10px', borderRadius: '999px', background: '#e5e7eb', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${Math.round((cat.totalStock / maxCatStock) * 100)}%`,
                            height: '100%',
                            background: 'linear-gradient(90deg, #1b365d, #ec6847)',
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div>
                  <strong style={{ display: 'block', marginBottom: '8px', color: '#b91c1c' }}>
                    ⚠️ Cảnh báo biến thể sắp hết Lô nhuộm (tồn ≤ 20):
                  </strong>
                  <div style={{ display: 'grid', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
                    {data.mongodb.lowDyeLotAlerts.slice(0, 6).map((al) => (
                      <div
                        key={al.sku}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          padding: '8px 10px',
                          borderRadius: '10px',
                          background: '#fef2f2',
                          border: '1px solid #fecaca',
                          fontSize: '.84rem',
                        }}
                      >
                        <span>
                          <strong>{al.productName}</strong> — {al.color} (<code>{al.dyeLot}</code>)
                        </span>
                        <span className="status pending">Còn {al.stock}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* 4. APACHE CASSANDRA LIVE ACTIVITY STREAM */}
          <section className="admin-card">
            <div className="admin-card-head">
              <div>
                <h2>⏱️ Apache Cassandra — Dòng Sự kiện Chuỗi Thời gian ({data.cassandra.totalEvents})</h2>
                <span className="muted" style={{ fontSize: '.84rem' }}>
                  Bảng <code>handmade_activity.hoat_dong_nguoi_dung_theo_ngay</code> • Partition Key: <code>(actor_id, day_bucket)</code>
                </span>
              </div>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                {['', 'VIEW', 'SEARCH', 'ADD_TO_CART', 'ORDER'].map((act) => (
                  <button
                    key={act || 'ALL'}
                    type="button"
                    className={actionFilter === act ? 'btn btn-primary' : 'mini-btn'}
                    onClick={() => setActionFilter(act)}
                  >
                    {act || 'Tất cả'} ({act ? data.cassandra.actionCounts[act] ?? 0 : data.cassandra.totalEvents})
                  </button>
                ))}
              </div>
            </div>
            <div className="table-wrap" style={{ maxHeight: '300px', overflowY: 'auto' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Thời gian (Clustering Key)</th>
                    <th>Actor (Partition)</th>
                    <th>Ngày (Partition)</th>
                    <th>Hành động</th>
                    <th>Sản phẩm / Từ khóa</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCassandraEvents.length === 0 ? (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center' }} className="muted">
                        Chưa có sự kiện nào khớp bộ lọc. Hãy thao tác trên Web khách hàng rồi bấm Làm mới!
                      </td>
                    </tr>
                  ) : (
                    filteredCassandraEvents.map((ev, idx) => (
                      <tr key={`${ev.actorId}-${ev.occurredAt}-${idx}`}>
                        <td style={{ fontVariantNumeric: 'tabular-nums', fontSize: '.84rem' }}>
                          {new Date(ev.occurredAt).toLocaleString('vi-VN')}
                        </td>
                        <td><code>{ev.actorId}</code></td>
                        <td><code>{ev.dayBucket}</code></td>
                        <td><span className="status done">{ev.actionType}</span></td>
                        <td>{ev.productSlug ?? ev.searchQuery ?? '—'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Top Redis ZSET Leaderboard summary */}
          <section className="admin-card">
            <div className="admin-card-head">
              <h2>🔥 Redis Sorted Set (ZSET) — Bảng xếp hạng sản phẩm hot</h2>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px', padding: '0 20px 20px' }}>
              {data.redis.leaderboard.map((item) => (
                <div
                  key={item.slug}
                  style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    border: '1px solid var(--line)',
                    display: 'grid',
                    gap: '4px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <strong>#{item.rank} {item.name}</strong>
                    <span className="status done">{item.score} đ</span>
                  </div>
                  <span className="muted" style={{ fontSize: '.82rem' }}>{formatVnd(item.priceVnd)}</span>
                </div>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
