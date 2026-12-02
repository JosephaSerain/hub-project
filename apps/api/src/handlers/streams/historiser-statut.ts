import type { DynamoDBBatchResponse, DynamoDBStreamEvent } from 'aws-lambda';
import { ConditionalCheckFailedException, type AttributeValue } from '@aws-sdk/client-dynamodb';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { db, TABLE_NAME } from '../../lib/db';
import { cles } from '../../lib/keys';
import { EventBridgeClient, PutEventsCommand } from '@aws-sdk/client-eventbridge';

const eventBridge = new EventBridgeClient({});
const EVENT_BUS_NAME = process.env.EVENT_BUS_NAME!;

const DUREE_DE_VIE_SECONDES = 90 * 24 * 60 * 60;

// Les types d'aws-lambda et ceux du SDK décrivent le même format brut, mais TypeScript ne le sait pas
const lire = (image: unknown) => unmarshall((image ?? {}) as Record<string, AttributeValue>);

export const handler = async (event: DynamoDBStreamEvent): Promise<DynamoDBBatchResponse> => {
    const batchItemFailures: DynamoDBBatchResponse['batchItemFailures'] = [];

    for (const record of event.Records) {
        const avant = lire(record.dynamodb?.OldImage);
        const apres = lire(record.dynamodb?.NewImage);

        // Déploiement ou autre modification : le statut n'a pas changé
        if (!avant.statut || avant.statut === apres.statut) continue;

        try {
            try {
                await db.send(
                    new PutCommand({
                        TableName: TABLE_NAME,
                        Item: {
                            ...cles.historiqueStatut(apres.id, apres.revision),
                            type: 'HISTORIQUE_STATUT',
                            serviceId: apres.id,
                            ancienStatut: avant.statut,
                            nouveauStatut: apres.statut,
                            revision: apres.revision,
                            changeLe: apres.modifieLe,
                            expireLe: Math.floor(Date.parse(apres.modifieLe) / 1000) + DUREE_DE_VIE_SECONDES,
                        },
                        ConditionExpression: 'attribute_not_exists(PK)',
                    }),
                );
            } catch (erreur) {
                // Déjà historisé (rejeu) : on continue quand même vers la publication
                if (!(erreur instanceof ConditionalCheckFailedException)) throw erreur;
            }

            const resultat = await eventBridge.send(
                new PutEventsCommand({
                    Entries: [
                        {
                            EventBusName: EVENT_BUS_NAME,
                            Source: 'devhub.services',
                            DetailType: 'ServiceStatutChange',
                            Detail: JSON.stringify({
                                serviceId: apres.id,
                                ancienStatut: avant.statut,
                                nouveauStatut: apres.statut,
                                revision: apres.revision,
                                changeLe: apres.modifieLe,
                            }),
                        },
                    ],
                }),
            );
            // PutEvents répond 200 même si une entrée est refusée : il faut vérifier
            if (resultat.FailedEntryCount) {
                throw new Error(`PutEvents a refusé l'événement : ${resultat.Entries?.[0]?.ErrorCode}`);
            }
        } catch (erreur) {
            console.error('Échec de l’historisation', { sequence: record.dynamodb?.SequenceNumber, erreur });
            batchItemFailures.push({ itemIdentifier: record.dynamodb!.SequenceNumber! });
        }
    }

    return { batchItemFailures };
};