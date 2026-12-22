import { LIBELLES_STATUT, type Statut } from '../../lib/types';

const COULEURS: Record<Statut, string> = {
    production: 'bg-green-100 text-green-800',
    developpement: 'bg-blue-100 text-blue-800',
    deprecie: 'bg-slate-200 text-slate-700',
};

export function BadgeStatut({ statut }: { statut: Statut }) {
    return (
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${COULEURS[statut]}`}>
            {LIBELLES_STATUT[statut]}
        </span>
    );
}