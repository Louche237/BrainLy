"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock3,
  Download,
  FileText,
  GraduationCap,
  LogOut,
  Search,
  ShieldCheck,
  UsersRound,
  UserRound,
  WifiOff,
} from 'lucide-react';
import type { Course, Score, User } from '@/types';
import { BrandMark } from '@/components/brand-mark';
import { cacheOfflineHome, cacheOfflineUser, clearOfflineUser, getOfflineHome, getOfflineUser } from '@/lib/offline-cache';

type HomeTab = 'courses' | 'results';

export default function StudentHome() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [courses, setCourses] = useState<Course[]>([]);
  const [scores, setScores] = useState<Score[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<HomeTab>('courses');
  const [isLoading, setIsLoading] = useState(true);
  const [isOffline, setIsOffline] = useState(false);
  const studentContentRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('tab') === 'results') setActiveTab('results');
    setIsOffline(!navigator.onLine);
    const goOnline = () => setIsOffline(false);
    const goOffline = () => setIsOffline(true);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    async function loadHome() {
      const cachedUser = getOfflineUser();
      if (!navigator.onLine && cachedUser) {
        setUser(cachedUser);
        const offlineSnapshot = getOfflineHome(cachedUser.id);
        setCourses(offlineSnapshot?.courses ?? []);
        setScores(offlineSnapshot?.scores ?? []);
        setIsLoading(false);
      }
      try {
        const accountResponse = await fetch('/api/auth/me', { cache: 'no-store' });
        if (!accountResponse.ok) throw new Error('Impossible de vérifier le compte.');
        const account = await accountResponse.json();
        const currentUser = (account.user as User | null) ?? (!navigator.onLine ? cachedUser : null);
        setUser(currentUser);

        if (currentUser) {
          cacheOfflineUser(currentUser);
          const offlineSnapshot = getOfflineHome(currentUser.id);
          if (offlineSnapshot) {
            setCourses(offlineSnapshot.courses);
            setScores(offlineSnapshot.scores);
            setIsLoading(false);
          }

          const [coursesResponse, scoreResponse] = await Promise.all([
            fetch('/api/courses'),
            fetch(`/api/student/scores?studentId=${encodeURIComponent(currentUser.id)}`),
          ]);
          const coursePayload = coursesResponse.ok ? await coursesResponse.json() : null;
          const scorePayload = scoreResponse.ok ? await scoreResponse.json() : null;
          const nextCourses = coursePayload?.courses ?? offlineSnapshot?.courses ?? [];
          const nextScores = scorePayload?.scores ?? offlineSnapshot?.scores ?? [];
          setCourses(nextCourses);
          setScores(nextScores);
          cacheOfflineHome(currentUser.id, nextCourses, nextScores);
        } else {
          setCourses([]);
          setScores([]);
          router.replace('/compte');
        }
      } catch {
        setIsOffline(true);
        setUser(cachedUser);
        if (cachedUser) {
          const offlineSnapshot = getOfflineHome(cachedUser.id);
          setCourses(offlineSnapshot?.courses ?? []);
          setScores(offlineSnapshot?.scores ?? []);
        } else {
          router.replace('/compte');
        }
      } finally {
        setIsLoading(false);
      }
    }
    void loadHome();
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, [router]);

  useEffect(() => {
    if (!user || courses.length === 0 || !('serviceWorker' in navigator)) return;
    const cacheResources = () => navigator.serviceWorker.controller?.postMessage({
      type: 'CACHE_COURSE_RESOURCES',
      urls: courses.map((course) => course.resourceUrl).filter((url): url is string => Boolean(url)),
    });
    cacheResources();
    navigator.serviceWorker.addEventListener('controllerchange', cacheResources);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', cacheResources);
  }, [courses, user]);

  const filteredCourses = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase('fr');
    if (!query) return courses;
    return courses.filter((course) => [
      course.title,
      course.subject,
      course.content,
      course.resourceName ?? '',
      ...course.notions,
    ].join(' ').toLocaleLowerCase('fr').includes(query));
  }, [courses, searchQuery]);

  async function handleLogout() {
    const userId = user?.id;
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    clearOfflineUser(userId);
    setUser(null);
    setCourses([]);
    setScores([]);
    router.replace('/compte');
  }

  return (
    <div className="min-h-screen bg-[#f4f8f8] pb-24 text-slate-900 sm:pb-0">
      <header className="sticky top-0 z-20 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex min-h-[76px] max-w-6xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <Link href="/" className="flex items-center gap-3" aria-label="BrainLy, accueil">
            <BrandMark className="h-11 w-11 rounded-2xl bg-white p-1 object-contain shadow-sm" />
            <span className="text-xl font-black tracking-tight">BrainLy</span>
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3" aria-label="Navigation principale">
            {user ? (
              <>
                <Link href="/profil" className="hidden items-center gap-2 rounded-xl px-2 py-1.5 text-sm font-semibold text-slate-600 transition hover:bg-teal-50 hover:text-teal-900 sm:inline-flex">
                  {user.avatarUrl
                    ? <Image src={user.avatarUrl} alt="" width={32} height={32} unoptimized className="h-8 w-8 rounded-full object-cover" />
                    : <span className="grid h-8 w-8 place-items-center rounded-full bg-teal-50 text-xs font-black text-teal-800">{user.firstName.slice(0, 1)}{user.lastName.slice(0, 1)}</span>}
                  {user.firstName} · {user.className}
                </Link>
                <button type="button" onClick={handleLogout} className="btn-quiet" aria-label="Se déconnecter">
                  <LogOut size={18} aria-hidden="true" />
                  <span className="hidden sm:inline">Déconnexion</span>
                </button>
              </>
            ) : (
              <Link href="/compte" className="btn-secondary min-h-11 px-4 text-sm">Connexion</Link>
            )}
          </nav>
        </div>
      </header>

      {isOffline && <div role="status" className="mx-auto mt-3 flex max-w-6xl items-center gap-2 px-4 text-sm font-semibold text-orange-800 sm:px-6 lg:px-8"><WifiOff size={16} aria-hidden="true" />Hors ligne · les cours et l’historique enregistrés restent disponibles.</div>}

      <main className="mx-auto max-w-6xl px-4 pb-8 pt-6 sm:px-6 sm:pt-8 lg:px-8 lg:pt-12">
        <section className="relative isolate overflow-hidden rounded-[28px] bg-gradient-to-br from-teal-800 via-teal-700 to-teal-600 px-6 py-8 text-white shadow-[0_24px_60px_-32px_rgba(15,118,110,0.8)] sm:px-10 sm:py-12 lg:px-14">
          <div className="absolute -right-12 -top-20 -z-10 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-32 right-1/3 -z-10 h-72 w-72 rounded-full bg-orange-300/15 blur-3xl" />
          <div className="max-w-2xl">
            <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-sm font-semibold text-teal-50">
              <GraduationCap size={17} aria-hidden="true" />
              Votre espace d’apprentissage
            </div>
            <h1 className="max-w-xl text-3xl font-black leading-tight tracking-tight sm:text-4xl lg:text-5xl">
              {user ? `Bonjour ${user.firstName}, prêt à progresser ?` : 'Apprenez à votre rythme, mesurez vos progrès.'}
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-teal-50 sm:text-lg">
              {user
                ? 'Retrouvez les ressources de votre classe et vos résultats au même endroit.'
                : 'Créez votre espace étudiant pour accéder aux cours et retrouver vos résultats après chaque évaluation.'}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              {user ? (
                <Link href="/evaluation/join" className="btn-accent">
                  <CheckCircle2 size={19} aria-hidden="true" />
                  Rejoindre une évaluation
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              ) : (
                <Link href="/compte" className="btn-accent">
                  <UsersRound size={19} aria-hidden="true" />
                  Créer mon compte
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
          <div className="mt-9 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/20 pt-5 text-sm font-semibold text-teal-50 sm:mt-10">
            <span className="inline-flex items-center gap-2"><BookOpen size={17} aria-hidden="true" /> Cours et supports</span>
            <span className="inline-flex items-center gap-2"><ShieldCheck size={17} aria-hidden="true" /> Résultats personnels</span>
            <span className="inline-flex items-center gap-2"><Clock3 size={17} aria-hidden="true" /> Évaluations chronométrées</span>
          </div>
        </section>

        {!user && !isLoading && (
          <section className="mt-8 grid gap-4 md:grid-cols-3">
            {[
              { icon: BookOpen, title: 'Accédez aux cours', text: 'Consultez les supports PDF et images partagés par votre administrateur.' },
              { icon: CheckCircle2, title: 'Passez vos évaluations', text: 'Ouvrez le lien reçu et répondez aux questions depuis votre compte.' },
              { icon: ShieldCheck, title: 'Suivez vos résultats', text: 'Chaque score est associé à votre nom, votre adresse mail et votre classe.' },
            ].map(({ icon: Icon, title, text }) => (
              <article key={title} className="card p-6">
                <span className="mb-4 grid h-11 w-11 place-items-center rounded-2xl bg-teal-50 text-teal-700"><Icon size={22} aria-hidden="true" /></span>
                <h2 className="text-lg font-extrabold">{title}</h2>
                <p className="mt-2 text-sm leading-6 text-slate-600">{text}</p>
              </article>
            ))}
          </section>
        )}

        {user && (
          <section ref={studentContentRef} className="mt-8 scroll-mt-24">
            <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-sm font-bold uppercase tracking-[0.14em] text-teal-700">Mon espace</p>
                <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Cours et résultats</h2>
              </div>
              <div className="grid w-full grid-cols-2 rounded-2xl bg-slate-200/70 p-1 sm:w-auto" role="tablist" aria-label="Contenu étudiant">
                <button type="button" role="tab" aria-selected={activeTab === 'courses'} onClick={() => setActiveTab('courses')} className={`min-h-11 rounded-xl px-4 text-sm font-bold transition-colors sm:px-5 ${activeTab === 'courses' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                  Mes cours
                </button>
                <button type="button" role="tab" aria-selected={activeTab === 'results'} onClick={() => setActiveTab('results')} className={`min-h-11 rounded-xl px-4 text-sm font-bold transition-colors sm:px-5 ${activeTab === 'results' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>
                  Mes résultats <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs">{scores.length}</span>
                </button>
              </div>
            </div>

            {activeTab === 'courses' && (
              <>
                <label className="relative mb-5 block">
                  <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={19} aria-hidden="true" />
                  <input type="search" aria-label="Rechercher un cours, une matière ou une notion" placeholder="Rechercher un cours, une matière ou une notion…" className="input-field pl-12" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} />
                </label>

                {isLoading ? <p className="py-12 text-center text-slate-500">Chargement de vos cours…</p> : filteredCourses.length === 0 ? (
                  <div className="card py-14 text-center">
                    <BookOpen size={34} className="mx-auto mb-3 text-slate-300" aria-hidden="true" />
                    <h3 className="font-bold text-slate-800">{courses.length ? 'Aucun cours ne correspond à votre recherche.' : 'Aucun cours disponible pour le moment.'}</h3>
                    <p className="mt-2 text-sm text-slate-500">{courses.length ? 'Essayez avec un autre titre, une notion ou une matière.' : 'Les ressources ajoutées par votre administrateur apparaîtront ici.'}</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                    {filteredCourses.map((course) => (
                      <article key={course.id} className="card group flex aspect-square min-w-0 flex-col overflow-hidden p-3 transition duration-200 hover:-translate-y-0.5 hover:shadow-md xl:p-4">
                        <div className="flex items-start justify-between gap-2">
                          <span className="max-w-[70%] truncate rounded-full bg-teal-50 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-teal-800">{course.subject}</span>
                          {course.resourceType && <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-600">{course.resourceType === 'pdf' ? 'PDF' : 'Image'}</span>}
                        </div>
                        <h3 className="mt-1 line-clamp-2 break-words text-base font-extrabold leading-5 tracking-tight text-slate-900 group-hover:text-teal-800 sm:text-lg sm:leading-6">{course.title}</h3>
                        {course.content && <p className="mt-1 line-clamp-1 text-xs leading-4 text-slate-600 xl:line-clamp-2 xl:text-sm xl:leading-5">{course.content}</p>}
                        {course.notions.length > 0 && <div className="mt-1 flex min-w-0 gap-1.5 overflow-hidden">{course.notions.slice(0, 2).map((notion) => <span key={notion} className="max-w-[45%] truncate rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">{notion}</span>)}{course.notions.length > 2 && <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">+{course.notions.length - 2}</span>}</div>}
                        {course.resourceUrl && (
                          <div className="mt-auto min-w-0 pt-1">
                            {course.resourceType === 'image' ? (
                              <a href={course.resourceUrl} target="_blank" rel="noreferrer" className="mb-1 block overflow-hidden rounded-xl border border-slate-200 bg-slate-50" aria-label={`Ouvrir l’image ${course.resourceName ?? course.title}`}>
                                <Image src={course.resourceUrl} alt={course.resourceName ?? course.title} width={720} height={420} className="h-14 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02] sm:h-16" />
                              </a>
                            ) : (
                              <a href={course.resourceUrl} target="_blank" rel="noreferrer" className="mb-1 block overflow-hidden rounded-xl border border-slate-200 bg-slate-50" aria-label={`Aperçu de la couverture PDF ${course.title}`}>
                                <iframe title={`Couverture PDF : ${course.title}`} src={`${course.resourceUrl}#page=1&toolbar=0&navpanes=0`} loading="lazy" className="pointer-events-none h-14 w-full border-0 bg-white sm:h-16" />
                              </a>
                            )}
                            {course.resourceName && <p className="mb-1 truncate text-[10px] font-semibold leading-3 text-slate-500">{course.resourceName}</p>}
                            <a href={course.resourceUrl} target="_blank" rel="noreferrer" className="btn-secondary min-h-9 w-full gap-1.5 px-2 py-1.5 text-xs sm:gap-2 sm:px-3">
                              {course.resourceType === 'pdf' ? <FileText size={17} aria-hidden="true" /> : <Download size={17} aria-hidden="true" />}
                              <span className="truncate">{course.resourceType === 'pdf' ? 'Ouvrir le document PDF' : 'Ouvrir l’image'}</span>
                              <ArrowRight size={16} className="ml-auto shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        )}
                        {!course.resourceUrl && <div className="mt-auto grid min-h-16 place-items-center rounded-xl bg-teal-50 text-teal-800"><BookOpen size={25} aria-hidden="true" /><span className="sr-only">Cours sans fichier joint</span></div>}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {activeTab === 'results' && (
              scores.length === 0 ? (
                <div className="card py-14 text-center">
                  <CheckCircle2 size={34} className="mx-auto mb-3 text-slate-300" aria-hidden="true" />
                  <h3 className="font-bold text-slate-800">Aucun résultat pour l’instant</h3>
                  <p className="mt-2 text-sm text-slate-500">Après une évaluation, votre score apparaîtra ici.</p>
                </div>
              ) : (
                <div className="grid gap-4 md:grid-cols-2">
                  {scores.map((score) => {
                    const percentage = score.totalQuestions ? Math.round(score.score / score.totalQuestions * 100) : 0;
                    return <article key={score.id} className="card flex items-center gap-4 p-5 sm:p-6">
                      <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-sm font-black ${percentage >= 50 ? 'bg-teal-50 text-teal-800' : 'bg-orange-50 text-orange-800'}`}>{percentage}%</div>
                      <div className="min-w-0 flex-1">
                        <h3 className="truncate font-extrabold">{score.evaluationTitle}</h3>
                        <p className="mt-1 text-sm text-slate-600">{score.score} bonne{score.score > 1 ? 's' : ''} réponse{score.score > 1 ? 's' : ''} sur {score.totalQuestions}</p>
                        <p className="mt-1 text-xs text-slate-500">{new Date(score.completedAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}</p>
                      </div>
                    </article>;
                  })}
                </div>
              )
            )}
          </section>
        )}
      </main>

      {user && <nav className="mobile-bottom-nav sm:hidden" aria-label="Navigation étudiant">
        <button type="button" onClick={() => { setActiveTab('courses'); studentContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} aria-current={activeTab === 'courses' ? 'page' : undefined} className={`mobile-nav-item ${activeTab === 'courses' ? 'mobile-nav-item-active' : ''}`}>
          <BookOpen size={21} aria-hidden="true" /><span>Cours</span>
        </button>
        <button type="button" onClick={() => { setActiveTab('results'); studentContentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} aria-current={activeTab === 'results' ? 'page' : undefined} className={`mobile-nav-item ${activeTab === 'results' ? 'mobile-nav-item-active' : ''}`}>
          <CheckCircle2 size={21} aria-hidden="true" /><span>Résultats</span>
        </button>
        <Link href="/profil" className="mobile-nav-item">
          <UserRound size={21} aria-hidden="true" /><span>Profil</span>
        </Link>
      </nav>}
    </div>
  );
}
