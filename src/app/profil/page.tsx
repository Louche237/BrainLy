"use client";

import Image from 'next/image';
import Link from 'next/link';
import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, BookOpen, CheckCircle2, LoaderCircle, Save, UserRound, WifiOff } from 'lucide-react';
import type { User } from '@/types';
import { BrandMark } from '@/components/brand-mark';
import { cacheOfflineUser, getOfflineUser } from '@/lib/offline-cache';

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const cachedUser = getOfflineUser();
    setIsOffline(!navigator.onLine);
    if (!navigator.onLine && cachedUser) {
      setUser(cachedUser);
      setIsLoading(false);
    }
    async function loadProfile() {
      try {
        const response = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!response.ok) throw new Error('Le profil ne peut pas être chargé pour le moment.');
        const result = await response.json();
        const currentUser = (result.user as User | null) ?? (!navigator.onLine ? cachedUser : null);
        if (!currentUser) {
          router.replace('/compte');
          return;
        }
        setUser(currentUser);
        cacheOfflineUser(currentUser);
      } catch {
        if (cachedUser) {
          setUser(cachedUser);
          setIsOffline(true);
        } else {
          setError('Connectez-vous à Internet pour charger votre profil.');
        }
      } finally {
        setIsLoading(false);
      }
    }
    void loadProfile();
  }, [router]);

  useEffect(() => {
    if (!photo) {
      setPhotoPreview('');
      return;
    }
    const url = URL.createObjectURL(photo);
    setPhotoPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  function handlePhotoChange(event: ChangeEvent<HTMLInputElement>) {
    setPhoto(event.target.files?.[0] ?? null);
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!navigator.onLine) {
      setError('La modification du profil sera disponible au retour de la connexion.');
      return;
    }
    setError('');
    setNotice('');
    setIsSaving(true);
    const form = new FormData(event.currentTarget);
    if (photo) form.set('photo', photo);
    try {
      const response = await fetch('/api/student/profile', { method: 'PUT', body: form });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(result.error ?? 'Le profil n’a pas pu être enregistré.');
        return;
      }
      setUser(result.user);
      cacheOfflineUser(result.user);
      setPhoto(null);
      setNotice('Votre profil a été mis à jour.');
    } catch {
      setError('Le serveur est indisponible. Réessayez lorsque la connexion sera rétablie.');
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#f4f8f8] pb-24 text-slate-900 sm:pb-8">
      <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3" aria-label="BrainLy, accueil">
            <BrandMark className="h-10 w-10 rounded-2xl bg-white p-1 object-contain shadow-sm" />
            <span className="font-black tracking-tight">BrainLy</span>
          </Link>
          <Link href="/" className="btn-quiet"><ArrowLeft size={18} aria-hidden="true" />Retour aux cours</Link>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-7 sm:px-6 sm:py-10">
        <div className="mb-6">
          <p className="text-sm font-bold uppercase tracking-[0.14em] text-teal-700">Mon compte</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">Mon profil</h1>
          <p className="mt-2 text-slate-600">Mettez à jour les informations visibles avec vos résultats.</p>
        </div>

        {isOffline && <p role="status" className="mb-5 flex items-center gap-2 rounded-2xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-semibold text-orange-900"><WifiOff size={17} aria-hidden="true" />Profil consultable hors ligne. Les modifications demandent une connexion.</p>}

        {isLoading ? <div className="card py-16 text-center text-slate-600"><LoaderCircle className="mx-auto mb-3 animate-spin" size={22} aria-hidden="true" />Chargement du profil…</div> : user ? (
          <section className="card overflow-hidden">
            <div className="bg-teal-800 px-5 py-6 text-white sm:px-8">
              <div className="flex items-center gap-4">
                <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl border border-white/25 bg-white/10 text-lg font-black">
                  {(photoPreview || user.avatarUrl) ? <Image src={photoPreview || user.avatarUrl!} alt="Photo de profil" width={64} height={64} unoptimized className="h-full w-full object-cover" /> : `${user.firstName.slice(0, 1)}${user.lastName.slice(0, 1)}`}
                </div>
                <div className="min-w-0"><p className="text-sm font-semibold text-teal-100">Espace étudiant</p><h2 className="truncate text-xl font-black">{user.firstName} {user.lastName}</h2></div>
              </div>
            </div>

            <form onSubmit={handleSave} className="space-y-5 p-5 sm:p-8">
              <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
                <label className="btn-secondary relative w-full cursor-pointer sm:w-auto">
                  <UserRound size={18} aria-hidden="true" />Choisir une photo
                  <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} className="absolute inset-0 h-full w-full cursor-pointer opacity-0" />
                </label>
                <p className="text-xs leading-5 text-slate-500">JPG, PNG ou WEBP · 4 Mo maximum. Votre photo accompagne votre profil étudiant.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <label className="field-label">Prénom<input className="input-field" name="firstName" defaultValue={user.firstName} maxLength={100} autoComplete="given-name" required readOnly={isOffline} /></label>
                <label className="field-label">Nom<input className="input-field" name="lastName" defaultValue={user.lastName} maxLength={100} autoComplete="family-name" required readOnly={isOffline} /></label>
              </div>
              <label className="field-label">Adresse mail
                <input className="input-field cursor-not-allowed bg-slate-50 text-slate-500" type="email" value={user.email} readOnly aria-describedby="email-help" />
                <span id="email-help" className="text-xs font-normal text-slate-500">L’adresse mail est associée aux résultats et ne peut pas être modifiée.</span>
              </label>
              <label className="field-label">Classe<input className="input-field" name="className" defaultValue={user.className} maxLength={120} autoComplete="organization-title" required readOnly={isOffline} /></label>

              {error && <p role="alert" className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-900">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-semibold text-teal-900">{notice}</p>}

              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
                <Link href="/" className="btn-secondary w-full sm:w-auto"><BookOpen size={18} aria-hidden="true" />Mes cours et résultats</Link>
                <button type="submit" disabled={isSaving || isOffline} className="btn-primary w-full sm:w-auto">
                  {isSaving ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : notice ? <CheckCircle2 size={18} aria-hidden="true" /> : <Save size={18} aria-hidden="true" />}
                  {isSaving ? 'Enregistrement…' : 'Enregistrer mon profil'}
                </button>
              </div>
            </form>
          </section>
        ) : <div className="card p-6 text-center"><p className="text-slate-600">{error || 'Connectez-vous pour consulter votre profil.'}</p><Link href="/compte" className="btn-primary mt-5">Connexion étudiant</Link></div>}
      </main>

      <nav className="mobile-bottom-nav sm:hidden" aria-label="Navigation étudiant">
        <Link href="/" className="mobile-nav-item"><BookOpen size={21} aria-hidden="true" /><span>Cours</span></Link>
        <Link href="/?tab=results" className="mobile-nav-item"><CheckCircle2 size={21} aria-hidden="true" /><span>Résultats</span></Link>
        <Link href="/profil" aria-current="page" className="mobile-nav-item mobile-nav-item-active"><UserRound size={21} aria-hidden="true" /><span>Profil</span></Link>
      </nav>
    </div>
  );
}
