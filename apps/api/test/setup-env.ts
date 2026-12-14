process.env.TABLE_NAME = 'table-de-test';
process.env.EVENT_BUS_NAME = 'bus-de-test';
process.env.IDEMPOTENCY_TABLE_NAME = 'idempotence-de-test';
process.env.POWERTOOLS_IDEMPOTENCY_DISABLED = 'true'; // tests unitaires : pas d'appel à la table d'idempotence
process.env.POWERTOOLS_LOG_LEVEL = 'SILENT';
