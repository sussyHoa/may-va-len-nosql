import { formatVnd, type OrderDetail } from '@handmade/shared-types';
import React, { useState } from 'react';

export function BankTransferInstructions({ order }: { order: OrderDetail }) {
  const [copyStatus, setCopyStatus] = useState('');
  const details = order.bankTransfer;
  if (!details || order.status !== 'PENDING' || order.paymentStatus === 'PAID') return null;
  return (
    <div className="bank-instructions">
      <h3>Chờ chuyển khoản</h3>
      <dl>
        <dt>Ngân hàng</dt><dd>{details.bank}</dd>
        <dt>Chủ tài khoản</dt><dd>{details.accountName}</dd>
        <dt>Số tài khoản</dt><dd>{details.accountNumber}</dd>
        <dt>Số tiền</dt><dd>{formatVnd(order.totalVnd)}</dd>
        <dt>Nội dung</dt><dd><strong>{order.orderCode}</strong></dd>
      </dl>
      <button className="btn btn-outline btn-sm" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(order.orderCode);
          setCopyStatus('Đã sao chép mã đơn.');
        } catch {
          setCopyStatus('Bạn có thể chọn và sao chép mã đơn ở trên.');
        }
      }}>Sao chép nội dung</button>
      {copyStatus && <small role="status">{copyStatus}</small>}
      <p>Đơn sẽ được xác nhận sau khi cửa hàng đối chiếu giao dịch.</p>
    </div>
  );
}
