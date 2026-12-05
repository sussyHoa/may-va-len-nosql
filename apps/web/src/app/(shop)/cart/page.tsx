import React from 'react';
import { CustomerCommerceHub } from '@/features/commerce/customer-commerce-hub';
import { VoucherBar } from '@/features/commerce/voucher-bar';

export default function CartPage() {
  return (
    <>
      <VoucherBar />
      <CustomerCommerceHub />
    </>
  );
}
