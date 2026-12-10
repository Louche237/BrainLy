import { NextRequest, NextResponse } from 'next/server';
import { getSessionUser } from '@/lib/server/auth';
import { submitEvaluationScore } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: 'Connectez-vous pour envoyer votre évaluation.' }, { status: 401 });

  const { id } = await context.params;
  let body: { answers?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Réponses invalides.' }, { status: 400 });
  }

  const answers = body.answers && typeof body.answers === 'object' ? body.answers as Record<string, unknown> : {};
  const result = await submitEvaluationScore(id, user, answers);

  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status });
  return NextResponse.json({ score: result.score }, { status: 201 });
}
