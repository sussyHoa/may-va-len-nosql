import React from 'react';
import type { CategorySummary, ProductSummary } from '@handmade/shared-types';
import { CatalogEmptyState } from '@/features/catalog/catalog-empty-state';
import { fetchCategories, fetchProducts } from '@/features/catalog/catalog-api';
import { ProductCard } from '@/features/catalog/product-card';
import { FlashSaleLeaderboard } from '@/features/studio/flash-sale-leaderboard';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let featuredProducts: ProductSummary[] = [];
  let categories: CategorySummary[] = [];
  let loadError: string | null = null;

  try {
    const [productsRes, catsRes] = await Promise.all([
      fetchProducts({ featured: true, limit: 4, sort: 'popular' }),
      fetchCategories(),
    ]);
    featuredProducts = productsRes.items;
    categories = catsRes;
  } catch (error) {
    loadError = (error as Error).message;
  }

  return (
    <>
      <div className="hero">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Len mềm • Ý tưởng xinh</span>
            <h1>
              Chạm vào điều <span className="scribble">dịu dàng</span> mỗi ngày.
            </h1>
            <p>
              Len sợi tuyển chọn, bộ kit dễ bắt đầu và những món handmade được làm chậm rãi — dành
              cho mọi tâm hồn yêu sự sáng tạo.
            </p>
            <div className="hero-actions">
              <a className="btn btn-primary" href="/products">
                Khám phá bộ sưu tập
              </a>
              <a className="btn btn-outline" href="/studio">
                🎨 Xưởng phối len tự động
              </a>
            </div>
          </div>
          <div className="hero-art" aria-label="Minh họa cuộn len và kim đan">
            <div className="art-blob" />
            <div className="art-card">
              <svg
                className="big-yarn"
                viewBox="0 0 520 440"
                role="img"
                aria-label="Cuộn len màu san hô"
              >
                <path
                  d="M332 352c72-36 104-109 78-180-27-73-103-114-183-99-81 15-139 90-126 169 12 77 87 136 165 126 18-2 43-8 66-16Z"
                  fill="#fff4e9"
                />
                <path
                  d="M130 217c21-93 114-145 198-103 80 40 100 145 41 211-57 64-164 57-213-11-22-31-35-63-26-97Z"
                  fill="#ec6847"
                />
              </svg>
            </div>
          </div>
        </div>
      </div>

      <div className="trust-strip">
        <div className="container trust-grid">
          <div className="trust-item">
            <span className="trust-icon">🚚</span>
            <div>
              <strong>Giao nhanh toàn quốc</strong>
              <span>Nhận hàng từ 2–4 ngày</span>
            </div>
          </div>
          <div className="trust-item">
            <span className="trust-icon">🌿</span>
            <div>
              <strong>Nguyên liệu an toàn</strong>
              <span>Chọn lọc &amp; kiểm tra kỹ</span>
            </div>
          </div>
          <div className="trust-item">
            <span className="trust-icon">🎨</span>
            <div>
              <strong>Đổi màu trong 7 ngày</strong>
              <span>Yên tâm chọn sắc màu</span>
            </div>
          </div>
          <div className="trust-item">
            <span className="trust-icon">💬</span>
            <div>
              <strong>Hỗ trợ người mới</strong>
              <span>Hướng dẫn tận tâm 1:1</span>
            </div>
          </div>
        </div>
      </div>

      <FlashSaleLeaderboard />

      <section className="section" id="categories">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Tìm theo cảm hứng</span>
              <h2>Mỗi sở thích, một góc nhỏ.</h2>
            </div>
            <p>Chọn nguyên liệu, dụng cụ hoặc một món quà đã được đôi tay khéo léo hoàn thiện.</p>
          </div>
          <div className="category-grid">
            {categories.map((category) => (
              <a
                key={category.slug}
                href={`/products?category=${category.slug}`}
                className={`category-card accent-${category.accentToken}`}
              >
                <h3>{category.name}</h3>
                <p>{category.description}</p>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="section products-section">
        <div className="container">
          <div className="section-head">
            <div>
              <span className="eyebrow">Được yêu thích</span>
              <h2>Những món đang được săn đón.</h2>
            </div>
            <a className="btn btn-outline" href="/products">
              Xem tất cả sản phẩm
            </a>
          </div>
          {loadError ? (
            <CatalogEmptyState
              title="Đang kết nối kho dữ liệu sản phẩm"
              description={`Không thể tải danh mục từ API (${loadError}). Hãy kiểm tra dịch vụ NestJS API và MongoDB.`}
            />
          ) : featuredProducts.length === 0 ? (
            <CatalogEmptyState />
          ) : (
            <div className="product-grid">
              {featuredProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
