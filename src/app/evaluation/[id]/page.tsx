"use client";

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  LockKeyhole,
} from 'lucide-react';
import type { Score, StudentEvaluation, User } from '@/types';

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, '0')}`;
}

export default function EvaluationPage() {
  const { id } = useParams<{ id: string }>();
  const [user, setUser] = useState<User | null>(null);
  const [evaluation, setEvaluation] = useState<StudentEvaluation | null>(null);
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [timeLeft, setTimeLeft] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [score, setScore] = useState<Score | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let isMounted = true;
    async function loadEvaluation() {
      try {
        const [accountResponse, evaluationResponse] = await Promise.all([
          fetch('/api/auth/me'),
          fetch(`/api/evaluations/${encodeURIComponent(id)}`),
        ]);
        const account = await accountResponse.json();
        const evaluationPayload = await evaluationResponse.json();
        if (!isMounted) return;

        setUser(account.user ?? null);
        if (!evaluationResponse.ok) {
          setError(evaluationPayload.error ?? 'Impossible d’ouvrir cette évaluation.');
        } else {
          setEvaluation(evaluationPayload.evaluation);
          setTimeLeft(evaluationPayload.evaluation.duration * 60);
        }
      } catch {
        if (isMounted) setError('Le serveur est indisponible. Actualisez la page pour réessayer.');
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }
    void loadEvaluation();
    return () => { isMounted = false; };
  }, [id]);

  const handleSubmit = useCallback(async () => {
    if (!evaluation || !user || isSubmitting || score) return;
    setIsSubmitting(true);
    setError('');
    try {
      const response = await fetch(`/api/evaluations/${encodeURIComponent(id)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answers }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error ?? 'Les réponses n’ont pas pu être envoyées.');
        return;
      }
      setScore(result.score);
    } catch {
      setError('Le serveur est indisponible. Vos réponses n’ont pas été envoyées. Réessayez.');
    } finally {
      setIsSubmitting(false);
    }
  }, [answers, evaluation, id, isSubmitting, score, user]);

  useEffect(() => {
    if (!evaluation || !user || score || isSubmitting || timeLeft <= 0) return;
    const timer = window.setTimeout(() => setTimeLeft((remaining) => Math.max(0, remaining - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [evaluation, isSubmitting, score, timeLeft, user]);

  useEffect(() => {
    if (timeLeft === 0 && evaluation && user && !score && !isSubmitting) void handleSubmit();
  }, [evaluation, handleSubmit, isSubmitting, score, timeLeft, user]);

  if (isLoading) {
    return <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-6"><p className="inline-flex items-center gap-3 text-slate-600"><LoaderCircle className="animate-spin" size={20} aria-hidden="true" />Chargement de l’évaluation…</p></main>;
  }

  if (error && !evaluation) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-5">
        <section className="card w-full max-w-lg p-7 text-center sm:p-10">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-orange-700"><AlertCircle size={26} aria-hidden="true" /></span>
          <h1 className="text-2xl font-black text-slate-900">Lien indisponible</h1>
          <p role="alert" className="mt-3 text-slate-600">{error}</p>
          <Link href="/evaluation/join" className="btn-primary mt-7 w-full">Saisir un autre lien</Link>
        </section>
      </main>
    );
  }

  if (evaluation && !user) {
    const returnToEvaluation = `/evaluation/${encodeURIComponent(id)}`;
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-5">
        <section className="card w-full max-w-lg p-7 text-center sm:p-10">
          <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-teal-50 text-teal-800"><LockKeyhole size={25} aria-hidden="true" /></span>
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-teal-700">{evaluation.subject}</p>
          <h1 className="mt-2 text-2xl font-black text-slate-900">{evaluation.title}</h1>
          <p className="mt-3 text-slate-600">Connectez-vous ou créez un compte étudiant pour commencer. Le résultat sera associé à votre profil.</p>
          <Link href={`/compte?next=${encodeURIComponent(returnToEvaluation)}`} className="btn-primary mt-7 w-full">Connexion ou inscription <ArrowRight size={18} aria-hidden="true" /></Link>
        </section>
      </main>
    );
  }

  if (score && evaluation) {
    const percentage = score.totalQuestions ? Math.round(score.score / score.totalQuestions * 100) : 0;
    return (
      <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-5">
        <section className="card w-full max-w-lg p-7 text-center sm:p-10">
          <span className="mx-auto mb-5 grid h-16 w-16 place-items-center rounded-2xl bg-teal-50 text-teal-700"><CheckCircle2 size={32} aria-hidden="true" /></span>
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-teal-700">Évaluation terminée</p>
          <h1 className="mt-2 text-2xl font-black text-slate-900">{evaluation.title}</h1>
          <p className="mt-5 text-5xl font-black tracking-tight text-teal-800">{percentage}<span className="text-2xl">%</span></p>
          <p className="mt-2 text-slate-600">{score.score} bonne{score.score > 1 ? 's' : ''} réponse{score.score > 1 ? 's' : ''} sur {score.totalQuestions}</p>
          <p className="mt-5 rounded-xl bg-teal-50 px-4 py-3 text-sm font-medium text-teal-900">Votre résultat est enregistré dans votre espace étudiant.</p>
          <Link href="/" className="btn-primary mt-7 w-full">Retour à mes cours</Link>
        </section>
      </main>
    );
  }

  if (!evaluation) return null;
  const currentQuestion = evaluation.questions[currentQuestionIndex];
  const progress = ((currentQuestionIndex + 1) / evaluation.questions.length) * 100;

  return (
    <div className="min-h-screen bg-[#f4f8f8] pb-10">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="truncate font-extrabold text-slate-900">{evaluation.title}</p>
            <p className="mt-1 text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{evaluation.subject} · {user?.name}</p>
          </div>
          <div className={`inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 font-mono font-bold sm:px-4 ${timeLeft < 300 ? 'bg-orange-50 text-orange-800' : 'bg-slate-100 text-slate-800'}`} aria-label={`Temps restant ${formatTime(timeLeft)}`}>
            <Clock3 size={18} aria-hidden="true" />{formatTime(timeLeft)}
          </div>
        </div>
      </header>
      <div className="h-1.5 bg-slate-200" role="progressbar" aria-label="Progression de l’évaluation" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}>
        <div className="h-full bg-teal-600 transition-[width] duration-300" style={{ width: `${progress}%` }} />
      </div>

      <main className="mx-auto max-w-4xl px-4 pt-7 sm:px-6 sm:pt-10">
        <div className="mb-6 flex items-center justify-between gap-3">
          <p className="text-sm font-bold text-teal-800">Question {currentQuestionIndex + 1} sur {evaluation.questions.length}</p>
          <p className="text-sm text-slate-500">{Object.keys(answers).length} réponse{Object.keys(answers).length === 1 ? '' : 's'} sélectionnée{Object.keys(answers).length === 1 ? '' : 's'}</p>
        </div>
        <section className="card p-5 sm:p-8 lg:p-10">
          <h1 className="text-xl font-black leading-snug text-slate-900 sm:text-2xl">{currentQuestion.text}</h1>
          <div className="mt-7 space-y-3">
            {currentQuestion.options.map((option, index) => {
              const selected = answers[currentQuestion.id] === index;
              return (
                <button key={`${currentQuestion.id}-${index}`} type="button" aria-pressed={selected} onClick={() => setAnswers((current) => ({ ...current, [currentQuestion.id]: index }))} className={`flex min-h-14 w-full items-center gap-4 rounded-2xl border-2 px-4 py-3 text-left transition-colors sm:px-5 ${selected ? 'border-teal-700 bg-teal-50 text-teal-950' : 'border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-teal-50/50'}`}>
                  <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-black ${selected ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-300 bg-slate-50 text-slate-500'}`}>{String.fromCharCode(65 + index)}</span>
                  <span className="font-semibold">{option}</span>
                </button>
              );
            })}
          </div>

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-between">
            <button type="button" onClick={() => setCurrentQuestionIndex((index) => Math.max(0, index - 1))} disabled={currentQuestionIndex === 0} className="btn-secondary w-full disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto">
              <ArrowLeft size={18} aria-hidden="true" /> Précédent
            </button>
            {currentQuestionIndex < evaluation.questions.length - 1 ? (
              <button type="button" onClick={() => setCurrentQuestionIndex((index) => Math.min(evaluation.questions.length - 1, index + 1))} className="btn-primary w-full sm:w-auto">Question suivante <ArrowRight size={18} aria-hidden="true" /></button>
            ) : (
              <button type="button" onClick={() => void handleSubmit()} disabled={isSubmitting} className="btn-primary w-full bg-orange-600 hover:bg-orange-700 sm:w-auto">
                {isSubmitting ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
                {isSubmitting ? 'Envoi du résultat…' : 'Terminer et envoyer'}
              </button>
            )}
          </div>
          {error && <p role="alert" className="mt-5 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-900">{error}</p>}
        </section>
        <p className="mt-4 flex items-start gap-2 text-sm leading-6 text-slate-500"><AlertCircle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />Le temps restant est affiché en haut. Vos réponses sont envoyées lorsque vous terminez l’évaluation.</p>
      </main>
    </div>
  );
}
