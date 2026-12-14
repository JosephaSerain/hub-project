import { randomUUID } from 'node:crypto';
import { SFNClient, StartExecutionCommand } from '@aws-sdk/client-sfn';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { z } from 'zod';
import { json } from '../../lib/http';

const stepFunctions = new SFNClient({});

const schema = z.object({
    // SemVer avec suffixe optionnel (ex. 1.4.0-instable)
    version: z.string().regex(/^\d+\.\d+\.\d+(-[a-z0-9.]+)?$/),
    deployePar: z.string().regex(/^[a-z0-9-]{2,40}$/),
});

export const handler = async (event: APIGatewayProxyEventV2) => {
    const serviceId = event.pathParameters?.id;

    let corps: unknown;
    try {
        corps = JSON.parse(event.body ?? '{}');
    } catch {
        return json(400, { erreur: 'Corps JSON invalide' });
    }

    const resultat = schema.safeParse(corps);
    if (!serviceId || !resultat.success) {
        return json(400, { erreur: 'Requête invalide', details: resultat.error?.issues });
    }

    const deploiementId = randomUUID().slice(0, 8);
    const demandeLe = new Date().toISOString();

    const execution = await stepFunctions.send(
        new StartExecutionCommand({
            stateMachineArn: process.env.STATE_MACHINE_ARN!,
            name: `${serviceId}-${deploiementId}`, // nom unique = protection contre un double démarrage
            input: JSON.stringify({ serviceId, deploiementId, demandeLe, ...resultat.data }),
        }),
    );

    // 202 Accepted : la demande est prise en compte, le résultat arrivera plus tard
    return json(202, { deploiementId, executionArn: execution.executionArn });
};