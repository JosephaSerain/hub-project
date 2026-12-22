import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { appelerApi } from '../../lib/api';
import { auth0 } from '../../lib/auth0';
import { LIBELLES_STATUT, STATUTS, type Service, type Statut } from '../../lib/types';

export default async function Catalogue() {
    const session = await auth0.getSession();
    if (!session) redirect('/auth/login?returnTo=/services');

    return (
        <section className="space-y-8">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Catalogue des services</h1>
                <Link href="/services/nouveau" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700">
                    Nouveau service
                </Link>
            </div>
            {STATUTS.map((statut) => (
                <div key={statut} className="space-y-3">
                    <h2 className="text-lg font-medium">{LIBELLES_STATUT[statut]}</h2>
                    {/* Chaque section s'affiche dès que SA réponse arrive, sans attendre les autres */}
                    <Suspense fallback={<Squelette />}>
                        <ServicesParStatut statut={statut} />
                    </Suspense>
                </div>
            ))}
        </section>
    );
}

async function ServicesParStatut({ statut }: { statut: Statut }) {
    const { services } = await appelerApi<{ services: Service[]; curseur: string | null }>(
        `/statuts/${statut}/services`,
    );

    if (services.length === 0) {
        return <p className="text-sm text-slate-500">Aucun service.</p>;
    }

    return (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {services.map((service) => (
                <li key={service.id}>
                    <Link
                        href={`/services/${service.id}`}
                        className="flex items-center justify-between px-4 py-3 hover:bg-slate-50"
                    >
                        <span className="font-medium">{service.nom}</span>
                        <span className="text-sm text-slate-500">
                            {service.equipe} · {service.versionCourante ?? 'jamais déployé'}
                        </span>
                    </Link>
                </li>
            ))}
        </ul>
    );
}

function Squelette() {
    return <div className="h-24 animate-pulse rounded-lg bg-slate-200" />;
}