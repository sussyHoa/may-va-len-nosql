import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const name = process.env.NODE_ENV === 'production' ? '__Host-maylen-session' : 'maylen-session';
  if (request.cookies.has(name)) return NextResponse.next();
  const login = new URL('/account', request.url);
  login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
  return NextResponse.redirect(login);
}

export const config = { matcher: ['/orders/track'] };
