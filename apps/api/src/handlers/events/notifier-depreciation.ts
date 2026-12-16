import { BatchProcessor, EventType, processPartialResponse } from '@aws-lambda-powertools/batch';
import { IdempotencyConfig, makeIdempotent } from '@aws-lambda-powertools/idempotency';
import { DynamoDBPersistenceLayer } from '@aws-lambda-powertools/idempotency/dynamodb';
import { Logger } from '@aws-lambda-powertools/logger';
import type { Context, EventBridgeEvent, SQSEvent, SQSRecord } from 'aws-lambda';
import { Metrics, MetricUnit } from '@aws-lambda-powertools/metrics';

const metrics = new Metrics({ namespace: 'DevHub', serviceName: 'devhub-notifications' });

type StatutChange = {
    serviceId: string;
    ancienStatut: string;
    nouveauStatut: string;
    revision: number;
    changeLe: string;
};

const logger = new Logger({ serviceName: 'devhub-notifications' });
const processor = new BatchProcessor(EventType.SQS);

const config = new IdempotencyConfig({
    // Clé MÉTIER : le même changement de statut, quel que soit le message qui le transporte
    eventKeyJmesPath: '[serviceId, revision]',
    expiresAfterSeconds: 24 * 60 * 60,
});

const notifier = makeIdempotent(
    async (changement: StatutChange) => {
        // Plus tard : Slack, e-mail… C'est l'effet de bord qu'on ne veut produire qu'une fois
        logger.info('Service déprécié : prévenir les équipes consommatrices', {
            serviceId: changement.serviceId,
            revision: changement.revision,
        });
        metrics.addMetric('NotificationsDepreciation', MetricUnit.Count, 1);
        return { notifie: true };
    },
    {
        persistenceStore: new DynamoDBPersistenceLayer({ tableName: process.env.IDEMPOTENCY_TABLE_NAME! }),
        config,
    },
);

const traiterMessage = async (record: SQSRecord) => {
    const evenement = JSON.parse(record.body) as EventBridgeEvent<'ServiceStatutChange', StatutChange>;
    if (!evenement.detail?.serviceId) throw new Error('Événement sans serviceId');
    await notifier(evenement.detail);
};

export const handler = async (event: SQSEvent, context: Context) => {
    logger.addContext(context);
    config.registerLambdaContext(context);
    metrics.captureColdStartMetric(); // métrique ColdStart, émise seulement au premier appel d'un environnement
    try {
        return await processPartialResponse(event, traiterMessage, processor);
    } finally {
        metrics.publishStoredMetrics(); // écrit la ligne EMF, même si le lot échoue
    }
};