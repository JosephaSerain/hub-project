import 'server-only'; // ce fichier manipule l'access token : interdit côté navigateur
import { auth0 } from './auth0';

export class ApiError extends Error {
    readonly status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

export async function appelerApi<T>(chemin: string, init: RequestInit = {}): Promise<T> {
    // Le SDK renouvelle l'access token avec le refresh token s'il a expiré
    const { token } = await auth0.getAccessToken();

    const reponse = await fetch(`${process.env.API_URL}${chemin}`, {
        ...init,
        headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
        },
        cache: 'no-store', // données lues avec les droits de l'utilisateur : pas de cache partagé
    });

    if (!reponse.ok) {
        throw new ApiError(reponse.status, `API ${init.method ?? 'GET'} ${chemin} → ${reponse.status}`);
    }
    return (await reponse.json()) as T;
}