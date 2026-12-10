import { NextRequest, NextResponse } from 'next/server';
import { localAdminOnly } from '@/lib/server/local-admin';
import { getAdminOverview } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const blocked = localAdminOnly(request);
  if (blocked) return blocked;
  const overview = await getAdminOverview();
  return NextResponse.json(overview);
}
