import { NextRequest, NextResponse } from 'next/server';

const localHostnames = new Set(['localhost', '127.0.0.1', '::1']);

export function localAdminOnly(request: NextRequest): NextResponse | null {
  const hostHeaders = [request.headers.get('host'), request.headers.get('x-forwarded-host')]
    .filter((value): value is string => Boolean(value));
  const hosts = hostHeaders.length ? hostHeaders : [request.nextUrl.hostname];
  const isLocalHostname = (host: string) => {
    const value = host.split(',')[0].trim().toLowerCase();
    let hostname = value;
    if (value.startsWith('[')) hostname = value.slice(1, value.indexOf(']'));
    else if (value.split(':').length === 2) hostname = value.slice(0, value.lastIndexOf(':'));
    return localHostnames.has(hostname) || hostname.endsWith('.localhost');
  };
  if (hosts.every(isLocalHostname)) return null;
  return NextResponse.json({ error: 'L’administration est accessible uniquement depuis cet ordinateur.' }, { status: 403 });
}
