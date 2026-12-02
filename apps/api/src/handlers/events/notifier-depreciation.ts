import type { EventBridgeEvent, SQSBatchResponse, SQSEvent } from 'aws-lambda';

type StatutChange = {
    serviceId: string;
    ancienStatut: string;
    nouveauStatut: string;
    revision: number;
    changeLe: string;
};

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
    const batchItemFailures: SQSBatchResponse['batchItemFailures'] = [];

    for (const message of event.Records) {
        const tentative = message.attributes.ApproximateReceiveCount;
        try {
            // Le corps du message SQS est l'événement EventBridge complet
            const evenement = JSON.parse(message.body) as EventBridgeEvent<'ServiceStatutChange', StatutChange>;
            if (!evenement.detail?.serviceId) throw new Error('Événement sans serviceId');

            // Plus tard : Slack, e-mail… Pour l'instant, un log structuré
            console.log(
                JSON.stringify({
                    message: 'Service déprécié : prévenir les équipes consommatrices',
                    serviceId: evenement.detail.serviceId,
                    revision: evenement.detail.revision,
                    evenementId: evenement.id,
                    tentative,
                }),
            );
        } catch (erreur) {
            console.error('Échec du traitement', { messageId: message.messageId, tentative, erreur });
            batchItemFailures.push({ itemIdentifier: message.messageId });
        }
    }

    return { batchItemFailures };
};