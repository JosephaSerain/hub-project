'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ApiError, appelerApi } from '../../../lib/api';
import { auth0 } from '../../../lib/auth0';

const slug = z
    .string()
    .regex(/^[a-z0-9-]{2,40}$/, 'Entre 2 et 40 caractères : lettres minuscules, chiffres et tirets');

// Même règles que l'API : on refuse tôt, sans appel réseau inutile (mais l'API revalide quand même)
const schema = z.object({
    nom: slug,
    equipe: slug,
    description: z.string().max(280, '280 caractères maximum').optional(),
    statut: z.enum(['developpement', 'production', 'deprecie']).default('developpement'),
});

type Champ = keyof z.infer<typeof schema>;

export type EtatFormulaire = {
    erreurs?: Partial<Record<Champ, string[]>>;
    message?: string;
    valeurs?: Record<string, string>;
};

export async function creerService(_etat: EtatFormulaire, formData: FormData): Promise<EtatFormulaire> {
    // Une Server Action est un endpoint public : on revérifie TOUT, même si la page l'a déjà fait
    const session = await auth0.getSession();
    if (!session) redirect('/auth/login?returnTo=/services/nouveau');

    const valeurs = Object.fromEntries(formData) as Record<string, string>;
    const resultat = schema.safeParse({ ...valeurs, description: valeurs.description || undefined });
    if (!resultat.success) {
        return { erreurs: z.flattenError(resultat.error).fieldErrors, valeurs };
    }

    try {
        await appelerApi('/services', { method: 'POST', body: JSON.stringify(resultat.data) });
    } catch (erreur) {
        if (erreur instanceof ApiError && erreur.status === 409) {
            return { erreurs: { nom: ['Un service porte déjà ce nom'] }, valeurs };
        }
        if (erreur instanceof ApiError && erreur.status === 403) {
            return { message: 'Tu n’as pas le droit de créer un service.', valeurs };
        }
        throw erreur;
    }

    // HORS du try/catch : redirect() fonctionne en levant une exception
    revalidatePath('/services');
    redirect(`/services/${resultat.data.nom}`);
}