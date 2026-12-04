import React from 'react';
import type { CategorySummary, ProductSort, ProductSummary } from '@handmade/shared-types';
import { CatalogEmptyState } from '@/features/catalog/catalog-empty-state';
import { fetchCategories, fetchProducts } from '@/features/catalog/catalog-api';
import { ProductGrid } from '@/features/catalog/product-grid';

export const dynamic = 'force-dynamic';

export interface ProductsPageProps {
  searchParams?: Promise<{
    category?: string;
    search?: string;
    sort?: ProductSort;
  }>;
}

export default async function ProductsPage({ searchParams }: ProductsPageProps) {
  const resolvedParams = (await searchParams) ?? {};
  let products: ProductSummary[] = [];
  let categories: CategorySummary[] = [];
  let loadError: string | null = null;

  try {
    const [productsRes, catsRes] = await Promise.all([
      fetchProducts({ limit: 48 }),
      fetchCategories(),
    ]);
    products = productsRes.items;
    categories = catsRes;
  } catch (error) {
    loadError = (error as Error).message;
  }

  return (
    <>
      <div className="page-hero">
        <div className="container">
          <div className="breadcrumbs">
            <a href="/">Trang chủ</a>
            <span>/</span>
            <span>Sản phẩm</span>
          </div>
          <h1>Góc nguyên liệu xinh</h1>
          <p>Chọn sắc màu khiến bạn rung động và bắt đầu dự án thủ công tiếp theo.</p>
        </div>
      </div>

      {loadError ? (
        <div className="container section">
          <CatalogEmptyState
            title="Không thể tải danh sách sản phẩm"
            description={`API hiện chưa phản hồi (${loadError}).`}
          />
        </div>
      ) : (
        <ProductGrid
          products={products}
          categories={categories}
          initialCategory={resolvedParams.category}
          initialSearch={resolvedParams.search}
          initialSort={resolvedParams.sort ?? 'popular'}
        />
      )}
    </>
  );
}
