import Link from 'next/link';
import { ArrowLeft, BookOpenCheck, WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f4f8f8] p-5">
      <section className="card w-full max-w-md p-7 text-center sm:p-10">
        <span className="mx-auto mb-5 grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-orange-700"><WifiOff size={26} aria-hidden="true" /></span>
        <h1 className="mb-3 text-2xl font-black text-slate-900">Connexion indisponible</h1>
        <p className="text-slate-600">Vos cours et votre historique déjà chargés restent accessibles depuis l’accueil.</p>
        <Link href="/" className="btn-primary mt-7 w-full"><ArrowLeft size={18} aria-hidden="true" /><BookOpenCheck size={18} aria-hidden="true" />Retour à mes cours</Link>
      </section>
    </main>
  );
}
