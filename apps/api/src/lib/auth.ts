// L'authorizer JWT d'API Gateway transmet les claims du token à la Lambda.
// PIÈGE : pour une API HTTP, les claims de type tableau arrivent APLATIES en chaîne,
// par exemple permissions = "[services:admin services:read services:write]".
// On lit donc la claim « scope », qui est nativement une chaîne séparée par des espaces.
import type { APIGatewayProxyEventV2, APIGatewayProxyEventV2WithJWTAuthorizer } from 'aws-lambda';

// APIGatewayProxyEventV2 ne déclare pas « authorizer » : on accepte les deux types et on vérifie à l'exécution.
export function scopesDe(event: APIGatewayProxyEventV2 | APIGatewayProxyEventV2WithJWTAuthorizer): string[] {
    const contexte = event.requestContext as Partial<APIGatewayProxyEventV2WithJWTAuthorizer['requestContext']> | undefined;
    const scope = contexte?.authorizer?.jwt?.claims?.scope;
    return typeof scope === 'string' ? scope.split(' ').filter(Boolean) : [];
}