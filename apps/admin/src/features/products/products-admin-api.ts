import type {
  CreateProductInput,
  PaginatedProducts,
  ProductDetail,
  UpdateProductInput,
} from '@handmade/shared-types';

const DEFAULT_API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://127.0.0.1:4000/api/v1';

export async function listAdminProducts(
  baseUrl: string = DEFAULT_API_BASE,
): Promise<PaginatedProducts> {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/products?limit=48`, {
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`Không thể tải danh sách sản phẩm quản trị (HTTP ${response.status})`);
  }
  return (await response.json()) as PaginatedProducts;
}

export async function createAdminProduct(
  input: CreateProductInput,
  baseUrl: string = DEFAULT_API_BASE,
): Promise<ProductDetail> {
  const response = await fetch(`${baseUrl.replace(/\/$/, '')}/products`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `Tạo sản phẩm thất bại (HTTP ${response.status})`);
  }
  return (await response.json()) as ProductDetail;
}

export async function updateAdminProduct(
  id: string,
  input: UpdateProductInput,
  baseUrl: string = DEFAULT_API_BASE,
): Promise<ProductDetail> {
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/products/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `Cập nhật sản phẩm thất bại (HTTP ${response.status})`);
  }
  return (await response.json()) as ProductDetail;
}

export async function deleteAdminProduct(
  id: string,
  baseUrl: string = DEFAULT_API_BASE,
): Promise<{ deleted: true; id: string }> {
  const response = await fetch(
    `${baseUrl.replace(/\/$/, '')}/products/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
    },
  );
  if (!response.ok) {
    throw new Error(`Xóa sản phẩm thất bại (HTTP ${response.status})`);
  }
  return (await response.json()) as { deleted: true; id: string };
}
