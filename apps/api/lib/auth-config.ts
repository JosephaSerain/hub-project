// L'émetteur et l'audience ne sont pas des secrets : ils sont écrits dans chaque token
export const auth0Config = {
    // Le « / » final est indispensable : il doit correspondre EXACTEMENT à la claim iss
    issuer: 'https://dev-vkrty7dw6ugsappf.us.auth0.com/',
    audience: 'https://api.devhub',
};

export const SCOPES = {
    lecture: ['services:read'],
    ecriture: ['services:write'],
};