import { NextResponse } from 'next/server';
import { listCourses } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function GET() {
  const courses = await listCourses();
  return NextResponse.json({ courses }, { headers: { 'Cache-Control': 'private, no-cache' } });
}
