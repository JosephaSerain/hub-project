import 'server-only';
import { auth0 } from './auth0';

// Décoder le token sans vérifier sa signature est acceptable ICI :
// il vient de notre propre session chiffrée, obtenue directement auprès d'Auth0.
// Ce contrôle sert à l'affichage ; la vraie vérification reste celle de l'API.
export async function scopesUtilisateur(): Promise<string[]> {
    const session = await auth0.getSession();
    if (!session) return [];
    const { token } = await auth0.getAccessToken();
    const [, payload] = token.split('.');
    const claims = JSON.parse(Buffer.from(payload!, 'base64url').toString('utf8')) as { scope?: string };
    return claims.scope?.split(' ') ?? [];
}

export async function estAdmin(): Promise<boolean> {
    return (await scopesUtilisateur()).includes('services:admin');
}