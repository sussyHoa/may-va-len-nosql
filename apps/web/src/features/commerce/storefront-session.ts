import type { UserProfile } from '@handmade/shared-types';

export const STOREFRONT_API = '/api/storefront';
export interface MemberSession { user: UserProfile }

const memberKey = 'may-len.member-session';
let temporaryGuestId: string | undefined;

export async function getMemberSession(): Promise<MemberSession | null> {
  try {
    window.sessionStorage.removeItem(memberKey);
  } catch {
    // The session cookie is independent of browser storage.
  }
  try {
    const response = await fetch(`${STOREFRONT_API}/auth/profile`, { cache: 'no-store' });
    if (!response.ok) return null;
    return { user: await response.json() as UserProfile };
  } catch {
    return null;
  }
}

export async function clearMemberSession() {
  const response = await fetch(`${STOREFRONT_API}/auth/logout`, { method: 'POST' });
  if (!response.ok) throw new Error('Chưa thể đăng xuất. Kiểm tra kết nối rồi thử lại.');
  window.dispatchEvent(new Event('maylen-session-changed'));
}

export function getGuestSessionId(): string {
  const key = 'may-len.guest-session';
  try {
    const saved = window.localStorage.getItem(key);
    if (saved) return saved;
    temporaryGuestId ??= `guest-${window.crypto.randomUUID()}`;
    window.localStorage.setItem(key, temporaryGuestId);
  } catch {
    temporaryGuestId ??= `guest-${window.crypto.randomUUID()}`;
  }
  return temporaryGuestId;
}
