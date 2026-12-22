'use client';

import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';
import { creerService, type EtatFormulaire } from './actions';

const etatInitial: EtatFormulaire = {};

export function FormulaireService() {
    const [etat, action] = useActionState(creerService, etatInitial);

    return (
        <form action={action} className="max-w-xl space-y-5 rounded-lg border border-slate-200 bg-white p-6">
            {etat.message && (
                <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    {etat.message}
                </p>
            )}

            <Champ
                nom="nom"
                libelle="Nom du service"
                aide="Identifiant unique, par exemple : notifications"
                defaut={etat.valeurs?.nom}
                erreurs={etat.erreurs?.nom}
            />
            <Champ
                nom="equipe"
                libelle="Équipe propriétaire"
                aide="Par exemple : plateforme"
                defaut={etat.valeurs?.equipe}
                erreurs={etat.erreurs?.equipe}
            />
            <Champ
                nom="description"
                libelle="Description (facultative)"
                defaut={etat.valeurs?.description}
                erreurs={etat.erreurs?.description}
            />

            <label className="block space-y-1">
                <span className="text-sm font-medium">Statut initial</span>
                <select
                    name="statut"
                    defaultValue={etat.valeurs?.statut ?? 'developpement'}
                    className="block w-full rounded-md border border-slate-300 px-3 py-2"
                >
                    <option value="developpement">En développement</option>
                    <option value="production">En production</option>
                </select>
            </label>

            <BoutonEnvoyer />
        </form>
    );
}

function Champ(props: { nom: string; libelle: string; aide?: string; defaut?: string; erreurs?: string[] }) {
    const idErreur = `${props.nom}-erreur`;
    return (
        <label className="block space-y-1">
            <span className="text-sm font-medium">{props.libelle}</span>
            <input
                name={props.nom}
                defaultValue={props.defaut}
                aria-invalid={Boolean(props.erreurs)}
                aria-describedby={props.erreurs ? idErreur : undefined}
                className="block w-full rounded-md border border-slate-300 px-3 py-2 aria-[invalid=true]:border-red-500"
            />
            {props.aide && !props.erreurs && <span className="text-xs text-slate-500">{props.aide}</span>}
            {props.erreurs && (
                <span id={idErreur} className="text-xs text-red-600">
                    {props.erreurs.join(', ')}
                </span>
            )}
        </label>
    );
}

function BoutonEnvoyer() {
    // useFormStatus lit l'état du <form> parent : il doit être dans un composant enfant
    const { pending } = useFormStatus();
    return (
        <button
            type="submit"
            disabled={pending}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm text-white hover:bg-slate-700 disabled:opacity-50"
        >
            {pending ? 'Création…' : 'Créer le service'}
        </button>
    );
}