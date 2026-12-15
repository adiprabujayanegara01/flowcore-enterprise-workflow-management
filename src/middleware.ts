import { NextRequest, NextResponse } from 'next/server';

// Gerbang cepat saja; verifikasi sesi sebenarnya dilakukan di server (requireUser).
export function middleware(req: NextRequest) {
  if (!req.cookies.get('fc_session')) return NextResponse.redirect(new URL('/login', req.url));
  return NextResponse.next();
}
export const config = { matcher: ['/((?!login|_next|favicon.ico|api/cron).*)'] };
