import { redirect } from 'next/navigation';
import { appelerApi } from '../../lib/api';
import { auth0 } from '../../lib/auth0';
import { estAdmin } from '../../lib/droits';
import type { Service } from '../../lib/types';
import { reactiverService } from './actions';

const MESSAGES: Record<string, string> = {
    droits: 'Tu n’as pas le droit d’administrer le catalogue.',
    conflit: 'Ce service a été modifié entre-temps : la liste a été rafraîchie, réessaie.',
    invalide: 'Requête invalide.',
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function Administration({ searchParams }: Props) {
    const session = await auth0.getSession();
    if (!session) redirect('/auth/login?returnTo=/admin');

    // Niveau 2 : contrôle AVANT toute lecture de données
    if (!(await estAdmin())) {
        return (
            <section className="space-y-3">
                <h1 className="text-2xl font-semibold">Accès refusé</h1>
                <p className="text-slate-600">
                    Cette page est réservée aux administrateurs du catalogue (permission <code>services:admin</code>).
                </p>
            </section>
        );
    }

    const { erreur, reactive } = await searchParams;
    const { services } = await appelerApi<{ services: Service[] }>('/statuts/deprecie/services');

    return (
        <section className="space-y-6">
            <h1 className="text-2xl font-semibold">Administration</h1>

            {typeof erreur === 'string' && MESSAGES[erreur] && (
                <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    {MESSAGES[erreur]}
                </p>
            )}
            {typeof reactive === 'string' && (
                <p role="status" className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">
                    {reactive} a été réactivé : il repart en développement.
                </p>
            )}

            <h2 className="text-lg font-medium">Services dépréciés</h2>
            {services.length === 0 ? (
                <p className="text-sm text-slate-500">Aucun service déprécié.</p>
            ) : (
                <ul className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white">
                    {services.map((service) => (
                        <li key={service.id} className="flex items-center justify-between px-4 py-3">
                            <span>
                                <span className="font-medium">{service.nom}</span>
                                <span className="ml-3 text-sm text-slate-500">{service.equipe}</span>
                            </span>
                            <form action={reactiverService}>
                                <input type="hidden" name="id" value={service.id} />
                                <input type="hidden" name="revision" value={service.revision ?? ''} />
                                <button
                                    type="submit"
                                    disabled={!service.revision}
                                    title={service.revision ? undefined : 'Service sans révision : à migrer'}
                                    className="rounded-md border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-50"
                                >
                                    Réactiver
                                </button>
                            </form>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}