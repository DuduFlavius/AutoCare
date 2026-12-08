import { NextRequest, NextResponse } from 'next/server';
import { canonicalDocumentURL, canonicalPreviewAccountURL } from '@/lib/canonical';
import { origin } from '@/lib/config';

export function proxy(request: NextRequest) {
  const appURL = origin();
  const environment = process.env.VERCEL_ENV;
  const destination = canonicalPreviewAccountURL(
    request.url, request.method, appURL, environment, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL,
  ) ?? canonicalDocumentURL(request.url, request.method, appURL, environment);
  if (destination) return NextResponse.redirect(destination, 307);
  return NextResponse.next();
}
export const config = {
  matcher: ['/((?!_next/static|_next/image|icon-192.png|icon-512.png|icon.svg).*)'],
};
