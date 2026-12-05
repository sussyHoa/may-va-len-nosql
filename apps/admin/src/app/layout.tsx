import type { Metadata } from 'next';
import React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mây Admin — Quản trị hệ thống Handmade NoSQL',
  description: 'Trang quản trị danh mục sản phẩm, tồn kho và đơn hàng Mây & Len.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <div className="admin-shell">
          <aside className="admin-sidebar">
            <a className="logo" href="/products">
              <span className="logo-mark">🧶</span>
              <span>Mây Admin</span>
            </a>
            <nav className="admin-nav" aria-label="Điều hướng quản trị">
              <a className="admin-link" href="/nosql-lab">
                🔬 Trung tâm 4 CSDL NoSQL
              </a>
              <a className="admin-link" href="/products">
                Sản phẩm &amp; Tồn kho
              </a>
              <a className="admin-link" href="/orders">
                Đơn hàng &amp; Kanban Xưởng
              </a>
            </nav>
          </aside>
          <main className="admin-main">{children}</main>
        </div>
      </body>
    </html>
  );
}
