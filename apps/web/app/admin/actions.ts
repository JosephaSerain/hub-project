'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { ApiError, appelerApi } from '../../lib/api';
import { estAdmin } from '../../lib/droits';

const schema = z.object({
    id: z.string().regex(/^[a-z0-9-]{2,40}$/),
    revision: z.coerce.number().int().min(1),
});

export async function reactiverService(formData: FormData) {
    // Niveau 2 : l'action est un endpoint public, on revérifie le droit
    if (!(await estAdmin())) redirect('/admin?erreur=droits');

    const resultat = schema.safeParse(Object.fromEntries(formData));
    if (!resultat.success) redirect('/admin?erreur=invalide');
    const { id, revision } = resultat.data;

    let erreur: string | null = null;
    try {
        await appelerApi(`/services/${id}/statut`, {
            method: 'PATCH',
            body: JSON.stringify({ statut: 'developpement', revision }),
        });
    } catch (e) {
        if (e instanceof ApiError && e.status === 403) erreur = 'droits';
        else if (e instanceof ApiError && e.status === 409) erreur = 'conflit';
        else throw e;
    }

    revalidatePath('/admin');
    revalidatePath('/services');
    // Hors du try/catch, toujours
    redirect(erreur ? `/admin?erreur=${erreur}` : `/admin?reactive=${id}`);
}