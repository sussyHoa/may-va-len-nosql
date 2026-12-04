'use client';

import React, { useEffect, useState } from 'react';
import {
  CreateProductInputSchema,
  type CreateProductInput,
  type ProductSummary,
  type VisualTheme,
} from '@handmade/shared-types';

const CATEGORY_LABELS: Record<string, string> = {
  'len-soi': 'Len sợi',
  'bo-kit-diy': 'Bộ kit DIY',
  handmade: 'Handmade',
  'dung-cu': 'Dụng cụ',
};

export interface ProductFormProps {
  initialProduct?: ProductSummary | null;
  onSubmit: (payload: CreateProductInput) => void | Promise<void>;
  onCancel?: () => void;
}

export function ProductForm({ initialProduct, onSubmit, onCancel }: ProductFormProps) {
  const [code, setCode] = useState(initialProduct?.code ?? '');
  const [slug, setSlug] = useState(initialProduct?.slug ?? '');
  const [name, setName] = useState(initialProduct?.name ?? '');
  const [categorySlug, setCategorySlug] = useState(initialProduct?.categorySlug ?? 'len-soi');
  const [priceVndInput, setPriceVndInput] = useState(
    initialProduct ? String(initialProduct.priceVnd) : '',
  );
  const [stockInput, setStockInput] = useState(initialProduct ? String(initialProduct.stock) : '');
  const [visualTheme, setVisualTheme] = useState<VisualTheme>(
    initialProduct?.visualTheme ?? 'coral',
  );
  const [variantColor, setVariantColor] = useState('Cam san hô');
  const [variantWeightOrSize, setVariantWeightOrSize] = useState('125g');
  const [variantStockInput, setVariantStockInput] = useState(
    initialProduct ? String(initialProduct.stock) : '24',
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setCode(initialProduct?.code ?? '');
    setSlug(initialProduct?.slug ?? '');
    setName(initialProduct?.name ?? '');
    setCategorySlug(initialProduct?.categorySlug ?? 'len-soi');
    setPriceVndInput(initialProduct ? String(initialProduct.priceVnd) : '');
    setStockInput(initialProduct ? String(initialProduct.stock) : '');
    setVisualTheme(initialProduct?.visualTheme ?? 'coral');
    setVariantStockInput(initialProduct ? String(initialProduct.stock) : '24');
    setErrorMessage(null);
  }, [initialProduct]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);

    const priceVnd = priceVndInput.trim() === '' ? Number.NaN : Number(priceVndInput);
    const stock = stockInput.trim() === '' ? Number.NaN : Number(stockInput);
    const variantStock =
      variantStockInput.trim() === '' ? Number.NaN : Number(variantStockInput);

    const candidate = {
      code: code.trim(),
      slug: slug.trim(),
      name: name.trim(),
      categorySlug,
      categoryName: CATEGORY_LABELS[categorySlug] ?? 'Len sợi',
      priceVnd,
      stock,
      status: 'active' as const,
      visualTheme,
      featured: initialProduct?.featured ?? false,
      ratingAverage: initialProduct?.ratingAverage ?? 4.9,
      ratingCount: initialProduct?.ratingCount ?? 0,
      shortDescription: 'Sản phẩm thủ công tuyển chọn tại Mây & Len.',
      descriptionTitle: name.trim(),
      descriptionParagraphs: ['Nguyên liệu an toàn, kiểm định kỹ trước khi đóng gói.'],
      recommendedUses: [],
      careInstructions: [],
      benefits: [],
      specifications: [{ label: 'Mã sản phẩm', value: code.trim() }],
      variants: [
        {
          sku: `${code.trim() || 'SKU'}-V1`,
          color: variantColor.trim() || 'Mặc định',
          weightOrSize: variantWeightOrSize.trim() || 'Tiêu chuẩn',
          priceVnd: Number.isNaN(priceVnd) ? 0 : priceVnd,
          stock: Number.isNaN(variantStock) ? 0 : variantStock,
        },
      ],
    };

    const parsed = CreateProductInputSchema.safeParse(candidate);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      setErrorMessage(firstIssue?.message ?? 'Dữ liệu sản phẩm không hợp lệ');
      return;
    }

    await onSubmit(parsed.data);
  }

  return (
    <form className="admin-card" onSubmit={handleSubmit} noValidate>
      <div className="admin-card-head">
        <h2>{initialProduct ? `Chỉnh sửa: ${initialProduct.name}` : 'Thêm sản phẩm mới'}</h2>
        {onCancel ? (
          <button type="button" className="mini-btn" onClick={onCancel}>
            Đóng
          </button>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          style={{
            marginBottom: '16px',
            padding: '12px 14px',
            borderRadius: '12px',
            background: '#ffe4e4',
            color: 'var(--danger)',
            fontWeight: 700,
            fontSize: '.86rem',
          }}
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="form-grid">
        <div className="field">
          <label htmlFor="admin-product-code">Mã sản phẩm</label>
          <input
            id="admin-product-code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="LEN-001"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-product-slug">Slug</label>
          <input
            id="admin-product-slug"
            value={slug}
            onChange={(e) => setSlug(e.target.value)}
            placeholder="len-milk-cotton-125g"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-product-name">Tên sản phẩm</label>
          <input
            id="admin-product-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Len Milk Cotton 125g"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-product-category">Danh mục</label>
          <select
            id="admin-product-category"
            value={categorySlug}
            onChange={(e) => setCategorySlug(e.target.value)}
          >
            <option value="len-soi">Len sợi</option>
            <option value="bo-kit-diy">Bộ kit DIY</option>
            <option value="handmade">Handmade</option>
            <option value="dung-cu">Dụng cụ</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="admin-product-price">Giá bán (VND)</label>
          <input
            id="admin-product-price"
            type="number"
            step="1000"
            value={priceVndInput}
            onChange={(e) => setPriceVndInput(e.target.value)}
            placeholder="68000"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-product-stock">Tồn kho tổng</label>
          <input
            id="admin-product-stock"
            type="number"
            value={stockInput}
            onChange={(e) => setStockInput(e.target.value)}
            placeholder="124"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-variant-color">Màu biến thể</label>
          <input
            id="admin-variant-color"
            value={variantColor}
            onChange={(e) => setVariantColor(e.target.value)}
            placeholder="Cam san hô"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-variant-size">Trọng lượng / Kích cỡ</label>
          <input
            id="admin-variant-size"
            value={variantWeightOrSize}
            onChange={(e) => setVariantWeightOrSize(e.target.value)}
            placeholder="125g"
          />
        </div>
        <div className="field">
          <label htmlFor="admin-variant-stock">Tồn kho biến thể</label>
          <input
            id="admin-variant-stock"
            type="number"
            value={variantStockInput}
            onChange={(e) => setVariantStockInput(e.target.value)}
            placeholder="24"
          />
        </div>
      </div>

      <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
        <button type="submit" className="btn btn-primary">
          {initialProduct ? 'Cập nhật sản phẩm' : 'Lưu sản phẩm'}
        </button>
      </div>
    </form>
  );
}
