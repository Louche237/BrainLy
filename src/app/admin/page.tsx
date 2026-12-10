"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { upload as uploadToBlob } from '@vercel/blob/client';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ClipboardList,
  Copy,
  GraduationCap,
  LoaderCircle,
  LogOut,
  Mail,
  Plus,
  PlusCircle,
  School,
  Sparkles,
  Upload,
  UsersRound,
  X,
} from 'lucide-react';
import type { AccessRequest, Course, Evaluation, Score, User } from '@/types';
import { BrandMark } from '@/components/brand-mark';

type AdminTab = 'evaluations' | 'results' | 'students' | 'courses';
type DashboardData = { evaluations: Evaluation[]; scores: Score[]; requests: AccessRequest[]; students: User[]; courses: Course[] };
type EvaluationAnalytics = {
  evaluation: { title: string; subject: string; notions: string[] };
  participants: number;
  answerRecords: number;
  averageScore: number;
  averagePercentage: number;
  scoreDistribution: { range: string; count: number }[];
  questions: {
    text: string;
    options: string[];
    correctOption: number;
    responses: number;
    recordedParticipants: number;
    correctResponses: number;
    incorrectResponses: number;
    skippedResponses: number;
    successRate: number;
    optionCounts: number[];
  }[];
};
type EvaluationAnalysis = { summary: string; strengths: string[]; difficulties: string[]; recommendations: string[] };

const tabs: { id: AdminTab; label: string; icon: typeof ClipboardList }[] = [
  { id: 'evaluations', label: 'Évaluations', icon: ClipboardList },
  { id: 'results', label: 'Résultats', icon: Check },
  { id: 'students', label: 'Étudiants', icon: UsersRound },
  { id: 'courses', label: 'Cours et supports', icon: BookOpen },
];

export default function AdminDashboard() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<AdminTab>('evaluations');
  const [data, setData] = useState<DashboardData>({ evaluations: [], scores: [], requests: [], students: [], courses: [] });
  const [isLoading, setIsLoading] = useState(true);
  const [canAccessAdmin, setCanAccessAdmin] = useState<boolean | null>(null);
  const [isLocalHost, setIsLocalHost] = useState(true);
  const [isCreatingEvaluation, setIsCreatingEvaluation] = useState(false);
  const [isGeneratingQuestions, setIsGeneratingQuestions] = useState(false);
  const [isUploadingCourse, setIsUploadingCourse] = useState(false);
  const [origin, setOrigin] = useState('');
  const [evaluationTitle, setEvaluationTitle] = useState('');
  const [evaluationSubject, setEvaluationSubject] = useState('Informatique');
  const [evaluationNotions, setEvaluationNotions] = useState('');
  const [evaluationDuration, setEvaluationDuration] = useState('45');
  const [questionCount, setQuestionCount] = useState('10');
  const [questions, setQuestions] = useState<Evaluation['questions']>([]);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filePreviewUrl, setFilePreviewUrl] = useState('');
  const [createdLink, setCreatedLink] = useState('');
  const [copiedLink, setCopiedLink] = useState('');
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');
  const [analysisLoadingId, setAnalysisLoadingId] = useState('');
  const [analysisError, setAnalysisError] = useState<{ id: string; message: string } | null>(null);
  const [selectedStudent, setSelectedStudent] = useState<User | null>(null);
  const studentProfileDialogRef = useRef<HTMLDialogElement>(null);
  const [evaluationAnalysis, setEvaluationAnalysis] = useState<{
    id: string; analytics: EvaluationAnalytics; analysis: EvaluationAnalysis | null;
  } | null>(null);

  const refreshOverview = useCallback(async () => {
    const response = await fetch('/api/admin/overview');
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? 'Les données n’ont pas pu être chargées.');
    setData(result);
  }, []);

  useEffect(() => {
    const host = window.location.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    const isLocal = ['localhost', '127.0.0.1', '::1'].includes(host) || host.endsWith('.localhost');
    setIsLocalHost(isLocal);
    if (isLocal) {
      setCanAccessAdmin(true);
      return;
    }

    let isCurrent = true;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload) => { if (isCurrent) setCanAccessAdmin(payload?.user?.role === 'admin'); })
      .catch(() => { if (isCurrent) setCanAccessAdmin(false); });
    return () => { isCurrent = false; };
  }, []);

  useEffect(() => {
    if (canAccessAdmin !== true) {
      if (canAccessAdmin === false) setIsLoading(false);
      return;
    }
    setOrigin((process.env.NEXT_PUBLIC_APP_URL || window.location.origin).replace(/\/$/, ''));
    refreshOverview().catch((error: unknown) => setFormError(error instanceof Error ? error.message : 'Erreur de chargement.')).finally(() => setIsLoading(false));
  }, [canAccessAdmin, refreshOverview]);

  useEffect(() => {
    if (!selectedFile) {
      setFilePreviewUrl('');
      return;
    }
    const previewUrl = URL.createObjectURL(selectedFile);
    setFilePreviewUrl(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [selectedFile]);

  useEffect(() => {
    const dialog = studentProfileDialogRef.current;
    if (selectedStudent && dialog && !dialog.open) dialog.showModal();
    if (!selectedStudent && dialog?.open) dialog.close();
  }, [selectedStudent]);

  async function handleCreateEvaluation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError('');
    setNotice('');
    setIsCreatingEvaluation(true);
    try {
      const response = await fetch('/api/admin/evaluations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: evaluationTitle,
          subject: evaluationSubject,
          notions: evaluationNotions.split(',').map((notion) => notion.trim()).filter(Boolean),
          duration: Number(evaluationDuration),
          questions: questions.map(({ text, options, correctOption }) => ({ text, options, correctOption })),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(result.error ?? 'Impossible de créer cette évaluation.');
        return;
      }

      const link = new URL(`/evaluation/${result.evaluation.linkId}`, process.env.NEXT_PUBLIC_APP_URL || window.location.origin).href;
      setCreatedLink(link);
      setEvaluationTitle('');
      setEvaluationNotions('');
      setQuestions([]);
      setNotice('Évaluation créée. Vous pouvez maintenant copier et partager son lien.');
      await refreshOverview();
    } catch {
      setFormError('Le serveur est indisponible. Réessayez dans un instant.');
    } finally {
      setIsCreatingEvaluation(false);
    }
  }

  async function handleGenerateQuestions() {
    setFormError('');
    setNotice('');
    if (!evaluationTitle.trim() || !evaluationSubject.trim()) {
      setFormError('Renseignez le titre et la matière avant de générer les questions.');
      return;
    }

    setIsGeneratingQuestions(true);
    try {
      const response = await fetch('/api/admin/evaluations/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: evaluationTitle,
          subject: evaluationSubject,
          notions: evaluationNotions.split(',').map((notion) => notion.trim()).filter(Boolean),
          questionCount: Number(questionCount),
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(result.error ?? 'Impossible de générer les questions.');
        return;
      }
      setQuestions(result.questions ?? []);
      setNotice('Questions générées. Vérifiez les réponses avant de créer le lien.');
    } catch {
      setFormError('Le service IA est indisponible. Vérifiez sa configuration puis réessayez.');
    } finally {
      setIsGeneratingQuestions(false);
    }
  }

  async function copyEvaluationLink(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(link);
      window.setTimeout(() => setCopiedLink(''), 1800);
    } catch {
      setFormError('La copie automatique est indisponible. Sélectionnez le lien affiché pour le copier.');
    }
  }

  async function handleAnalyzeEvaluation(evaluationId: string) {
    if (evaluationAnalysis?.id === evaluationId) {
      setEvaluationAnalysis(null);
      setAnalysisError(null);
      return;
    }

    setAnalysisError(null);
    setAnalysisLoadingId(evaluationId);
    try {
      const response = await fetch(`/api/admin/evaluations/${encodeURIComponent(evaluationId)}/analysis`, { method: 'POST' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error ?? 'L’analyse des résultats est indisponible.');
      setEvaluationAnalysis({ id: evaluationId, analytics: result.analytics, analysis: result.analysis });
    } catch (error) {
      setAnalysisError({
        id: evaluationId,
        message: error instanceof Error ? error.message : 'Le serveur local est indisponible.',
      });
    } finally {
      setAnalysisLoadingId('');
    }
  }

  async function handleCourseUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setFormError('');
    setNotice('');
    setIsUploadingCourse(true);
    const formData = new FormData(formElement);
    try {
      let response: Response;
      if (process.env.NEXT_PUBLIC_USE_VERCEL_BLOB === 'true') {
        const file = formData.get('file');
        if (!(file instanceof File) || file.size === 0) throw new Error('Choisissez un fichier de cours valide.');
        const safeName = file.name.normalize('NFKD').replace(/[^a-zA-Z0-9._-]/g, '-').slice(-100);
        const blob = await uploadToBlob(`uploads/${crypto.randomUUID()}-${safeName}`, file, {
          access: 'public',
          handleUploadUrl: '/api/admin/courses/upload',
          multipart: file.size > 5 * 1024 * 1024,
        });
        response = await fetch('/api/admin/courses', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formData.get('title'),
            subject: formData.get('subject'),
            content: formData.get('content'),
            notions: formData.get('notions'),
            resourceUrl: blob.url,
            resourceName: file.name,
            resourceType: file.type === 'application/pdf' ? 'pdf' : 'image',
          }),
        });
      } else {
        response = await fetch('/api/admin/courses', { method: 'POST', body: formData });
      }
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        setFormError(result.error ?? 'Impossible d’ajouter ce support.');
        return;
      }
      formElement.reset();
      setSelectedFile(null);
      setNotice('Le cours et son support sont maintenant accessibles aux étudiants.');
      await refreshOverview();
    } catch {
      setFormError('Le serveur est indisponible. Réessayez dans un instant.');
    } finally {
      setIsUploadingCourse(false);
    }
  }

  async function handleAdminLogout() {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
    router.replace('/compte?mode=login');
    router.refresh();
  }

  if (canAccessAdmin === null) {
    return <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-5"><div className="card px-7 py-8 text-slate-600">Vérification des droits d’accès…</div></main>;
  }
  if (!canAccessAdmin) {
    return <main className="grid min-h-screen place-items-center bg-[#f4f8f8] p-5"><section className="card max-w-md p-7 text-center"><h1 className="text-xl font-black">Accès administrateur requis</h1><p className="mt-3 text-sm leading-6 text-slate-600">Connectez-vous avec le compte administrateur autorisé à gérer cette plateforme.</p><Link href="/compte?mode=login&next=%2Fadmin" className="btn-primary mt-6 w-full">Connexion administrateur</Link></section></main>;
  }

  const selectedStudentScores = selectedStudent
    ? data.scores.filter((score) => score.studentId === selectedStudent.id)
    : [];
  const selectedStudentAverage = selectedStudentScores.length
    ? Math.round(selectedStudentScores.reduce((total, score) => total + (score.totalQuestions ? score.score / score.totalQuestions * 100 : 0), 0) / selectedStudentScores.length)
    : null;

  return (
    <div className="min-h-screen bg-[#f4f8f8] text-slate-900 lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="bg-slate-950 text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-3 px-4 py-4 lg:px-6 lg:py-7">
          <BrandMark className="h-11 w-11 rounded-2xl bg-white p-1 object-contain" />
          <div><p className="font-black tracking-tight">BrainLy</p><p className="text-xs text-slate-400">Administration</p></div>
        </div>
        <nav className="grid grid-cols-2 gap-1 px-3 pb-3 lg:block lg:space-y-1 lg:px-3" aria-label="Administration">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" onClick={() => { setActiveTab(id); setFormError(''); setNotice(''); }} aria-current={activeTab === id ? 'page' : undefined} className={`flex min-h-11 min-w-0 w-full items-center justify-start gap-2 rounded-xl px-2.5 text-left text-[11px] font-bold transition-colors sm:text-sm lg:px-4 ${activeTab === id ? 'bg-teal-700 text-white' : 'text-slate-300 hover:bg-white/10 hover:text-white'}`}>
              <Icon className="shrink-0" size={18} aria-hidden="true" /><span className="min-w-0 truncate">{label}</span>
            </button>
          ))}
        </nav>
        <div className="hidden px-6 pb-6 pt-8 lg:block">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs font-bold uppercase tracking-wider text-teal-300">Mode actuel</p>
            <p className="mt-2 text-sm font-semibold text-white">Administration BrainLy</p>
            <p className="mt-1 text-xs leading-5 text-slate-400">Accès local direct en développement ; compte administrateur requis en ligne.</p>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="border-b border-slate-200 bg-white px-4 py-5 sm:px-7 lg:px-10">
          <div className="mx-auto flex max-w-7xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-teal-700">Espace de gestion</p>
              <h1 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">Tableau de bord</h1>
              <p className="mt-1 text-sm text-slate-600">Évaluations, résultats, étudiants et ressources de cours.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
              <Link href="/" className="btn-quiet"><GraduationCap size={18} aria-hidden="true" />Voir l’espace étudiant</Link>
              {!isLocalHost && <button type="button" onClick={() => void handleAdminLogout()} className="btn-quiet"><LogOut size={18} aria-hidden="true" />Déconnexion</button>}
            </div>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-7 sm:py-8 lg:px-10">
          <section className="mb-6 grid gap-3 sm:grid-cols-3">
            {[
              { label: 'Évaluations créées', value: data.evaluations.length, icon: ClipboardList },
              { label: 'Étudiants inscrits', value: data.students.length, icon: UsersRound },
              { label: 'Résultats enregistrés', value: data.scores.length, icon: Check },
            ].map(({ label, value, icon: Icon }) => (
              <article key={label} className="card flex items-center gap-4 p-4 sm:p-5">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-teal-50 text-teal-800"><Icon size={21} aria-hidden="true" /></span>
                <div><p className="text-2xl font-black">{value}</p><p className="text-xs font-semibold text-slate-500 sm:text-sm">{label}</p></div>
              </article>
            ))}
          </section>

          {(formError || notice) && <div role={formError ? 'alert' : 'status'} className={`mb-5 rounded-2xl border px-4 py-3 text-sm font-semibold ${formError ? 'border-orange-200 bg-orange-50 text-orange-900' : 'border-teal-200 bg-teal-50 text-teal-900'}`}>{formError || notice}</div>}

          {isLoading ? <div className="card py-14 text-center text-slate-500">Chargement du tableau de bord…</div> : null}

          {!isLoading && activeTab === 'evaluations' && (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(340px,0.85fr)]">
              <section className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div><h2 className="text-xl font-black">Mes évaluations</h2><p className="mt-1 text-sm text-slate-600">Chaque création affiche un lien à copier et partager.</p></div>
                  <span className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-600 shadow-sm">{data.evaluations.length}</span>
                </div>
                {createdLink && (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50 p-4 sm:p-5">
                    <div className="mb-3 flex items-center gap-2 font-extrabold text-teal-950"><Check size={18} aria-hidden="true" />Lien prêt à partager</div>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input aria-label="Lien de la dernière évaluation créée" readOnly value={createdLink} onFocus={(event) => event.currentTarget.select()} className="input-field min-w-0 bg-white text-sm" />
                      <button type="button" onClick={() => void copyEvaluationLink(createdLink)} className="btn-primary shrink-0">
                        {copiedLink === createdLink ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
                        {copiedLink === createdLink ? 'Copié' : 'Copier le lien'}
                      </button>
                    </div>
                    <Link href={createdLink.replace(window.location.origin, '')} target="_blank" className="mt-3 inline-flex min-h-10 items-center gap-2 text-sm font-bold text-teal-900 underline underline-offset-4">Ouvrir l’évaluation <ArrowUpRight size={16} aria-hidden="true" /></Link>
                  </div>
                )}
                {data.evaluations.length === 0 ? (
                  <div className="card py-14 text-center">
                    <ClipboardList size={34} className="mx-auto mb-3 text-slate-300" aria-hidden="true" />
                    <h3 className="font-bold">Aucune évaluation pour l’instant</h3>
                    <p className="mt-2 text-sm text-slate-500">Créez une évaluation pour générer un lien étudiant.</p>
                  </div>
                ) : data.evaluations.map((evaluation) => {
                  const link = `${origin}/evaluation/${evaluation.linkId}`;
                  return (
                    <article key={evaluation.id} className="card p-5 sm:p-6">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-extrabold uppercase tracking-wider text-teal-800">{evaluation.subject}</span>
                          <h3 className="mt-3 text-lg font-extrabold">{evaluation.title}</h3>
                          <p className="mt-1 text-sm text-slate-600">{evaluation.questions.length} question{evaluation.questions.length > 1 ? 's' : ''} · {evaluation.duration} min</p>
                        </div>
                        <span className="rounded-full bg-teal-50 px-3 py-1.5 text-xs font-bold text-teal-800">Lien actif</span>
                      </div>
                      {evaluation.notions.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{evaluation.notions.map((notion) => <span key={notion} className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">{notion}</span>)}</div>}
                      <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row">
                        <input readOnly aria-label={`Lien de ${evaluation.title}`} value={link} onFocus={(event) => event.currentTarget.select()} className="input-field min-w-0 bg-slate-50 text-xs" />
                        <button type="button" onClick={() => void copyEvaluationLink(link)} className="btn-secondary shrink-0">
                          {copiedLink === link ? <Check size={17} aria-hidden="true" /> : <Copy size={17} aria-hidden="true" />}{copiedLink === link ? 'Copié' : 'Copier'}
                        </button>
                      </div>
                      <button type="button" onClick={() => void handleAnalyzeEvaluation(evaluation.id)} disabled={analysisLoadingId === evaluation.id} className="btn-secondary mt-3 w-full sm:w-auto">
                        {analysisLoadingId === evaluation.id ? <LoaderCircle size={17} className="animate-spin" aria-hidden="true" /> : <Sparkles size={17} aria-hidden="true" />}
                        {analysisLoadingId === evaluation.id ? 'Analyse par Grok…' : evaluationAnalysis?.id === evaluation.id ? 'Masquer les statistiques' : 'Statistiques et analyse IA'}
                      </button>
                      {analysisError?.id === evaluation.id && <p role="alert" className="mt-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm font-medium text-orange-900">{analysisError.message}</p>}
                      {evaluationAnalysis?.id === evaluation.id && (
                        <div className="mt-4 space-y-5 rounded-2xl border border-teal-100 bg-teal-50/50 p-4 sm:p-5">
                          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                            <div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold text-slate-500">Participants</p><p className="mt-1 text-xl font-black">{evaluationAnalysis.analytics.participants}</p></div>
                            <div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold text-slate-500">Moyenne</p><p className="mt-1 text-xl font-black">{evaluationAnalysis.analytics.averagePercentage}%</p></div>
                            <div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold text-slate-500">Points moyens</p><p className="mt-1 text-xl font-black">{evaluationAnalysis.analytics.averageScore}/{evaluationAnalysis.analytics.questions.length}</p></div>
                            <div className="rounded-xl bg-white p-3"><p className="text-xs font-semibold text-slate-500">Questions</p><p className="mt-1 text-xl font-black">{evaluationAnalysis.analytics.questions.length}</p></div>
                          </div>

                          {evaluationAnalysis.analytics.answerRecords < evaluationAnalysis.analytics.participants && (
                            <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-900">Le détail des réponses manque pour {evaluationAnalysis.analytics.participants - evaluationAnalysis.analytics.answerRecords} résultat{evaluationAnalysis.analytics.participants - evaluationAnalysis.analytics.answerRecords > 1 ? 's antérieurs' : ' antérieur'}. Les notes restent incluses dans la moyenne.</p>
                          )}
                          {evaluationAnalysis.analytics.participants === 0 ? (
                            <p className="rounded-xl bg-white px-4 py-3 text-sm text-slate-600">Aucune réponse n’a encore été enregistrée pour cette évaluation.</p>
                          ) : evaluationAnalysis.analytics.answerRecords === 0 ? (
                            <p className="rounded-xl bg-white px-4 py-3 text-sm text-slate-600">Les statistiques question par question apparaîtront après les prochaines évaluations. Aucune copie enregistrée ne contient encore le détail des réponses.</p>
                          ) : (
                            <>
                              <p className="text-xs font-semibold text-slate-500">Analyse des réponses disponibles sur {evaluationAnalysis.analytics.answerRecords} copie{evaluationAnalysis.analytics.answerRecords > 1 ? 's' : ''}.</p>
                              <section className="rounded-xl bg-white p-4">
                                <h4 className="font-extrabold">Répartition des résultats</h4>
                                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                  {evaluationAnalysis.analytics.scoreDistribution.map((bucket) => <div key={bucket.range} className="rounded-lg bg-slate-50 px-3 py-2"><p className="text-xs font-semibold text-slate-500">{bucket.range}</p><p className="mt-1 font-black">{bucket.count} étudiant{bucket.count > 1 ? 's' : ''}</p></div>)}
                                </div>
                              </section>
                              {evaluationAnalysis.analysis && (
                                <section className="space-y-4 rounded-xl border border-orange-100 bg-white p-4">
                                  <div><h4 className="flex items-center gap-2 font-extrabold"><Sparkles size={17} className="text-orange-600" aria-hidden="true" />Synthèse de Grok</h4><p className="mt-2 text-sm leading-6 text-slate-700">{evaluationAnalysis.analysis.summary}</p></div>
                                  {[
                                    { title: 'Points maîtrisés', items: evaluationAnalysis.analysis.strengths, color: 'text-teal-800' },
                                    { title: 'Difficultés repérées', items: evaluationAnalysis.analysis.difficulties, color: 'text-orange-800' },
                                    { title: 'Pistes pédagogiques', items: evaluationAnalysis.analysis.recommendations, color: 'text-slate-800' },
                                  ].map((group) => group.items.length > 0 && <div key={group.title}><h5 className={`text-sm font-extrabold ${group.color}`}>{group.title}</h5><ul className="mt-1 list-inside list-disc space-y-1 text-sm leading-5 text-slate-600">{group.items.map((item) => <li key={item}>{item}</li>)}</ul></div>)}
                                </section>
                              )}
                              <section>
                                <h4 className="font-extrabold">Résultats par question</h4>
                                <ol className="mt-3 space-y-3">
                                  {evaluationAnalysis.analytics.questions.map((question, index) => <li key={`${evaluation.id}-${index}`} className="rounded-xl bg-white p-4">
                                    <div className="flex flex-wrap items-start justify-between gap-2"><p className="text-sm font-bold">{index + 1}. {question.text}</p><span className="shrink-0 rounded-full bg-teal-50 px-2.5 py-1 text-xs font-extrabold text-teal-800">{question.successRate}% de réussite</span></div>
                                    <p className="mt-1 text-xs text-slate-500">{question.correctResponses} bonne{question.correctResponses === 1 ? '' : 's'} réponse{question.correctResponses === 1 ? '' : 's'} · {question.incorrectResponses} erreur{question.incorrectResponses === 1 ? '' : 's'} · {question.skippedResponses} sans réponse · choix attendu {String.fromCharCode(65 + question.correctOption)}</p>
                                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">{question.options.map((option, optionIndex) => <div key={optionIndex} className={`rounded-lg px-3 py-2 text-xs ${optionIndex === question.correctOption ? 'bg-teal-50 text-teal-900' : 'bg-slate-50 text-slate-600'}`}><p className="line-clamp-2 min-h-8">{String.fromCharCode(65 + optionIndex)}. {option}</p><p className="mt-1 font-black">{question.optionCounts[optionIndex]} réponse{question.optionCounts[optionIndex] === 1 ? '' : 's'}</p></div>)}</div>
                                  </li>)}
                                </ol>
                              </section>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </section>

              <section className="card p-5 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-orange-50 text-orange-700"><PlusCircle size={22} aria-hidden="true" /></span>
                  <div><h2 className="text-xl font-black">Créer une évaluation</h2><p className="mt-1 text-sm text-slate-600">L’IA prépare les questions à partir des notions choisies.</p></div>
                </div>
                <form onSubmit={handleCreateEvaluation} className="space-y-4">
                  <label className="field-label">Titre
                    <input className="input-field" value={evaluationTitle} onChange={(event) => { setEvaluationTitle(event.target.value); setQuestions([]); }} placeholder="Ex. Évaluation sur les algorithmes" required />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="field-label">Matière
                      <input className="input-field" value={evaluationSubject} onChange={(event) => { setEvaluationSubject(event.target.value); setQuestions([]); }} required />
                    </label>
                    <label className="field-label">Durée (minutes)
                      <input className="input-field" type="number" min="1" max="240" value={evaluationDuration} onChange={(event) => setEvaluationDuration(event.target.value)} required />
                    </label>
                  </div>
                  <label className="field-label">Notions <span className="font-normal text-slate-500">(séparées par des virgules)</span>
                    <input className="input-field" value={evaluationNotions} onChange={(event) => { setEvaluationNotions(event.target.value); setQuestions([]); }} placeholder="Boucles, tableaux, complexité" />
                  </label>
                  <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                    <label className="field-label">Nombre de questions
                      <input className="input-field" type="number" min="1" max="60" value={questionCount} onChange={(event) => { setQuestionCount(event.target.value); setQuestions([]); }} required />
                    </label>
                    <button type="button" onClick={() => void handleGenerateQuestions()} disabled={isGeneratingQuestions} className="btn-accent w-full sm:w-auto">
                      {isGeneratingQuestions ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <Sparkles size={18} aria-hidden="true" />}
                      {isGeneratingQuestions ? 'Génération…' : 'Générer les questions'}
                    </button>
                  </div>
                  {questions.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <h3 className="text-sm font-extrabold text-slate-800">Aperçu · {questions.length} questions</h3>
                        <button type="button" onClick={() => void handleGenerateQuestions()} className="btn-quiet min-h-10 px-3 text-sm"><Sparkles size={16} aria-hidden="true" />Régénérer</button>
                      </div>
                      <ol className="max-h-[380px] space-y-3 overflow-y-auto pr-1">
                        {questions.map((question, questionIndex) => (
                          <li key={question.id} className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                            <p className="font-bold text-slate-900">{questionIndex + 1}. {question.text}</p>
                            <ul className="mt-2 space-y-1.5 text-sm text-slate-600">
                              {question.options.map((option, optionIndex) => (
                                <li key={`${question.id}-${optionIndex}`} className={optionIndex === question.correctOption ? 'font-bold text-teal-800' : ''}>
                                  {String.fromCharCode(65 + optionIndex)}. {option}{optionIndex === question.correctOption ? ' · réponse attendue' : ''}
                                </li>
                              ))}
                            </ul>
                          </li>
                        ))}
                      </ol>
                      <button type="submit" disabled={isCreatingEvaluation} className="btn-primary w-full">
                        {isCreatingEvaluation ? <LoaderCircle size={18} className="animate-spin" aria-hidden="true" /> : <PlusCircle size={19} aria-hidden="true" />}
                        {isCreatingEvaluation ? 'Création…' : 'Créer et générer le lien'}
                      </button>
                    </div>
                  )}
                </form>
              </section>
            </div>
          )}

          {!isLoading && activeTab === 'results' && (
            <section className="space-y-4">
              <div><h2 className="text-xl font-black">Résultats des étudiants</h2><p className="mt-1 text-sm text-slate-600">Chaque résultat est associé aux informations du compte qui a passé l’évaluation.</p></div>
              {data.scores.length === 0 ? <div className="card py-14 text-center"><Check size={32} className="mx-auto mb-3 text-slate-300" aria-hidden="true" /><h3 className="font-bold">Aucun résultat enregistré</h3><p className="mt-2 text-sm text-slate-500">Les résultats apparaîtront ici après les évaluations.</p></div> : (
                <>
                  <ul className="space-y-3 xl:hidden" aria-label="Résultats des étudiants">
                    {data.scores.map((score) => (
                      <li key={score.id} className="card flex min-w-0 items-start gap-3 p-4">
                        <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl text-xs font-black ${score.totalQuestions && score.score / score.totalQuestions >= 0.5 ? 'bg-teal-50 text-teal-800' : 'bg-orange-50 text-orange-800'}`}>{score.score}/{score.totalQuestions}</span>
                        <div className="min-w-0 flex-1">
                          <p className="break-words text-sm font-extrabold text-slate-900">{score.studentName}</p>
                          <p className="mt-1 break-all text-xs text-slate-500">{score.studentEmail}</p>
                          <p className="mt-3 break-words text-sm font-semibold text-slate-700">{score.evaluationTitle}</p>
                          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs text-slate-500">
                            <span>{score.studentClass || 'Classe non renseignée'}</span>
                            <time dateTime={score.completedAt}>{new Date(score.completedAt).toLocaleDateString('fr-FR')}</time>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="card hidden overflow-hidden p-0 xl:block">
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] text-left">
                      <thead className="bg-slate-50 text-xs uppercase tracking-wider text-slate-500"><tr><th className="px-5 py-4 font-extrabold">Étudiant</th><th className="px-5 py-4 font-extrabold">Classe</th><th className="px-5 py-4 font-extrabold">Évaluation</th><th className="px-5 py-4 font-extrabold">Résultat</th><th className="px-5 py-4 font-extrabold">Date</th></tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {data.scores.map((score) => <tr key={score.id} className="text-sm hover:bg-slate-50/70">
                          <td className="px-5 py-4"><p className="font-bold text-slate-900">{score.studentName}</p><p className="mt-1 text-xs text-slate-500">{score.studentEmail}</p></td>
                          <td className="px-5 py-4 text-slate-600">{score.studentClass}</td>
                          <td className="px-5 py-4 font-semibold text-slate-700">{score.evaluationTitle}</td>
                          <td className="px-5 py-4"><span className={`rounded-full px-3 py-1.5 font-extrabold ${score.totalQuestions && score.score / score.totalQuestions >= 0.5 ? 'bg-teal-50 text-teal-800' : 'bg-orange-50 text-orange-800'}`}>{score.score}/{score.totalQuestions}</span></td>
                          <td className="px-5 py-4 text-slate-500">{new Date(score.completedAt).toLocaleDateString('fr-FR')}</td>
                        </tr>)}
                      </tbody>
                    </table>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {!isLoading && activeTab === 'students' && (
            <section className="space-y-4">
              <div className="flex items-end justify-between gap-3"><div><h2 className="text-xl font-black">Étudiants inscrits</h2><p className="mt-1 text-sm text-slate-600">Consultez les comptes auxquels les résultats sont rattachés.</p></div><span className="rounded-full bg-white px-3 py-1.5 text-sm font-bold shadow-sm">{data.students.length} inscrit{data.students.length > 1 ? 's' : ''}</span></div>
              {data.students.length === 0 ? <div className="card py-14 text-center"><UsersRound size={34} className="mx-auto mb-3 text-slate-300" aria-hidden="true" /><h3 className="font-bold">Aucun étudiant inscrit</h3><p className="mt-2 text-sm text-slate-500">Les comptes créés depuis l’espace étudiant apparaîtront ici.</p></div> : (
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {data.students.map((student) => <button key={student.id} type="button" onClick={() => setSelectedStudent(student)} aria-haspopup="dialog" aria-label={`Voir le profil de ${student.firstName} ${student.lastName}`} className="card group flex min-h-28 w-full items-center gap-4 p-4 text-left transition duration-200 hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100 sm:p-5">
                    {student.avatarUrl
                      ? <Image src={student.avatarUrl} alt="" width={48} height={48} unoptimized className="h-12 w-12 shrink-0 rounded-2xl object-cover" />
                      : <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-teal-50 text-lg font-black text-teal-800">{student.firstName.slice(0, 1)}{student.lastName.slice(0, 1)}</span>}
                    <span className="min-w-0 flex-1"><span className="block truncate font-extrabold text-slate-900">{student.firstName} {student.lastName}</span><span className="mt-1 block truncate text-sm text-slate-600">{student.email}</span><span className="mt-1 block truncate text-xs font-bold text-teal-800">{student.className || 'Classe non renseignée'}</span></span>
                    <ArrowUpRight size={18} className="shrink-0 text-slate-400 transition group-hover:text-teal-700" aria-hidden="true" />
                  </button>)}
                </div>
              )}
            </section>
          )}

          {!isLoading && activeTab === 'courses' && (
            <div className="grid items-start gap-5 xl:grid-cols-[minmax(340px,0.8fr)_minmax(0,1.2fr)]">
              <section className="card p-5 sm:p-6">
                <div className="mb-5 flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-orange-50 text-orange-700"><Upload size={22} aria-hidden="true" /></span>
                  <div><h2 className="text-xl font-black">Ajouter un support</h2><p className="mt-1 text-sm leading-5 text-slate-600">Partagez un cours au format PDF ou image (12 Mo maximum).</p></div>
                </div>
                <form onSubmit={handleCourseUpload} className="space-y-4">
                  <label className="field-label">Titre du cours<input className="input-field" name="title" placeholder="Ex. Chapitre 2 — Les fonctions" required /></label>
                  <label className="field-label">Matière<input className="input-field" name="subject" placeholder="Ex. Mathématiques" required /></label>
                  <label className="field-label">Description<textarea className="input-field min-h-24 resize-y py-3" name="content" placeholder="Quelques mots pour présenter le support…" /></label>
                  <label className="field-label">Notions <span className="font-normal text-slate-500">(séparées par des virgules)</span><input className="input-field" name="notions" placeholder="Équations, fonctions…" /></label>
                  <label className="field-label">Fichier du cours<input onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)} className="input-field h-auto cursor-pointer py-3 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-50 file:px-3 file:py-2 file:text-sm file:font-bold file:text-teal-800" type="file" name="file" accept="application/pdf,image/jpeg,image/png,image/webp,image/gif" required /><span className="text-xs font-normal text-slate-500">PDF, JPG, PNG, WEBP ou GIF.</span></label>
                  {selectedFile && filePreviewUrl && (
                    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
                      <div className="aspect-[16/9] max-h-64 overflow-hidden bg-white">
                        {selectedFile.type === 'application/pdf'
                          ? <iframe title={`Aperçu de ${selectedFile.name}`} src={`${filePreviewUrl}#page=1&toolbar=0&navpanes=0`} className="h-full min-h-48 w-full border-0" />
                          : <Image src={filePreviewUrl} alt={`Aperçu de ${selectedFile.name}`} width={720} height={420} unoptimized className="h-full w-full object-contain" />}
                      </div>
                      <div className="border-t border-slate-200 px-4 py-3">
                        <p className="truncate text-sm font-bold text-slate-800">{selectedFile.name}</p>
                        <p className="mt-1 text-xs text-slate-500">{selectedFile.type === 'application/pdf' ? 'Couverture du PDF' : 'Aperçu de l’image'} · {(selectedFile.size / (1024 * 1024)).toFixed(1)} Mo</p>
                      </div>
                    </div>
                  )}
                  <button type="submit" disabled={isUploadingCourse} className="btn-primary w-full"><Plus size={19} aria-hidden="true" />{isUploadingCourse ? 'Envoi du support…' : 'Ajouter le cours'}</button>
                </form>
              </section>
              <section className="space-y-4">
                <div><h2 className="text-xl font-black">Supports partagés</h2><p className="mt-1 text-sm text-slate-600">Ces documents sont visibles dans l’espace des étudiants connectés.</p></div>
                {data.courses.length === 0 ? <div className="card py-14 text-center"><BookOpen size={34} className="mx-auto mb-3 text-slate-300" aria-hidden="true" /><h3 className="font-bold">Aucun cours partagé</h3></div> : data.courses.map((course) => (
                  <article key={course.id} className="card overflow-hidden">
                    {course.resourceUrl && <a href={course.resourceUrl} target="_blank" rel="noreferrer" className="block aspect-[16/8] overflow-hidden bg-slate-100" aria-label={`Voir le support ${course.title}`}>
                      {course.resourceType === 'image'
                        ? <Image src={course.resourceUrl} alt={`Couverture : ${course.title}`} width={720} height={360} unoptimized className="h-full w-full object-cover" />
                        : <iframe title={`Couverture : ${course.title}`} src={`${course.resourceUrl}#page=1&toolbar=0&navpanes=0`} loading="lazy" className="pointer-events-none h-full w-full border-0 bg-white" />}
                    </a>}
                    <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold uppercase tracking-wider text-teal-800">{course.subject} · {course.resourceType?.toUpperCase() || 'SUPPORT'}</p>
                        <h3 className="mt-1 font-extrabold">{course.title}</h3>
                        {course.content && <p className="mt-2 text-sm leading-6 text-slate-600">{course.content}</p>}
                        <p className="mt-2 truncate text-xs text-slate-500">{course.resourceName || 'Support de cours'}</p>
                      </div>
                      {course.resourceUrl && <a href={course.resourceUrl} target="_blank" rel="noreferrer" className="btn-secondary shrink-0"><ArrowUpRight size={17} aria-hidden="true" />Aperçu</a>}
                    </div>
                  </article>
                ))}
              </section>
            </div>
          )}
        </main>
      </div>
      {selectedStudent && (
        <dialog
          ref={studentProfileDialogRef}
          onClose={() => setSelectedStudent(null)}
          onClick={(event) => { if (event.target === event.currentTarget) studentProfileDialogRef.current?.close(); }}
          aria-labelledby="student-profile-title"
          aria-describedby="student-profile-description"
          className="m-auto max-h-[90dvh] w-[92vw] max-w-xl overflow-y-auto rounded-3xl border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
        >
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-5 sm:px-7">
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              {selectedStudent.avatarUrl
                ? <Image src={selectedStudent.avatarUrl} alt="" width={64} height={64} unoptimized className="h-14 w-14 shrink-0 rounded-2xl object-cover sm:h-16 sm:w-16" />
                : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-teal-50 text-xl font-black text-teal-800 sm:h-16 sm:w-16">{selectedStudent.firstName.slice(0, 1)}{selectedStudent.lastName.slice(0, 1)}</span>}
              <div className="min-w-0">
                <p className="text-xs font-extrabold uppercase tracking-wider text-teal-700">Profil étudiant</p>
                <h2 id="student-profile-title" className="mt-1 break-words text-xl font-black tracking-tight sm:text-2xl">{selectedStudent.firstName} {selectedStudent.lastName}</h2>
                <p id="student-profile-description" className="mt-1 text-sm text-slate-500">Informations du compte et résultats enregistrés.</p>
              </div>
            </div>
            <button type="button" onClick={() => studentProfileDialogRef.current?.close()} aria-label="Fermer le profil" className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-teal-100">
              <X size={20} aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-5 px-5 py-5 sm:px-7 sm:py-6">
            <dl className="grid gap-3 sm:grid-cols-2">
              <div className="min-w-0 rounded-2xl bg-slate-50 p-4">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><Mail size={15} aria-hidden="true" />Adresse e-mail</dt>
                <dd className="mt-2 break-all text-sm font-semibold text-slate-900"><a href={`mailto:${selectedStudent.email}`} className="rounded-sm underline decoration-slate-300 underline-offset-4 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600">{selectedStudent.email}</a></dd>
              </div>
              <div className="min-w-0 rounded-2xl bg-slate-50 p-4">
                <dt className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500"><School size={15} aria-hidden="true" />Classe</dt>
                <dd className="mt-2 break-words text-sm font-semibold text-slate-900">{selectedStudent.className || 'Non renseignée'}</dd>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Type de compte</dt>
                <dd className="mt-2 text-sm font-semibold text-slate-900">{selectedStudent.role === 'student' ? 'Étudiant' : 'Administrateur'}</dd>
              </div>
              <div className="rounded-2xl bg-slate-50 p-4">
                <dt className="text-xs font-bold uppercase tracking-wide text-slate-500">Identifiant</dt>
                <dd className="mt-2 break-all font-mono text-xs font-semibold text-slate-700">{selectedStudent.id}</dd>
              </div>
            </dl>

            <section aria-labelledby="student-results-title">
              <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
                <div><h3 id="student-results-title" className="font-extrabold">Résultats récents</h3><p className="mt-1 text-xs text-slate-500">{selectedStudentScores.length} évaluation{selectedStudentScores.length === 1 ? '' : 's'} enregistrée{selectedStudentScores.length === 1 ? '' : 's'}</p></div>
                {selectedStudentAverage !== null && <span className="rounded-full bg-teal-50 px-3 py-1.5 text-sm font-extrabold text-teal-800">Moyenne {selectedStudentAverage} %</span>}
              </div>
              {selectedStudentScores.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-center text-sm text-slate-500">Aucun résultat enregistré pour cet étudiant.</div>
              ) : (
                <ul className="space-y-2">
                  {selectedStudentScores.slice(0, 5).map((score) => (
                    <li key={score.id} className="flex flex-col gap-2 rounded-2xl border border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{score.evaluationTitle}</p><p className="mt-1 text-xs text-slate-500">{new Date(score.completedAt).toLocaleDateString('fr-FR')}</p></div>
                      <span className="shrink-0 self-start rounded-full bg-slate-100 px-3 py-1.5 text-xs font-extrabold text-slate-700 sm:self-auto">{score.score}/{score.totalQuestions} · {score.totalQuestions ? Math.round(score.score / score.totalQuestions * 100) : 0} %</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </dialog>
      )}
    </div>
  );
}
