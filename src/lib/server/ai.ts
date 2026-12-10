import { randomUUID } from 'node:crypto';
import type { Question } from '@/types';
import type { EvaluationAnalytics } from './repository';

export interface QuestionGenerationInput {
  title: string;
  subject: string;
  notions: string[];
  questionCount: number;
}

export interface EvaluationAnalysis {
  summary: string;
  strengths: string[];
  difficulties: string[];
  recommendations: string[];
}

type XaiResponsesApiResponse = {
  status?: string;
  output?: {
    type?: string;
    content?: { type?: string; text?: unknown }[];
  }[];
};

const questionSchema = (questionCount: number) => ({
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      minItems: questionCount,
      maxItems: questionCount,
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          options: { type: 'array', minItems: 4, maxItems: 4, items: { type: 'string' } },
          correctOption: { type: 'integer', minimum: 0, maximum: 3 },
        },
        required: ['text', 'options', 'correctOption'],
        additionalProperties: false,
      },
    },
  },
  required: ['questions'],
  additionalProperties: false,
});

const analysisSchema = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    strengths: { type: 'array', items: { type: 'string' } },
    difficulties: { type: 'array', items: { type: 'string' } },
    recommendations: { type: 'array', items: { type: 'string' } },
  },
  required: ['summary', 'strengths', 'difficulties', 'recommendations'],
  additionalProperties: false,
};

async function askGrok<T>(system: string, prompt: string, schema: object, schemaName: string, timeoutMs: number, maxTokens: number): Promise<T> {
  const apiKey = process.env.XAI_API_KEY?.trim();
  if (!apiKey) throw new Error('XAI_API_KEY est absente. Ajoutez une clé xAI dans .env.local puis redémarrez Next.js.');

  const model = process.env.XAI_MODEL || 'grok-4.7';
  let response: Response;
  try {
    response = await fetch('https://api.x.ai/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        store: false,
        temperature: 0.2,
        max_output_tokens: maxTokens,
        text: {
          format: {
            type: 'json_schema',
            name: schemaName,
            schema,
            strict: true,
          },
        },
        input: [
          { role: 'system', content: system },
          { role: 'user', content: prompt },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
      throw new Error('Grok met trop de temps à répondre. Réessayez avec moins de questions.');
    }
    throw new Error('L’API xAI est momentanément indisponible. Vérifiez votre connexion puis réessayez.');
  }

  if (response.status === 401 || response.status === 403) {
    throw new Error('La clé xAI a été refusée. Vérifiez XAI_API_KEY dans .env.local.');
  }
  if (response.status === 429) throw new Error('La limite de requêtes xAI est atteinte. Vérifiez votre quota puis réessayez.');
  if (!response.ok) {
    throw new Error(`L’API xAI a renvoyé le statut ${response.status}.`);
  }

  let payload: XaiResponsesApiResponse;
  try {
    payload = await response.json() as XaiResponsesApiResponse;
  } catch {
    throw new Error('Grok a renvoyé une réponse illisible.');
  }
  const content = payload.output
    ?.filter((item) => item.type === 'message')
    .flatMap((item) => item.content ?? [])
    .find((item) => item.type === 'output_text')?.text;
  if (typeof content !== 'string') throw new Error('Grok n’a renvoyé aucun contenu exploitable.');
  try {
    return JSON.parse(content) as T;
  } catch {
    throw new Error('La réponse de Grok ne respecte pas le format JSON attendu.');
  }
}

export async function generateEvaluationQuestions(input: QuestionGenerationInput): Promise<Question[]> {
  const payload = await askGrok<{ questions?: unknown }>(
    'Tu es un enseignant francophone. Écris des questions de QCM pédagogiques, exactes et sans ambiguïté. Chaque question a exactement quatre choix, une seule bonne réponse et des distracteurs plausibles. Réponds uniquement selon le schéma JSON demandé.',
    `Prépare exactement ${input.questionCount} questions en français pour cette évaluation.\nMatière : ${input.subject}\nTitre : ${input.title}\nNotions : ${input.notions.join(', ') || 'notions essentielles de la matière'}\n\nLe champ correctOption est l’index de la bonne réponse à partir de zéro. Vérifie que chaque réponse attendue est factuellement correcte.`,
    questionSchema(input.questionCount),
    'evaluation_questions',
    300_000,
    Math.min(6_400, input.questionCount * 100 + 200),
  );

  if (!Array.isArray(payload.questions) || payload.questions.length !== input.questionCount) {
    throw new Error('Grok n’a pas généré le nombre exact de questions demandé.');
  }

  const questions = payload.questions.map((raw): Question | null => {
    if (!raw || typeof raw !== 'object') return null;
    const item = raw as Record<string, unknown>;
    const text = typeof item.text === 'string' ? item.text.trim() : '';
    const options = Array.isArray(item.options)
      ? item.options.filter((option): option is string => typeof option === 'string').map((option) => option.trim())
      : [];
    const correctOption = item.correctOption;
    if (!text || options.length !== 4 || options.some((option) => !option) ||
      !Number.isInteger(correctOption) || (correctOption as number) < 0 || (correctOption as number) > 3) return null;
    return { id: randomUUID(), text, options, correctOption: correctOption as number };
  });
  if (questions.some((question) => question === null)) throw new Error('Grok a renvoyé une question invalide.');
  return questions as Question[];
}

export async function analyzeEvaluation(analytics: EvaluationAnalytics): Promise<EvaluationAnalysis> {
  const result = await askGrok<Partial<EvaluationAnalysis>>(
    'Tu es un conseiller pédagogique francophone. Analyse les résultats de façon factuelle, nuancée et concise. Tu reçois des informations sur l’évaluation et des statistiques agrégées anonymes, sans nom ni renseignement personnel sur les élèves. Ne déduis aucune information personnelle. Réponds uniquement selon le schéma JSON demandé.',
    `Analyse ces résultats d’évaluation et propose des pistes d’amélioration pédagogique.\n${JSON.stringify(analytics)}`,
    analysisSchema,
    'evaluation_analysis',
    120_000,
    1_000,
  );

  const asStrings = (value: unknown) => Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean).slice(0, 6)
    : [];
  if (typeof result.summary !== 'string' || !result.summary.trim()) {
    throw new Error('Grok n’a pas renvoyé de synthèse exploitable.');
  }
  return {
    summary: result.summary.trim(),
    strengths: asStrings(result.strengths),
    difficulties: asStrings(result.difficulties),
    recommendations: asStrings(result.recommendations),
  };
}
