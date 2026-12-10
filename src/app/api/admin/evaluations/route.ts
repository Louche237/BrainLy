import { randomUUID } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { localAdminOnly } from '@/lib/server/local-admin';
import { insertEvaluation } from '@/lib/server/repository';
import type { Evaluation, Question } from '@/types';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const blocked = localAdminOnly(request);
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
  const duration = Number(body.duration);
  const rawQuestions = Array.isArray(body.questions) ? body.questions : [];

  const questions: Question[] = rawQuestions.map((rawQuestion) => {
    const item = rawQuestion as Record<string, unknown>;
    const options = Array.isArray(item.options)
      ? item.options.filter((option): option is string => typeof option === 'string').map((option) => option.trim())
      : [];
    return {
      id: randomUUID(),
      text: typeof item.text === 'string' ? item.text.trim() : '',
      options,
      correctOption: Number(item.correctOption),
    };
  });

  if (!title || !subject || !Number.isInteger(duration) || duration < 1 || duration > 240) {
    return NextResponse.json({ error: 'Indiquez un titre, une matière et une durée de 1 à 240 minutes.' }, { status: 400 });
  }
  if (questions.length === 0 || questions.length > 60 || questions.some((question) =>
    !question.text || question.options.length < 2 || question.options.some((option) => !option) ||
    !Number.isInteger(question.correctOption) || question.correctOption < 0 || question.correctOption >= question.options.length,
  )) {
    return NextResponse.json({ error: 'Ajoutez au moins une question, deux réponses par question et désignez la bonne réponse.' }, { status: 400 });
  }

  const id = randomUUID();
  const evaluation: Evaluation = {
    id,
    linkId: id,
    title,
    subject,
    notions,
    duration,
    questions,
    status: 'active',
  };
  await insertEvaluation(evaluation);
  return NextResponse.json({ evaluation }, { status: 201 });
}
