import type { Metadata } from 'next';
import React from 'react';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mây & Len — Chạm vào điều dịu dàng',
  description: 'Cửa hàng len sợi, bộ kit DIY và sản phẩm thủ công đầy sắc màu từ Đà Lạt.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <a className="skip-link" href="#main-content">
          Bỏ qua đến nội dung chính
        </a>
        <div className="announcement">
          <span>
            Miễn phí vận chuyển đơn từ <strong>499.000đ</strong>
          </span>
          <span className="desktop-only">•</span>
          <span className="desktop-only">Đổi màu miễn phí trong 7 ngày</span>
        </div>
        <header className="site-header">
          <div className="container nav">
            <a className="logo" href="/" aria-label="Mây và Len - Trang chủ">
              <span className="logo-mark">
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M4 13c0-4 3.3-7 7.4-7 3.7 0 6.6 2.3 7.5 5.5.8 2.8-.2 5.6-2.5 7.2-2.5 1.7-6.4 1.8-9 .2C5.2 17.6 4 15.6 4 13Z" />
                  <path d="M7 9c2.8 1.7 5.6 4.4 7.7 8M5.2 12.2c4.6.3 8.6 1.7 11.8 4.2M9.6 6.4c-.2 3.8.7 7.8 2.8 12" />
                </svg>
              </span>
              <span>Mây &amp; Len</span>
            </a>
            <nav className="nav-links" aria-label="Điều hướng chính">
              <a className="nav-link" href="/">
                Trang chủ
              </a>
              <a className="nav-link" href="/products">
                Sản phẩm
              </a>
              <a className="nav-link" href="/studio">
                🎨 Xưởng phối len
              </a>
              <a className="nav-link" href="/#flash-sale">
                ⚡ Flash Sale
              </a>
              <a className="nav-link" href="/#story">
                Chuyện nhà Mây
              </a>
            </nav>
            <div className="nav-actions">
              <a className="btn btn-outline" href="/products">
                Khám phá kho len
              </a>
              <a className="btn btn-primary" href="/cart">
                Giỏ hàng &amp; Đơn hàng
              </a>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1}>
          {children}
        </main>

        <footer className="site-footer">
          <div className="container">
            <div className="footer-grid">
              <div className="footer-brand">
                <a className="logo" href="/">
                  <span className="logo-mark">🧶</span>
                  <span>Mây &amp; Len</span>
                </a>
                <p>
                  Len mềm, ý tưởng xinh và những món đồ thủ công được gửi đi bằng tất cả sự dịu
                  dàng.
                </p>
              </div>
              <div className="footer-col">
                <h3>Mua sắm</h3>
                <a href="/products?category=len-soi">Len sợi</a>
                <a href="/products?category=bo-kit-diy">Bộ kit DIY</a>
                <a href="/products?category=handmade">Đồ handmade</a>
                <a href="/products?category=dung-cu">Dụng cụ</a>
              </div>
              <div className="footer-col">
                <h3>Hỗ trợ</h3>
                <a href="/products">Hướng dẫn chọn len</a>
                <a href="/products">Đổi màu trong 7 ngày</a>
              </div>
              <div className="footer-col">
                <h3>Ghé tiệm</h3>
                <a href="/products">24 Trần Phú, Đà Lạt</a>
                <a href="mailto:hello@mayvalen.vn">hello@mayvalen.vn</a>
              </div>
            </div>
            <div className="footer-bottom">
              <span>© 2026 Mây &amp; Len. Thiết kế bằng nhiều yêu thương.</span>
              <span>MongoDB • Redis • Cassandra • Neo4j</span>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
