import type { NextRequest } from 'next/server';
import { auth0 } from './lib/auth0';

// Next.js 16 : l'ancien « middleware.ts » s'appelle désormais « proxy.ts »
export async function proxy(request: NextRequest) {
  // Monte les routes /auth/login, /auth/callback, /auth/logout… et prolonge la session
  return await auth0.middleware(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)'],
};
