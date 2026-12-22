'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { FILTRES_VIDES, type Filtres } from '../../lib/filtres';
import { LIBELLES_STATUT, STATUTS } from '../../lib/types';

export function FiltresCatalogue({ valeurs }: { valeurs: Filtres }) {
    const router = useRouter();
    const pathname = usePathname();
    const [enCours, demarrerTransition] = useTransition();
    const [filtres, setFiltres] = useState(valeurs);
    const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Si le composant disparaît pendant une attente, on annule la navigation prévue
    useEffect(() => () => clearTimeout(minuteur.current), []);

    function naviguer(suivants: Filtres) {
        const parametres = new URLSearchParams();
        for (const [cle, valeur] of Object.entries(suivants)) {
            if (valeur) parametres.set(cle, valeur);
        }
        const requete = parametres.toString();
        // replace : pas une entrée d'historique par lettre tapée ; transition : l'ancien affichage reste visible
        demarrerTransition(() => {
            router.replace(requete ? `${pathname}?${requete}` : pathname, { scroll: false });
        });
    }

    function changer(cle: keyof Filtres, valeur: string, delai = 0) {
        const suivants = { ...filtres, [cle]: valeur };
        setFiltres(suivants);
        clearTimeout(minuteur.current); // debounce : chaque frappe repousse la navigation
        if (delai > 0) {
            minuteur.current = setTimeout(() => naviguer(suivants), delai);
        } else {
            naviguer(suivants);
        }
    }

    function reinitialiser() {
        clearTimeout(minuteur.current);
        setFiltres(FILTRES_VIDES);
        naviguer(FILTRES_VIDES);
    }

    return (
        <form
            role="search"
            onSubmit={(e) => e.preventDefault()}
            className="flex flex-wrap items-end gap-4 rounded-lg border border-slate-200 bg-white p-4"
        >
            <label className="flex-1 space-y-1">
                <span className="text-sm font-medium">Nom</span>
                <input
                    type="search"
                    value={filtres.q}
                    onChange={(e) => changer('q', e.target.value, 300)}
                    placeholder="ex. paiement"
                    className="block w-full rounded-md border border-slate-300 px-3 py-2"
                />
            </label>

            <label className="space-y-1">
                <span className="text-sm font-medium">Équipe</span>
                <input
                    value={filtres.equipe}
                    onChange={(e) => changer('equipe', e.target.value, 400)}
                    placeholder="ex. ecommerce"
                    className="block w-44 rounded-md border border-slate-300 px-3 py-2"
                />
            </label>

            <label className="space-y-1">
                <span className="text-sm font-medium">Statut</span>
                <select
                    value={filtres.statut}
                    onChange={(e) => changer('statut', e.target.value)} // pas de debounce : un seul choix
                    className="block rounded-md border border-slate-300 px-3 py-2"
                >
                    <option value="">Tous</option>
                    {STATUTS.map((statut) => (
                        <option key={statut} value={statut}>
                            {LIBELLES_STATUT[statut]}
                        </option>
                    ))}
                </select>
            </label>

            <button type="button" onClick={reinitialiser} className="px-2 py-2 text-sm text-slate-500 hover:underline">
                Réinitialiser
            </button>

            <span aria-live="polite" className="w-24 text-sm text-slate-500">
                {enCours ? 'Recherche…' : ''}
            </span>
        </form>
    );
}