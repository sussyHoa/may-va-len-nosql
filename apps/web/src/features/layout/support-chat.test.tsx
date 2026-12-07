import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SupportChat } from './support-chat';

it('answers common queries locally and offers contact for an unknown query', () => {
  const network = vi.fn(() => Promise.reject(new TypeError('Offline')));
  vi.stubGlobal('fetch', network);
  try {
    render(<SupportChat />);
    fireEvent.click(screen.getByRole('button', { name: 'Hỗ trợ' }));
    const input = screen.getByRole('textbox', { name: 'Câu hỏi cho cửa hàng' });
    const send = screen.getByRole('button', { name: 'Gửi' });
    expect(send).toBeDisabled();
    fireEvent.change(input, { target: { value: 'Phí giao hàng cho đơn này?' } });
    fireEvent.click(send);
    expect(screen.getByText(/Đơn từ 499/)).toBeVisible();
    fireEvent.change(input, { target: { value: 'Có đi Mặt Trăng không?' } });
    fireEvent.click(send);
    expect(screen.getByRole('link', { name: /Gửi email hỗ trợ/ })).toBeVisible();
    expect(network).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
