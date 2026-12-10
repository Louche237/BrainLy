import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { listStudentScores } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: 'Connectez-vous pour consulter vos résultats.' }, { status: 401 });

  const requestedStudent = request.nextUrl.searchParams.get('studentId');
  if (requestedStudent && requestedStudent !== user.id) {
    return NextResponse.json({ error: 'Ces résultats ne sont pas accessibles depuis ce compte.' }, { status: 403 });
  }

  const scores = await listStudentScores(user.id);
  return NextResponse.json({ scores }, { headers: { 'Cache-Control': 'private, no-cache' } });
}
