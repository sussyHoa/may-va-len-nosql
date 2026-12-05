import type { Metadata } from 'next';
import { Be_Vietnam_Pro, Plus_Jakarta_Sans } from 'next/font/google';
import React from 'react';
import './globals.css';

const bodyFont = Be_Vietnam_Pro({
  subsets: ['latin', 'vietnamese'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
  display: 'swap',
});

const headingFont = Plus_Jakarta_Sans({
  subsets: ['latin', 'vietnamese'],
  weight: ['600', '700', '800'],
  variable: '--font-heading',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Mây Admin — Bảng điều phối Handmade NoSQL',
  description: 'Quản trị danh mục sản phẩm, tồn kho, xưởng chế tác và giám sát 4 CSDL NoSQL.',
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={`${bodyFont.variable} ${headingFont.variable}`}>
      <body>
        <div className="admin-shell">
          <aside className="admin-sidebar">
            <a className="logo" href="/nosql-lab">
              <span className="logo-mark" aria-hidden="true">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="12" cy="12" r="9" />
                  <path d="M5.5 9.5c4.5 1 8.5 3.5 11.5 7.5M8.5 4.2c1.5 4.5 2 9.5 1 15.2" />
                </svg>
              </span>
              <span>Mây Admin</span>
            </a>

            <nav className="admin-nav" aria-label="Điều hướng quản trị">
              <a className="admin-link" href="/nosql-lab">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <ellipse cx="12" cy="5" rx="8" ry="3" />
                  <path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6" />
                </svg>
                <span>Trung tâm 4 CSDL</span>
              </a>
              <a className="admin-link" href="/products">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                  <path d="m3.3 7 8.7 5 8.7-5M12 22V12" />
                </svg>
                <span>Sản phẩm &amp; Kho</span>
              </a>
              <a className="admin-link" href="/orders">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="3" y="4" width="6" height="16" rx="1.5" />
                  <rect x="10.5" y="4" width="5" height="11" rx="1.5" />
                  <rect x="17" y="4" width="4" height="14" rx="1.5" />
                </svg>
                <span>Đơn hàng &amp; Kanban</span>
              </a>
            </nav>

            <div className="admin-sidebar-footer">
              <a
                className="admin-link"
                href="https://may-va-len-web.vercel.app"
                target="_blank"
                rel="noreferrer"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3" />
                </svg>
                <span>Mở Website Khách hàng</span>
              </a>
            </div>
          </aside>
          <main className="admin-main">{children}</main>
        </div>
      </body>
    </html>
  );
}
