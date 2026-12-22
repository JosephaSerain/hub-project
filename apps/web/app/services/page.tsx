import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { appelerApi } from '../../lib/api';
import { auth0 } from '../../lib/auth0';
import { lireFiltres } from '../../lib/filtres';
import { LIBELLES_STATUT, STATUTS, type Service, type Statut } from '../../lib/types';
import { BadgeStatut } from '../components/badge-statut';
import { FiltresCatalogue } from './filtres';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Catalogue({ searchParams }: Props) {
    const session = await auth0.getSession();
    if (!session) redirect('/auth/login?returnTo=/services');

    const filtres = lireFiltres(await searchParams);
    const statuts = filtres.statut ? [filtres.statut] : STATUTS;

    return (
        <section className="space-y-8">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-semibold">Catalogue des services</h1>
                <Link href="/services/nouveau" className="rounded-md bg-slate-900 px-3 py-1.5 text-sm text-white hover:bg-slate-700">
                    Nouveau service
                </Link>
            </div>

            <FiltresCatalogue valeurs={filtres} />

            {filtres.equipe ? (
                // Une équipe est choisie : un seul appel, sur GSI1
                <div className="space-y-3">
                    <h2 className="text-lg font-medium">Équipe {filtres.equipe}</h2>
                    <Suspense fallback={<Squelette />}>
                        <ServicesDeLEquipe equipe={filtres.equipe} statut={filtres.statut} q={filtres.q} />
                    </Suspense>
                </div>
            ) : (
                // Sinon : une section par statut, sur GSI2, en parallèle
                statuts.map((statut) => (
                    <div key={statut} className="space-y-3">
                        <h2 className="text-lg font-medium">{LIBELLES_STATUT[statut]}</h2>
                        <Suspense fallback={<Squelette />}>
                            <ServicesParStatut statut={statut} q={filtres.q} />
                        </Suspense>
                    </div>
                ))
            )}
        </section>
    );
}

type ReponseListe = { services: Service[]; curseur: string | null };

const correspond = (service: Service, q: string) => !q || service.nom.includes(q);

async function ServicesParStatut({ statut, q }: { statut: Statut; q: string }) {
    const { services } = await appelerApi<ReponseListe>(`/statuts/${statut}/services`);
    return <ListeServices services={services.filter((s) => correspond(s, q))} />;
}

async function ServicesDeLEquipe({ equipe, statut, q }: { equipe: string; statut: Statut | ''; q: string }) {
    const { services } = await appelerApi<ReponseListe>(`/teams/${equipe}/services`);
    const resultat = services.filter((s) => (!statut || s.statut === statut) && correspond(s, q));
    return <ListeServices services={resultat} avecStatut />;
}

function ListeServices({ services, avecStatut = false }: { services: Service[]; avecStatut?: boolean }) {
    if (services.length === 0) {
        return <p className="text-sm text-slate-500">Aucun service ne correspond.</p>;
    }
    return (
        <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
            {services.map((service) => (
                <li key={service.id}>
                    <Link href={`/services/${service.id}`} className="flex items-center justify-between px-4 py-3 hover:bg-slate-50">
                        <span className="flex items-center gap-3 font-medium">
                            {service.nom}
                            {avecStatut && <BadgeStatut statut={service.statut} />}
                        </span>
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