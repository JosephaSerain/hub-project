import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ApiError, appelerApi } from '../../../lib/api';
import { auth0 } from '../../../lib/auth0';
import type { Deploiement, Service } from '../../../lib/types';
import { BadgeStatut } from '../../components/badge-statut';

const COULEURS_DEPLOIEMENT = {
    SUCCES: 'text-green-700',
    ECHEC: 'text-red-700',
    EN_COURS: 'text-amber-700',
} as const;

export default async function DetailService({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    const session = await auth0.getSession();
    if (!session) redirect(`/auth/login?returnTo=/services/${id}`);

    const chemin = `/services/${encodeURIComponent(id)}`;

    // Les deux appels partent en parallèle : la page attend le plus lent, pas la somme des deux
    const [service, { deploiements }] = await Promise.all([
        appelerApi<Service>(chemin),
        appelerApi<{ deploiements: Deploiement[] }>(`${chemin}/deployments?limite=10`),
    ]).catch((erreur: unknown) => {
        if (erreur instanceof ApiError && erreur.status === 404) notFound();
        throw erreur;
    });

    return (
        <section className="space-y-8">
            <Link href="/services" className="text-sm text-slate-500 hover:underline">
                ← Retour au catalogue
            </Link>

            <header className="space-y-2">
                <div className="flex items-center gap-3">
                    <h1 className="text-2xl font-semibold">{service.nom}</h1>
                    <BadgeStatut statut={service.statut} />
                </div>
                <p className="text-slate-600">{service.description ?? 'Pas de description.'}</p>
                <dl className="flex gap-6 text-sm text-slate-500">
                    <div>
                        <dt className="inline">Équipe : </dt>
                        <dd className="inline font-medium text-slate-700">{service.equipe}</dd>
                    </div>
                    <div>
                        <dt className="inline">Version : </dt>
                        <dd className="inline font-medium text-slate-700">{service.versionCourante ?? '—'}</dd>
                    </div>
                </dl>
            </header>

            <div className="space-y-3">
                <h2 className="text-lg font-medium">Derniers déploiements</h2>
                {deploiements.length === 0 ? (
                    <p className="text-sm text-slate-500">Aucun déploiement.</p>
                ) : (
                    <table className="w-full overflow-hidden rounded-lg border border-slate-200 bg-white text-sm">
                        <thead className="bg-slate-50 text-left text-slate-500">
                            <tr>
                                <th className="px-4 py-2 font-medium">Version</th>
                                <th className="px-4 py-2 font-medium">Résultat</th>
                                <th className="px-4 py-2 font-medium">Par</th>
                                <th className="px-4 py-2 font-medium">Le</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                            {deploiements.map((d) => (
                                <tr key={d.id}>
                                    <td className="px-4 py-2 font-mono">{d.version}</td>
                                    <td className={`px-4 py-2 ${d.statutDeploiement ? COULEURS_DEPLOIEMENT[d.statutDeploiement] : ''}`}>
                                        {d.statutDeploiement ?? '—'}
                                    </td>
                                    <td className="px-4 py-2">{d.deployePar}</td>
                                    <td className="px-4 py-2">{new Date(d.deployeLe).toLocaleString('fr-FR')}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </section>
    );
}