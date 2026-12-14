import type { Context, SQSEvent, SQSRecord } from 'aws-lambda';
import { handler } from '../src/handlers/events/notifier-depreciation';

const contexte = {
    functionName: 'test',
    awsRequestId: 'req-1',
    getRemainingTimeInMillis: () => 3000,
} as unknown as Context;

const message = (id: string, body: string) =>
    ({ messageId: id, body, attributes: { ApproximateReceiveCount: '1' } }) as unknown as SQSRecord;

const lot = (...records: SQSRecord[]): SQSEvent => ({ Records: records });

const evenementValide = JSON.stringify({
    id: 'evt-1',
    'detail-type': 'ServiceStatutChange',
    source: 'devhub.services',
    detail: { serviceId: 'panier', ancienStatut: 'production', nouveauStatut: 'deprecie', revision: 6, changeLe: '2026-12-14T09:00:00.000Z' },
});

describe('Notification de dépréciation (SQS + Powertools)', () => {
    it('traite un lot valide sans échec', async () => {
        const res = await handler(lot(message('m1', evenementValide)), contexte);

        expect(res.batchItemFailures).toEqual([]);
    });

    it('ne signale que les messages invalides d’un lot', async () => {
        const res = await handler(
            lot(message('m1', evenementValide), message('m2', 'pas du json'), message('m3', '{"detail":{}}')),
            contexte,
        );

        expect(res.batchItemFailures).toEqual([{ itemIdentifier: 'm2' }, { itemIdentifier: 'm3' }]);
    });

    it('fait échouer tout le lot si tous les messages sont invalides', async () => {
        await expect(handler(lot(message('m1', 'pas du json')), contexte)).rejects.toThrow();
    });
});