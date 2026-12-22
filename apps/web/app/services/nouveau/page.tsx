import Link from 'next/link';
import { redirect } from 'next/navigation';
import { auth0 } from '../../../lib/auth0';
import { FormulaireService } from './formulaire';

export default async function NouveauService() {
    const session = await auth0.getSession();
    if (!session) redirect('/auth/login?returnTo=/services/nouveau');

    return (
        <section className="space-y-6">
            <Link href="/services" className="text-sm text-slate-500 hover:underline">
                ← Retour au catalogue
            </Link>
            <h1 className="text-2xl font-semibold">Nouveau service</h1>
            <FormulaireService />
        </section>
    );
}