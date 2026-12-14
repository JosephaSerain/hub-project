import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import { FilterCriteria, FilterRule, Runtime, StartingPosition } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, StreamViewType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { Duration } from 'aws-cdk-lib';
import { EventBus, Rule } from 'aws-cdk-lib/aws-events';
import { SqsQueue } from 'aws-cdk-lib/aws-events-targets';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { DynamoEventSource, SqsDlq, SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const helloFn = new NodejsFunction(this, 'HelloFunction', {
      entry: path.join(__dirname, '../src/handlers/hello.ts'),
      runtime: Runtime.NODEJS_24_X,
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
    });

    const api = new HttpApi(this, 'DevHubApi');
    api.addRoutes({
      path: '/hello',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('HelloIntegration', helloFn),
    });

    // La table unique, avec PK / SK et deux index
    const table = new Table(this, 'DevHubTable', {
      partitionKey: { name: 'PK', type: AttributeType.STRING },
      sortKey: { name: 'SK', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      stream: StreamViewType.NEW_AND_OLD_IMAGES,
      timeToLiveAttribute: 'expireLe',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    table.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: AttributeType.STRING },
    });
    table.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: AttributeType.STRING },
    });

    const environment = { TABLE_NAME: table.tableName };
    const lambda = (id: string, fichier: string) =>
      new NodejsFunction(this, id, {
        entry: path.join(__dirname, `../src/handlers/${fichier}`),
        runtime: Runtime.NODEJS_24_X,
        environment,
      });

    const createFn = lambda('CreateServiceFunction', 'services/create.ts');
    const getFn = lambda('GetServiceFunction', 'services/get.ts');
    const listTeamServicesFn = lambda('ListTeamServicesFunction', 'teams/list-services.ts');

    table.grantWriteData(createFn);
    table.grantReadData(getFn);
    table.grantReadData(listTeamServicesFn);   // couvre aussi les index (GSI)

    api.addRoutes({
      path: '/services',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateServiceIntegration', createFn),
    });
    api.addRoutes({
      path: '/services/{id}',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetServiceIntegration', getFn),
    });
    api.addRoutes({
      path: '/teams/{equipe}/services',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListTeamServicesIntegration', listTeamServicesFn),
    });

    new cdk.CfnOutput(this, 'ApiUrl', { value: api.apiEndpoint });

    const createDeploymentFn = lambda('CreateDeploymentFunction', 'deployments/create.ts');
    const listDeploymentsFn = lambda('ListDeploymentsFunction', 'deployments/list.ts');

    table.grantWriteData(createDeploymentFn);
    table.grantReadData(listDeploymentsFn);

    api.addRoutes({
      path: '/services/{id}/deployments',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('CreateDeploymentIntegration', createDeploymentFn),
    });
    api.addRoutes({
      path: '/services/{id}/deployments',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListDeploymentsIntegration', listDeploymentsFn),
    });

    const updateStatusFn = lambda('UpdateServiceStatusFunction', 'services/update-status.ts');
    const listStatusServicesFn = lambda('ListStatusServicesFunction', 'statuses/list-services.ts');

    table.grantWriteData(updateStatusFn);
    table.grantReadData(listStatusServicesFn);

    api.addRoutes({
      path: '/services/{id}/statut',
      methods: [HttpMethod.PATCH],
      integration: new HttpLambdaIntegration('UpdateServiceStatusIntegration', updateStatusFn),
    });
    api.addRoutes({
      path: '/statuts/{statut}/services',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListStatusServicesIntegration', listStatusServicesFn),
    });
    const bus = new EventBus(this, 'DevHubBus', { eventBusName: 'devhub' });
    const dlqHistorique = new Queue(this, 'DlqHistorique', { retentionPeriod: cdk.Duration.days(14) });

    const historiserStatut = lambda('HistoriserStatutFunction', 'streams/historiser-statut.ts');
    // Moindre privilège : uniquement PutItem (la lecture du stream est accordée par DynamoEventSource)
    table.grant(historiserStatut, 'dynamodb:PutItem');
    historiserStatut.addEnvironment('EVENT_BUS_NAME', bus.eventBusName);
    bus.grantPutEventsTo(historiserStatut);

    historiserStatut.addEventSource(
      new DynamoEventSource(table, {
        startingPosition: StartingPosition.LATEST,
        batchSize: 10,
        retryAttempts: 3,
        bisectBatchOnError: true,
        reportBatchItemFailures: true,
        filters: [
          FilterCriteria.filter({
            eventName: FilterRule.isEqual('MODIFY'),
            dynamodb: { NewImage: { type: { S: FilterRule.isEqual('SERVICE') } } },
          }),
        ],
        onFailure: new SqsDlq(dlqHistorique),
      }),
    );

    // Notification des dépréciations : règle EventBridge → file SQS (avec DLQ) → Lambda
    const dlqNotifications = new Queue(this, 'DlqNotifications', { retentionPeriod: cdk.Duration.days(14) });
    const fileNotifications = new Queue(this, 'FileNotifications', {
      visibilityTimeout: cdk.Duration.seconds(30), // ≥ 6 × le timeout de la Lambda (3 s par défaut)
      deadLetterQueue: { queue: dlqNotifications, maxReceiveCount: 3 },
    });

    new Rule(this, 'ServiceDeprecieRule', {
      eventBus: bus,
      eventPattern: {
        source: ['devhub.services'],
        detailType: ['ServiceStatutChange'],
        detail: { nouveauStatut: ['deprecie'] },
      },
      targets: [new SqsQueue(fileNotifications)],
    });

    const notifierDepreciation = lambda('NotifierDepreciationFunction', 'events/notifier-depreciation.ts');
    notifierDepreciation.addEventSource(
      new SqsEventSource(fileNotifications, { batchSize: 10, reportBatchItemFailures: true }),
    );
    // Table dédiée à l'idempotence (format attendu par Powertools : clé « id », TTL « expiration »)
    const tableIdempotence = new Table(this, 'IdempotenceTable', {
      partitionKey: { name: 'id', type: AttributeType.STRING },
      billingMode: BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'expiration',
      removalPolicy: cdk.RemovalPolicy.DESTROY,
    });
    tableIdempotence.grantReadWriteData(notifierDepreciation);
    notifierDepreciation.addEnvironment('IDEMPOTENCY_TABLE_NAME', tableIdempotence.tableName);

    new cdk.CfnOutput(this, 'FileNotificationsUrl', { value: fileNotifications.queueUrl });
    new cdk.CfnOutput(this, 'DlqNotificationsUrl', { value: dlqNotifications.queueUrl });
  }
}