import { ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { z } from 'zod';
import { scopesDe } from '../../lib/auth';
import { db, TABLE_NAME } from '../../lib/db';
import { json } from '../../lib/http';
import { cles, sansCles } from '../../lib/keys';

const schema = z.object({
    statut: z.enum(['developpement', 'production', 'deprecie']),
    revision: z.number().int().min(1),
});

export const handler = async (event: APIGatewayProxyEventV2) => {
    const id = event.pathParameters?.id;

    let corps: unknown;
    try {
        corps = JSON.parse(event.body ?? '{}');
    } catch {
        return json(400, { error: 'Corps JSON invalide' });
    }
    const resultat = schema.safeParse(corps);
    if (!id || !resultat.success) {
        return json(400, { error: 'Requête invalide', details: resultat.error?.issues });
    }

    const { statut, revision } = resultat.data;
    // Règle métier : seul un administrateur peut faire sortir un service de l'état « déprécié »
    const estAdmin = scopesDe(event).includes('services:admin');
    const maintenant = new Date().toISOString();
    const gsi2 = cles.serviceParStatut(statut, maintenant, id);

    try {
        const { Attributes } = await db.send(
            new UpdateCommand({
                TableName: TABLE_NAME,
                Key: cles.service(id),
                UpdateExpression:
                    'SET statut = :statut, GSI2PK = :gsi2pk, GSI2SK = :gsi2sk, modifieLe = :maintenant, revision = revision + :un',
                // Vérification atomique : verrouillage optimiste + règle d'administration dans la même condition
                ConditionExpression: estAdmin ? 'revision = :revisionLue' : 'revision = :revisionLue AND statut <> :deprecie',
                ExpressionAttributeValues: {
                    ':statut': statut,
                    ':gsi2pk': gsi2.GSI2PK,
                    ':gsi2sk': gsi2.GSI2SK,
                    ':maintenant': maintenant,
                    ':un': 1,
                    ':revisionLue': revision,
                    ...(estAdmin ? {} : { ':deprecie': 'deprecie' }),
                },
                ReturnValues: 'ALL_NEW',
                ReturnValuesOnConditionCheckFailure: 'ALL_OLD',
            }),
        );
        return json(200, sansCles(Attributes!));
    } catch (erreur) {
        if (!(erreur instanceof ConditionalCheckFailedException)) throw erreur;
        if (!erreur.Item) return json(404, { error: 'Service introuvable' });

        const actuel = unmarshall(erreur.Item);
        // Bonne révision, mais service déprécié : c'est la règle d'administration qui a refusé
        if (!estAdmin && actuel.statut === 'deprecie' && actuel.revision === revision) {
            return json(403, { error: 'Seul un administrateur peut réactiver un service déprécié' });
        }
        return json(409, {
            error: 'Le service a été modifié entre-temps. Relisez-le avant de réessayer.',
            revisionActuelle: actuel.revision,
        });
    }
};