import { NextRequest, NextResponse } from 'next/server';
import { analyzeEvaluation } from '@/lib/server/ai';
import { adminAccess } from '@/lib/server/local-admin';
import { getEvaluationAnalytics } from '@/lib/server/repository';

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  const blocked = await adminAccess(request);
  if (blocked) return blocked;

  const { id } = await context.params;
  try {
    const analytics = await getEvaluationAnalytics(id);
    if (!analytics) return NextResponse.json({ error: 'Cette évaluation est introuvable.' }, { status: 404 });
    if (analytics.answerRecords === 0) {
      return NextResponse.json({ analytics, analysis: null });
    }

    const analysis = await analyzeEvaluation(analytics);
    return NextResponse.json({ analytics, analysis });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'L’analyse des résultats a échoué.';
    const status = /XAI_API_KEY|API xAI est momentanément indisponible|Grok met trop de temps|limite de requêtes xAI|statut (429|5\d\d)/i.test(message) ? 503 : 502;
    return NextResponse.json({ error: message }, { status });
  }
}
