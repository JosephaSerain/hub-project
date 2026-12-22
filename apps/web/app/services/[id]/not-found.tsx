import Link from 'next/link';

export default function ServiceIntrouvable() {
    return (
        <section className="space-y-4">
            <h1 className="text-2xl font-semibold">Service introuvable</h1>
            <p className="text-slate-600">Ce service n’existe pas, ou il a été renommé.</p>
            <Link href="/services" className="text-sm font-medium hover:underline">
                ← Retour au catalogue
            </Link>
        </section>
    );
}