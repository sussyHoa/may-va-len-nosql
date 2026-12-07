'use client';

import React, { useEffect, useRef, useState } from 'react';
import { clearMemberSession, getMemberSession, type MemberSession } from '@/features/commerce/storefront-session';

export function AccountNavigation() {
  const [member, setMember] = useState<MemberSession | null>(null);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    let active = true;
    async function refresh() {
      const current = await getMemberSession();
      if (active) setMember(current);
    }
    void refresh();
    window.addEventListener('maylen-session-changed', refresh);
    return () => {
      active = false;
      window.removeEventListener('maylen-session-changed', refresh);
    };
  }, []);

  if (!member) return (
    <a className="btn btn-outline btn-sm" href="/account" onClick={(event) => {
      const path = window.location.pathname + window.location.search;
      if (!/^\/(?:products(?:\/[\w-]+)?|cart|studio|orders\/track)(?:\?[^#]*)?$/.test(path)) return;
      event.preventDefault();
      window.location.assign(`/account?next=${encodeURIComponent(path)}`);
    }}>Đăng nhập</a>
  );

  const name = member.user.fullName.trim();
  const initials = name.split(/\s+/).slice(-2).map((word) => word[0]).join('').toUpperCase();
  return (
    <details className="account-menu" ref={menu} onKeyDown={(event) => {
      if (event.key === 'Escape' && menu.current?.open) {
        menu.current.open = false;
        menu.current.querySelector('summary')?.focus();
      }
    }}>
      <summary className="btn btn-outline btn-sm" aria-label={`Tài khoản của ${name}`}>
        <span className="account-avatar" aria-hidden="true">{initials}</span>
        <span className="account-menu-name">{name}</span>
      </summary>
      <div className="account-menu-panel">
        <a href="/account">Hồ sơ cá nhân</a>
        <a href="/account?tab=settings">Cài đặt</a>
        <button type="button" disabled={leaving} onClick={async () => {
          setLeaving(true);
          setError('');
          try {
            await clearMemberSession();
            window.location.assign('/account');
          } catch {
            setError('Chưa thể đăng xuất. Hãy thử lại.');
            setLeaving(false);
          }
        }}>Đăng xuất</button>
        {error && <small className="auth-error" role="alert">{error}</small>}
      </div>
    </details>
  );
}
