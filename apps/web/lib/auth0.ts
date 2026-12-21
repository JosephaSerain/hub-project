import { Auth0Client } from '@auth0/nextjs-auth0/server';

// Le domaine, le client, le secret et l'URL de l'app sont lus automatiquement dans les variables AUTH0_* et APP_BASE_URL
export const auth0 = new Auth0Client({
  authorizationParameters: {
    // Sans audience, Auth0 renverrait un token inutilisable par ton API AWS
    audience: process.env.AUTH0_AUDIENCE,
    scope: process.env.AUTH0_SCOPE,
  },
});
