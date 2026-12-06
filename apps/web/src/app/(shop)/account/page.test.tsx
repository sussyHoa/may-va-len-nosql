import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import AccountPage from './page';

it('keeps the login form usable offline and signs in, merges the cart and signs out on retry', async () => {
  let savedSession: string | null = null;
  vi.stubGlobal('sessionStorage', {
    getItem: () => savedSession,
    setItem: (_key: string, value: string) => { savedSession = value; },
    removeItem: () => { savedSession = null; },
  });
  vi.stubGlobal('localStorage', { getItem: () => 'guest-test' });
  const member = {
    user: { id: 'test-customer', fullName: 'Khách Kiểm Thử', role: 'customer', email: 'customer@example.invalid' },
  };
  let signInAttempts = 0;
  const fetchMock = vi.fn(async (url: string, _options?: RequestInit) => {
    if (url.endsWith('/auth/profile')) return new Response(null, { status: 401 });
    if (url.endsWith('/auth/login')) {
      if (++signInAttempts === 1) throw new TypeError('Network unavailable');
      return Response.json(member);
    }
    return Response.json({ items: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  try {
    render(<AccountPage />);
    const email = await screen.findByLabelText('Email');
    fireEvent.change(email, { target: { value: member.user.email } });
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'fixture-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Kiểm tra mạng');
    expect(email).toHaveValue(member.user.email);

    expect(screen.getByLabelText('Mật khẩu')).toHaveValue('');
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'fixture-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    await screen.findByRole('heading', { name: member.user.fullName });
    expect(fetchMock.mock.calls.find(([url]) => url.endsWith('/carts/merge'))?.[1]).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ guestSessionId: 'guest-test' }),
    });
    expect(savedSession).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Đăng xuất' }));
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeVisible();
    expect(savedSession).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});
