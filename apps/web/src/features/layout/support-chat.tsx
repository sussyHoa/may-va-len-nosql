'use client';

import React, { useRef, useState } from 'react';

const topics = [
  { title: 'Tìm sản phẩm', keywords: /len|kit|san pham|tim|mau|moc/, answer: 'Bạn có thể lọc theo nhóm sản phẩm, giá và thuộc tính. Xưởng phối len giúp chọn màu và tính số cuộn cho dự án.', link: '/products', action: 'Xem sản phẩm' },
  { title: 'Phí giao hàng', keywords: /ship|phi|giao|van chuyen/, answer: 'Đơn từ 499.000đ được miễn phí vận chuyển. Bạn có thể xem phí và tổng tiền của đơn trong giỏ hàng.', link: '/cart', action: 'Xem giỏ hàng' },
  { title: 'Thanh toán', keywords: /thanh toan|chuyen khoan|vnpay|\bcod\b|tra tien|chuyen tien/, answer: 'Bạn có thể trả khi nhận hàng. Khi chuyển khoản hoặc VNPAY khả dụng, giỏ hàng sẽ hiển thị lựa chọn tương ứng. Hãy dùng thông tin chuyển khoản hiện trên đơn.', link: '/cart', action: 'Đến giỏ hàng' },
  { title: 'Theo dõi đơn', keywords: /don|tra cuu|tien do|van don/, answer: 'Đăng nhập bằng tài khoản đã đặt đơn để tra cứu tiến độ. Bạn cũng có thể mở đơn từ lịch sử mua hàng.', link: '/orders/track', action: 'Tra cứu đơn hàng' },
  { title: 'Liên hệ cửa hàng', keywords: /doi hang|doi tra|tra hang|hoan tien|huy don|lien he|nhan vien|ho tro/, answer: 'Bạn có thể gửi email tới Mây & Len. Nếu hỏi về đơn đã đặt, hãy ghi mã đơn để cửa hàng dễ kiểm tra.', link: 'mailto:hello@mayvalen.vn', action: 'Gửi email hỗ trợ' },
];

export function SupportChat() {
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<{ question: string; topic: (typeof topics)[number] }>();
  const toggle = useRef<HTMLButtonElement>(null);

  function close() {
    setOpen(false);
    toggle.current?.focus();
  }

  return (
    <aside className="support-chat" aria-label="Hỗ trợ mua hàng" onKeyDown={(event) => {
      if (event.key === 'Escape' && open) close();
    }}>
      {open && <section className="support-panel" id="may-len-support">
        <header><h2>Hỗ trợ Mây &amp; Len</h2><button type="button" onClick={close} aria-label="Đóng hỗ trợ">×</button></header>
        <div className="support-body">
          <p>Chào bạn! Bạn cần giúp gì khi mua hàng?</p>
          <div className="support-topics">
            {topics.map((topic) => <button type="button" key={topic.title} className="btn btn-outline btn-sm"
              onClick={() => setReply({ question: topic.title, topic })}>{topic.title}</button>)}
          </div>
          <div aria-live="polite">
            {reply && <div className="support-reply">
              <strong>{reply.question}</strong>
              <p>{reply.topic.answer}</p>
              <a href={reply.topic.link}>{reply.topic.action} →</a>
            </div>}
          </div>
        </div>
        <form onSubmit={(event) => {
          event.preventDefault();
          const value = question.trim();
          if (!value) return;
          const normalized = value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
          const topic = [topics[4], topics[2], topics[1], topics[3], topics[0]].find((item) => item.keywords.test(normalized));
          setReply({ question: value, topic: topic ?? { ...topics[4], answer: 'Mình chưa có câu trả lời cho câu hỏi này. Bạn có thể liên hệ cửa hàng để được hỗ trợ.' } });
          setQuestion('');
        }}>
          <input value={question} onChange={(event) => setQuestion(event.target.value)} aria-label="Câu hỏi cho cửa hàng" placeholder="Nhập câu hỏi…" maxLength={180} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={!question.trim()}>Gửi</button>
        </form>
      </section>}
      <button ref={toggle} className="btn btn-primary support-toggle" type="button" aria-expanded={open}
        aria-controls={open ? 'may-len-support' : undefined} onClick={() => setOpen(!open)}>
        <span aria-hidden="true">◌</span> Hỗ trợ
      </button>
    </aside>
  );
}
