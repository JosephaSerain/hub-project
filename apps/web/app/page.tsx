import { auth0 } from '../lib/auth0';

// Décode la partie centrale d'un JWT (affichage pédagogique uniquement : aucune vérification de signature)
function lireClaims(jwt: string) {
  const [, payload] = jwt.split('.');
  return JSON.parse(Buffer.from(payload!, 'base64url').toString('utf8')) as Record<string, unknown>;
}

export default async function Accueil() {
  const session = await auth0.getSession();

  if (!session) {
    return (
      <section className="space-y-3">
        <h1 className="text-2xl font-semibold">Bienvenue sur DevHub</h1>
        <p className="text-slate-600">Connecte-toi pour accéder au catalogue des services.</p>
      </section>
    );
  }

  // Côté serveur uniquement : le token ne part jamais dans le navigateur
  const { token } = await auth0.getAccessToken();
  const claims = lireClaims(token);

  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Bonjour {session.user.given_name ?? session.user.name}</h1>

      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <h2 className="mb-3 font-medium">Ce que contient ton access token</h2>
        <dl className="grid grid-cols-[10rem_1fr] gap-y-2 text-sm">
          <dt className="text-slate-500">Émetteur (iss)</dt>
          <dd className="font-mono">{String(claims.iss)}</dd>
          <dt className="text-slate-500">Audience (aud)</dt>
          <dd className="font-mono">{JSON.stringify(claims.aud)}</dd>
          <dt className="text-slate-500">Scopes</dt>
          <dd className="font-mono">{String(claims.scope)}</dd>
          <dt className="text-slate-500">Permissions</dt>
          <dd className="font-mono">{JSON.stringify(claims.permissions ?? [])}</dd>
          <dt className="text-slate-500">Expire le</dt>
          <dd className="font-mono">{new Date(Number(claims.exp) * 1000).toLocaleString('fr-FR')}</dd>
        </dl>
      </div>
    </section>
  );
}