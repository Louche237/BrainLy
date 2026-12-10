"use client";

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, ArrowRight, ClipboardCheck, Link2 } from 'lucide-react';

export default function JoinEvaluation() {
  const [evaluationLink, setEvaluationLink] = useState('');
  const [error, setError] = useState('');
  const router = useRouter();

  function handleJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = evaluationLink.trim();
    let evaluationId = value;

    try {
      const url = new URL(value, window.location.origin);
      const match = url.pathname.match(/\/evaluation\/([^/]+)/);
      if (match?.[1]) evaluationId = decodeURIComponent(match[1]);
    } catch {
      evaluationId = value;
    }

    evaluationId = evaluationId.replace(/^\/+|\/+$/g, '');
    if (evaluationId.startsWith('evaluation/')) evaluationId = evaluationId.slice('evaluation/'.length);
    if (!evaluationId || evaluationId.includes('/')) {
      setError('Saisissez le lien complet ou le code transmis par votre enseignant.');
      return;
    }
    setError('');
    router.push(`/evaluation/${encodeURIComponent(evaluationId)}`);
  }

  return (
    <main className="min-h-screen bg-[#f4f8f8] px-4 py-7 sm:px-6">
      <div className="mx-auto max-w-5xl">
        <Link href="/" className="btn-quiet mb-8 inline-flex"><ArrowLeft size={18} aria-hidden="true" />Retour à l’accueil</Link>
        <div className="grid overflow-hidden rounded-[28px] bg-white shadow-[0_24px_80px_-32px_rgba(15,23,42,0.2)] md:grid-cols-[0.85fr_1.15fr]">
          <section className="flex flex-col justify-between bg-teal-800 p-7 text-white sm:p-10 lg:p-12">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-white/15"><ClipboardCheck size={28} aria-hidden="true" /></div>
            <div className="mt-8">
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-100">Évaluation en ligne</p>
              <h1 className="mt-3 text-3xl font-black leading-tight sm:text-4xl">Un lien pour commencer.</h1>
              <p className="mt-4 max-w-sm leading-7 text-teal-50/90">Ouvrez le lien reçu de votre enseignant. Votre résultat sera enregistré sur votre compte étudiant.</p>
            </div>
            <p className="mt-10 text-sm text-teal-100">Vous devez être connecté à votre compte BrainLy pour participer.</p>
          </section>
          <section className="flex items-center p-6 sm:p-10 lg:p-14">
            <div className="mx-auto w-full max-w-lg">
              <h2 className="text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Rejoindre une évaluation</h2>
              <p className="mt-3 leading-6 text-slate-600">Collez le lien ou saisissez le code de l’évaluation.</p>
              <form onSubmit={handleJoin} className="mt-7 space-y-4">
                <label className="field-label" htmlFor="evaluation-link">Lien ou code</label>
                <div className="relative">
                  <Link2 size={19} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                  <input id="evaluation-link" type="text" autoComplete="url" placeholder="https://…/evaluation/…" className="input-field pl-12" value={evaluationLink} onChange={(event) => setEvaluationLink(event.target.value)} required />
                </div>
                {error && <p role="alert" className="text-sm font-medium text-orange-800">{error}</p>}
                <button type="submit" className="btn-primary w-full">
                  Ouvrir l’évaluation <ArrowRight size={18} aria-hidden="true" />
                </button>
              </form>
              <p className="mt-6 text-center text-sm text-slate-600">Pas encore de compte ? <Link href="/compte" className="font-bold text-teal-800 underline-offset-4 hover:underline">Créer un compte étudiant</Link></p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
