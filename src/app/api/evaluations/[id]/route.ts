import { NextResponse } from 'next/server';
import { findEvaluation } from '@/lib/server/repository';

export const runtime = 'nodejs';

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const evaluation = await findEvaluation(id);
  if (!evaluation) return NextResponse.json({ error: 'Cette évaluation est introuvable. Vérifiez le lien partagé.' }, { status: 404 });

  const studentEvaluation = {
    ...evaluation,
    questions: evaluation.questions.map((question) => ({
      id: question.id,
      text: question.text,
      options: question.options,
    })),
  };
  return NextResponse.json({ evaluation: studentEvaluation });
}
