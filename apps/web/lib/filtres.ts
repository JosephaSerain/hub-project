import { STATUTS, type Statut } from './types';

export type Filtres = {
    q: string;
    equipe: string;
    statut: Statut | '';
};

export const FILTRES_VIDES: Filtres = { q: '', equipe: '', statut: '' };

const SLUG = /^[a-z0-9-]{2,40}$/;

type Parametres = Record<string, string | string[] | undefined>;

const texte = (valeur: string | string[] | undefined) =>
    typeof valeur === 'string' ? valeur.trim().toLowerCase() : '';

// L'URL vient de l'utilisateur : tout ce qui n'est pas valide est ignoré
export function lireFiltres(parametres: Parametres): Filtres {
    const equipe = texte(parametres.equipe);
    const statut = texte(parametres.statut);
    return {
        q: texte(parametres.q).slice(0, 40),
        equipe: SLUG.test(equipe) ? equipe : '', // évite l'injection dans le chemin de l'API
        statut: (STATUTS as string[]).includes(statut) ? (statut as Statut) : '',
    };
}