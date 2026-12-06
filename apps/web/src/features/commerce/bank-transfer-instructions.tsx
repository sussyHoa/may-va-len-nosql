import { formatVnd, type OrderDetail } from '@handmade/shared-types';
import React, { useEffect, useState } from 'react';

export function BankTransferInstructions({ order }: { order: OrderDetail }) {
  const [copyStatus, setCopyStatus] = useState('');
  const details = order.bankTransfer;
  const qrPayload = order.status === 'PENDING' && order.paymentStatus !== 'PAID' ? details?.qrPayload : undefined;
  const [qr, setQr] = useState<{ payload: string; image: string }>();

  useEffect(() => {
    if (!qrPayload) return;
    let active = true;
    void import('qrcode')
      .then(({ toDataURL }) => toDataURL(qrPayload, { width: 384, margin: 4, errorCorrectionLevel: 'M' }))
      .then((image) => { if (active) setQr({ payload: qrPayload, image }); })
      .catch(() => { if (active) setQr(undefined); });
    return () => { active = false; };
  }, [qrPayload]);
  if (!details || order.status !== 'PENDING' || order.paymentStatus === 'PAID') return null;
  return (
    <div className="bank-instructions">
      <h3>Chờ chuyển khoản</h3>
      {qr && qr.payload === qrPayload && <div className="bank-qr">
        <img src={qr.image} width={192} height={192} alt="Mã VietQR của tài khoản nhận tiền" />
        <a href={qr.image} download="may-va-len-vietqr.png" className="btn btn-outline btn-sm">Tải mã QR</a>
        <p>Quét mã trong ứng dụng ngân hàng hoặc tải mã về để quét trên cùng điện thoại. Nhập đúng số tiền và nội dung bên dưới.</p>
      </div>}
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
