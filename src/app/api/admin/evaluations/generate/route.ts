import { NextRequest, NextResponse } from 'next/server';
import { adminAccess } from '@/lib/server/local-admin';
import { generateEvaluationQuestions } from '@/lib/server/ai';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest) {
  const blocked = await adminAccess(request);
  if (blocked) return blocked;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Formulaire invalide.' }, { status: 400 });
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
  const notions = Array.isArray(body.notions)
    ? body.notions.filter((notion): notion is string => typeof notion === 'string').map((notion) => notion.trim()).filter(Boolean)
    : [];
  const questionCount = Number(body.questionCount);
  if (!title || !subject || !Number.isInteger(questionCount) || questionCount < 1 || questionCount > 60) {
    return NextResponse.json({ error: 'Renseignez le titre, la matière et un nombre de questions entre 1 et 60.' }, { status: 400 });
  }

  try {
    const questions = await generateEvaluationQuestions({ title, subject, notions, questionCount });
    return NextResponse.json({ questions });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'La génération des questions a échoué.';
    const status = /XAI_API_KEY|API xAI est momentanément indisponible|Grok met trop de temps|limite de requêtes xAI|statut (429|5\d\d)/i.test(message) ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
