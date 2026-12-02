import type { SQSEvent, SQSRecord } from 'aws-lambda';
import { handler } from '../src/handlers/events/notifier-depreciation';

const message = (id: string, body: string) =>
    ({ messageId: id, body, attributes: { ApproximateReceiveCount: '1' } }) as unknown as SQSRecord;

const lot = (...records: SQSRecord[]): SQSEvent => ({ Records: records });

const evenementValide = JSON.stringify({
    id: 'evt-1',
    'detail-type': 'ServiceStatutChange',
    source: 'devhub.services',
    detail: { serviceId: 'panier', ancienStatut: 'production', nouveauStatut: 'deprecie', revision: 6, changeLe: '2026-12-02T09:00:00.000Z' },
});

describe('Notification de dépréciation (SQS)', () => {
    beforeEach(() => {
        jest.spyOn(console, 'log').mockImplementation(() => { });
        jest.spyOn(console, 'error').mockImplementation(() => { });
    });
    afterEach(() => jest.restoreAllMocks());

    it('traite un événement valide', async () => {
        const res = await handler(lot(message('m1', evenementValide)));

        expect(res.batchItemFailures).toEqual([]);
        expect(console.log).toHaveBeenCalledWith(expect.stringContaining('"serviceId":"panier"'));
    });

    it('ne signale que le message invalide d’un lot', async () => {
        const res = await handler(lot(message('m1', evenementValide), message('m2', 'pas du json')));

        expect(res.batchItemFailures).toEqual([{ itemIdentifier: 'm2' }]);
    });
});