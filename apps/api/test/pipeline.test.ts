import { mockClient } from 'aws-sdk-client-mock';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { handler as demarrer } from '../src/handlers/pipelines/demarrer';
import { handler as verifierSante } from '../src/handlers/pipelines/verifier-sante';

const sfnMock = mockClient(SFNClient);

const requete = (body: unknown) =>
    ({ pathParameters: { id: 'catalogue' }, body: JSON.stringify(body) }) as unknown as APIGatewayProxyEventV2;

const appeler = async (event: APIGatewayProxyEventV2) =>
    (await demarrer(event)) as { statusCode: number; body: string };

describe('POST /services/{id}/pipelines', () => {
    beforeEach(() => {
        sfnMock.reset();
        sfnMock.on(StartExecutionCommand).resolves({ executionArn: 'arn:execution', startDate: new Date() });
    });

    it('démarre une exécution nommée et renvoie 202', async () => {
        const res = await appeler(requete({ version: '1.3.0', deployePar: 'josepha' }));

        expect(res.statusCode).toBe(202);
        const input = sfnMock.commandCalls(StartExecutionCommand)[0].args[0].input;
        expect(input.stateMachineArn).toBe(process.env.STATE_MACHINE_ARN);
        expect(input.name).toMatch(/^catalogue-[0-9a-f]{8}$/);
        expect(JSON.parse(input.input!)).toMatchObject({ serviceId: 'catalogue', version: '1.3.0', deployePar: 'josepha' });
    });

    it('accepte une version avec suffixe', async () => {
        const res = await appeler(requete({ version: '1.4.0-instable', deployePar: 'josepha' }));

        expect(res.statusCode).toBe(202);
    });

    it('refuse une version invalide sans démarrer d’exécution', async () => {
        const res = await appeler(requete({ version: 'v1', deployePar: 'josepha' }));

        expect(res.statusCode).toBe(400);
        expect(sfnMock.commandCalls(StartExecutionCommand)).toHaveLength(0);
    });
});

describe('Vérification de santé (tâche du pipeline)', () => {
    it('déclare sain un déploiement normal', async () => {
        await expect(verifierSante({ serviceId: 'catalogue', version: '1.3.0', tentative: 0 })).resolves.toMatchObject({ sain: true });
    });

    it('lève SanteKoError pour une version -ko (erreur définitive)', async () => {
        await expect(verifierSante({ serviceId: 'catalogue', version: '1.3.0-ko', tentative: 0 })).rejects.toMatchObject({ name: 'SanteKoError' });
    });

    it('lève ServiceIndisponibleError aux deux premières tentatives d’une version -instable', async () => {
        for (const tentative of [0, 1]) {
            await expect(verifierSante({ serviceId: 'catalogue', version: '1.4.0-instable', tentative })).rejects.toMatchObject({ name: 'ServiceIndisponibleError' });
        }
    });

    it('réussit à la troisième tentative', async () => {
        await expect(verifierSante({ serviceId: 'catalogue', version: '1.4.0-instable', tentative: 2 })).resolves.toMatchObject({ sain: true });
    });
});