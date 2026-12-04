'use client';

import React, { useState } from 'react';
import {
  formatVnd,
  type CraftingAssignment,
  type OrderAnalyticsResponse,
  type OrderDetail,
  type OrderStatus,
  type ReviewSummary,
  type UserProfile,
} from '@handmade/shared-types';

export interface AdminOrdersManagerProps {
  orders: OrderDetail[];
  reviews?: ReviewSummary[];
  users?: UserProfile[];
  analytics?: OrderAnalyticsResponse | null;
  onUpdateOrderStatus: (
    orderCode: string,
    nextStatus: OrderStatus,
    extra?: { note?: string; craftingAssignedTo?: CraftingAssignment },
  ) => Promise<void> | void;
  onReplyReview?: (reviewId: string, replyText: string) => Promise<void> | void;
  onSyncRatings?: () => Promise<void> | void;
}

export function AdminOrdersManager({
  orders,
  reviews = [],
  users = [],
  analytics = null,
  onUpdateOrderStatus,
  onReplyReview,
  onSyncRatings,
}: AdminOrdersManagerProps) {
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const visibleOrders = orders.filter((order) =>
    statusFilter ? order.status === statusFilter : true,
  );

  return (
    <div style={{ display: 'grid', gap: '24px' }}>
      <section className="admin-card">
        <div className="admin-card-head">
          <h2>Quản lý đơn hàng COD ({visibleOrders.length})</h2>
          <select
            className="admin-search"
            aria-label="Lọc trạng thái đơn hàng"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{ width: '210px' }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING">PENDING (Chờ xác nhận)</option>
            <option value="CONFIRMED">CONFIRMED (Đã xác nhận)</option>
            <option value="CRAFTING">CRAFTING (Thợ đang móc)</option>
            <option value="PACKAGING">PACKAGING (QC &amp; Đóng gói)</option>
            <option value="SHIPPING">SHIPPING (Đang giao)</option>
            <option value="COMPLETED">COMPLETED (Hoàn thành)</option>
            <option value="CANCELLED">CANCELLED (Đã hủy)</option>
          </select>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Mã đơn</th>
                <th>Khách hàng</th>
                <th>Tổng tiền</th>
                <th>Thanh toán</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleOrders.map((order) => (
                <tr key={order.orderCode}>
                  <td>
                    <strong>{order.orderCode}</strong>
                  </td>
                  <td>
                    {order.shippingAddress.recipientName} • {order.shippingAddress.city}
                  </td>
                  <td className="money">{formatVnd(order.totalVnd)}</td>
                  <td>{order.paymentMethod}</td>
                  <td>
                    <span
                      className={`status ${
                        order.status === 'PENDING' ? 'pending' : 'done'
                      }`}
                    >
                      {order.status}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      {order.status === 'PENDING' ? (
                        <>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => onUpdateOrderStatus(order.orderCode, 'CONFIRMED')}
                          >
                            Xác nhận đơn
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => onUpdateOrderStatus(order.orderCode, 'CANCELLED')}
                          >
                            Hủy &amp; Hoàn kho
                          </button>
                        </>
                      ) : null}
                      {order.status === 'CONFIRMED' ? (
                        <>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() =>
                              onUpdateOrderStatus(order.orderCode, 'CRAFTING', {
                                note: 'Đã gán thợ thủ công bắt đầu móc',
                                craftingAssignedTo: {
                                  artisanId: 'art_04',
                                  artisanName: 'Vũ Lan Anh (Xưởng Đà Lạt)',
                                },
                              })
                            }
                          >
                            Gán thợ móc
                          </button>
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() => onUpdateOrderStatus(order.orderCode, 'COMPLETED')}
                          >
                            Hoàn thành
                          </button>
                        </>
                      ) : null}
                      {order.status === 'CRAFTING' ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            onUpdateOrderStatus(order.orderCode, 'PACKAGING', {
                              note: 'Hoàn tất chế tác, chuyển QC & đóng hộp',
                            })
                          }
                        >
                          Đóng gói (QC)
                        </button>
                      ) : null}
                      {order.status === 'PACKAGING' ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            onUpdateOrderStatus(order.orderCode, 'SHIPPING', {
                              note: 'Đã bàn giao đơn vị vận chuyển',
                            })
                          }
                        >
                          Giao hàng
                        </button>
                      ) : null}
                      {order.status === 'SHIPPING' ? (
                        <button
                          type="button"
                          className="mini-btn"
                          onClick={() =>
                            onUpdateOrderStatus(order.orderCode, 'COMPLETED', {
                              note: 'Giao thành công tới khách hàng',
                            })
                          }
                        >
                          Hoàn thành
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {analytics ? (
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>Báo cáo Aggregation Pipeline (MongoDB Chương 4)</h2>
            {onSyncRatings ? (
              <button type="button" className="mini-btn" onClick={() => void onSyncRatings()}>
                Đồng bộ Rating ($merge)
              </button>
            ) : null}
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
              gap: '16px',
            }}
          >
            <div>
              <h3 style={{ fontSize: '.95rem', marginBottom: '8px' }}>1. Doanh thu &amp; AOV theo tháng</h3>
              {analytics.monthlyRevenue.length === 0 ? (
                <p className="muted">Chưa có dữ liệu doanh thu.</p>
              ) : (
                <ul style={{ paddingLeft: '18px', fontSize: '.86rem' }}>
                  {analytics.monthlyRevenue.map((row) => (
                    <li key={row.month}>
                      <strong>{row.month}</strong>: {formatVnd(row.totalRevenueVnd)} ({row.totalOrders} đơn • AOV{' '}
                      {formatVnd(row.averageOrderValueVnd)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 style={{ fontSize: '.95rem', marginBottom: '8px' }}>2. Top 5 cuộn len bán chạy</h3>
              {analytics.topYarns.length === 0 ? (
                <p className="muted">Chưa có đơn hàng nhóm len.</p>
              ) : (
                <ul style={{ paddingLeft: '18px', fontSize: '.86rem' }}>
                  {analytics.topYarns.map((row) => (
                    <li key={row.sku}>
                      <strong>{row.productName}</strong> ({row.sku}): {row.totalQuantitySold} cuộn •{' '}
                      {formatVnd(row.totalSalesValueVnd)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 style={{ fontSize: '.95rem', marginBottom: '8px' }}>3. Tỷ lệ đơn Custom vs Mua sẵn ($facet)</h3>
              {analytics.customOrderRatio.length === 0 ? (
                <p className="muted">Chưa có dữ liệu phân loại đơn.</p>
              ) : (
                <ul style={{ paddingLeft: '18px', fontSize: '.86rem' }}>
                  {analytics.customOrderRatio.map((row) => (
                    <li key={row.orderType}>
                      <strong>{row.orderType}</strong>: {row.orderCount} đơn ({row.percentageOfOrders}%) •{' '}
                      {formatVnd(row.totalRevenueVnd)}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      ) : null}

      {reviews.length > 0 ? (
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>Quản lý đánh giá sản phẩm ({reviews.length})</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Khách hàng</th>
                  <th>Sản phẩm</th>
                  <th>Số sao</th>
                  <th>Nội dung</th>
                  <th>Phản hồi của tiệm</th>
                </tr>
              </thead>
              <tbody>
                {reviews.map((review) => (
                  <tr key={review.id}>
                    <td>
                      <strong>{review.authorName}</strong>
                    </td>
                    <td>{review.productName}</td>
                    <td>{'★'.repeat(review.rating)}</td>
                    <td>{review.comment}</td>
                    <td>
                      {review.reply ? (
                        <span>{review.reply}</span>
                      ) : onReplyReview ? (
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <input
                            aria-label={`Phản hồi đánh giá ${review.id}`}
                            placeholder="Cảm ơn bạn..."
                            value={replyDrafts[review.id] ?? ''}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [review.id]: e.target.value,
                              }))
                            }
                            style={{ padding: '4px 8px', borderRadius: '8px', border: '1px solid var(--line)' }}
                          />
                          <button
                            type="button"
                            className="mini-btn"
                            onClick={() =>
                              onReplyReview(review.id, replyDrafts[review.id] ?? 'Cảm ơn bạn!')
                            }
                          >
                            Gửi
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {users.length > 0 ? (
        <section className="admin-card">
          <div className="admin-card-head">
            <h2>Tài khoản người dùng ({users.length})</h2>
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Họ và tên</th>
                  <th>Email</th>
                  <th>Vai trò</th>
                  <th>Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.fullName}</strong>
                    </td>
                    <td>{user.email}</td>
                    <td>{user.role}</td>
                    <td>{user.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
}
