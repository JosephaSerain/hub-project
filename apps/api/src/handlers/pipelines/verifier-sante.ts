// Le nom de l'erreur est ce que Step Functions utilise dans Retry et Catch
class ServiceIndisponibleError extends Error {
    name = 'ServiceIndisponibleError';
}
class SanteKoError extends Error {
    name = 'SanteKoError';
}

type Entree = { serviceId: string; version: string; tentative: number };

// Simulation : un vrai pipeline appellerait l'endpoint /health du service déployé
export const handler = async ({ serviceId, version, tentative }: Entree) => {
    if (version.endsWith('-ko')) {
        throw new SanteKoError(`${serviceId} ${version} ne répond pas correctement`);
    }
    if (version.endsWith('-instable') && tentative < 2) {
        throw new ServiceIndisponibleError(`${serviceId} pas encore prêt (tentative ${tentative})`);
    }
    return { sain: true, verifieLe: new Date().toISOString() };
};