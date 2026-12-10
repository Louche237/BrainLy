"use client";

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { LoaderCircle, LockKeyhole } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';

type Mode = 'register' | 'login';

export default function AccountPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('register');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('mode') === 'login') setMode('login');
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);

    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    try {
      const response = await fetch(`/api/auth/${mode === 'register' ? 'register' : 'login'}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? 'Une erreur est survenue. Réessayez.');
        return;
      }

      const requestedPath = new URLSearchParams(window.location.search).get('next');
      const destination = requestedPath?.startsWith('/') && !requestedPath.startsWith('//') ? requestedPath : '/';
      router.replace(destination);
      router.refresh();
    } catch {
      setError('Le serveur est indisponible. Réessayez dans un instant.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#f4f8f8] px-4 py-8 sm:px-6">
      <div className="mx-auto w-full max-w-5xl">
        <div className="grid overflow-hidden rounded-[28px] bg-white shadow-[0_24px_80px_-32px_rgba(15,23,42,0.24)] md:grid-cols-[0.9fr_1.1fr]">
          <section className="relative hidden min-h-[650px] flex-col justify-between overflow-hidden bg-[#0f766e] p-10 text-white md:flex lg:p-12">
            <div className="absolute -right-20 -top-12 h-72 w-72 rounded-full bg-teal-300/20 blur-2xl" />
            <div className="absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-orange-300/20 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <BrandMark className="h-11 w-11 rounded-2xl bg-white p-1 object-contain" />
              <span className="text-xl font-extrabold tracking-tight">BrainLy</span>
            </div>
            <div className="relative max-w-sm">
              <p className="mb-4 text-sm font-bold uppercase tracking-[0.18em] text-teal-100">Votre espace étudiant</p>
              <h1 className="mb-5 text-4xl font-black leading-tight">Apprenez. Évaluez-vous. Progressez.</h1>
              <p className="text-base leading-7 text-teal-50/90">Retrouvez vos cours, participez aux évaluations et consultez vos résultats depuis un seul espace.</p>
            </div>
            <p className="relative text-sm text-teal-100">Un compte suffit pour suivre votre parcours.</p>
          </section>

          <section className="p-6 sm:p-10 lg:p-12">
            <div className="mx-auto max-w-md">
              <div className="mb-8 md:hidden">
                <BrandMark className="mb-6 h-12 w-12 rounded-2xl bg-white p-1 object-contain shadow-sm" />
                <h1 className="text-3xl font-black text-slate-900">Bienvenue sur BrainLy</h1>
                <p className="mt-2 text-slate-600">Connectez-vous ou créez votre espace étudiant.</p>
              </div>

              <div className="mb-8 hidden md:block">
                <h2 className="text-3xl font-black text-slate-900">{mode === 'register' ? 'Créer mon compte' : 'Bon retour'}</h2>
                <p className="mt-2 text-slate-600">{mode === 'register' ? 'Vos résultats seront associés à votre profil.' : 'Connectez-vous pour retrouver vos cours et résultats.'}</p>
              </div>

              <div className="mb-7 grid grid-cols-2 rounded-2xl bg-slate-100 p-1.5" role="tablist" aria-label="Accès au compte">
                <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(''); }} className={`min-h-11 rounded-xl px-4 text-sm font-bold transition-colors ${mode === 'register' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  Inscription
                </button>
                <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(''); }} className={`min-h-11 rounded-xl px-4 text-sm font-bold transition-colors ${mode === 'login' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                  Connexion
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="field-label">Prénom
                      <input className="input-field" name="firstName" autoComplete="given-name" required />
                    </label>
                    <label className="field-label">Nom
                      <input className="input-field" name="lastName" autoComplete="family-name" required />
                    </label>
                  </div>
                )}
                <label className="field-label">Adresse mail
                  <input className="input-field" type="email" name="email" autoComplete="email" required />
                </label>
                {mode === 'register' && (
                  <label className="field-label">Classe
                    <input className="input-field" name="className" placeholder="Ex. Terminale C, L2 Informatique" autoComplete="organization-title" required />
                  </label>
                )}
                <label className="field-label">Mot de passe
                  <input className="input-field" type="password" name="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 8 : undefined} required />
                  {mode === 'register' && <span className="mt-1 block text-xs font-normal text-slate-500">8 caractères minimum.</span>}
                </label>

                {error && <p role="alert" className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-900">{error}</p>}

                <button type="submit" disabled={isSubmitting} className="btn-primary mt-2 w-full">
                  {isSubmitting ? <LoaderCircle size={19} className="animate-spin" aria-hidden="true" /> : <LockKeyhole size={19} aria-hidden="true" />}
                  {isSubmitting ? 'Veuillez patienter…' : mode === 'register' ? 'Créer mon compte' : 'Me connecter'}
                </button>
              </form>
              <p className="mt-6 text-center text-xs leading-5 text-slate-500">Vos informations servent à rattacher vos résultats à votre compte étudiant.</p>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
