import * as path from 'node:path';
import * as cdk from 'aws-cdk-lib/core';
import { Construct } from 'constructs';
import { FilterCriteria, FilterRule, Runtime, StartingPosition, Tracing } from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import { HttpApi, HttpMethod, HttpNoneAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { AttributeType, BillingMode, StreamViewType, Table } from 'aws-cdk-lib/aws-dynamodb';
import { Duration } from 'aws-cdk-lib';
import { EventBus, Rule } from 'aws-cdk-lib/aws-events';
import { SqsQueue } from 'aws-cdk-lib/aws-events-targets';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { DynamoEventSource, SqsDlq, SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import { Alarm, ComparisonOperator, Dashboard, GraphWidget, type IMetric, Metric, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { HttpJwtAuthorizer } from 'aws-cdk-lib/aws-apigatewayv2-authorizers';
import { auth0Config, SCOPES } from './auth-config';

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    const helloFn = new NodejsFunction(this, 'HelloFunction', {
      entry: path.join(__dirname, '../src/handlers/hello.ts'),
      runtime: Runtime.NODEJS_24_X,
      memorySize: 256,
      timeout: cdk.Duration.seconds(10),
    });

    const authorizer = new HttpJwtAuthorizer('Auth0Authorizer', auth0Config.issuer, {
      jwtAudience: [auth0Config.audience],
    });

    // Par défaut, TOUTE route exige un token valide : on ne peut pas oublier d'en protéger une
    const api = new HttpApi(this, 'DevHubApi', { defaultAuthorizer: authorizer });
    api.addRoutes({
      path: '/hello',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('HelloIntegration', helloFn),
      authorizer: new HttpNoneAuthorizer(), // route publique, volontairement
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
        memorySize: 512, // plus de mémoire = plus de CPU : cold starts plus courts, coût quasi identique
        tracing: Tracing.ACTIVE, // X-Ray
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
      authorizationScopes: SCOPES.ecriture,
    });
    api.addRoutes({
      path: '/services/{id}',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('GetServiceIntegration', getFn),
      authorizationScopes: SCOPES.lecture,
    });
    api.addRoutes({
      path: '/teams/{equipe}/services',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListTeamServicesIntegration', listTeamServicesFn),
      authorizationScopes: SCOPES.lecture,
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
      authorizationScopes: SCOPES.ecriture,
    });
    api.addRoutes({
      path: '/services/{id}/deployments',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListDeploymentsIntegration', listDeploymentsFn),
      authorizationScopes: SCOPES.lecture,
    });

    const updateStatusFn = lambda('UpdateServiceStatusFunction', 'services/update-status.ts');
    const listStatusServicesFn = lambda('ListStatusServicesFunction', 'statuses/list-services.ts');

    table.grantWriteData(updateStatusFn);
    table.grantReadData(listStatusServicesFn);

    api.addRoutes({
      path: '/services/{id}/statut',
      methods: [HttpMethod.PATCH],
      integration: new HttpLambdaIntegration('UpdateServiceStatusIntegration', updateStatusFn),
      authorizationScopes: SCOPES.ecriture,
    });
    api.addRoutes({
      path: '/statuts/{statut}/services',
      methods: [HttpMethod.GET],
      integration: new HttpLambdaIntegration('ListStatusServicesIntegration', listStatusServicesFn),
      authorizationScopes: SCOPES.lecture,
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
    // ---------- Pipeline de déploiement (Step Functions) ----------
    const { JsonPath } = sfn;
    const texte = tasks.DynamoAttributeValue.fromString;
    const cleService = {
      PK: texte(JsonPath.format('SERVICE#{}', JsonPath.stringAt('$.serviceId'))),
      SK: texte('METADATA'),
    };
    const cleDeploiement = {
      PK: texte(JsonPath.format('SERVICE#{}', JsonPath.stringAt('$.serviceId'))),
      SK: texte(JsonPath.format('DEPLOY#{}#{}', JsonPath.stringAt('$.demandeLe'), JsonPath.stringAt('$.deploiementId'))),
    };

    const lireService = new tasks.DynamoGetItem(this, 'LireService', {
      table,
      key: cleService,
      resultPath: '$.service',
    });

    const enregistrer = new tasks.DynamoPutItem(this, 'EnregistrerDeploiement', {
      table,
      item: {
        ...cleDeploiement,
        type: texte('DEPLOIEMENT'),
        id: texte(JsonPath.stringAt('$.deploiementId')),
        service: texte(JsonPath.stringAt('$.serviceId')),
        version: texte(JsonPath.stringAt('$.version')),
        deployePar: texte(JsonPath.stringAt('$.deployePar')),
        deployeLe: texte(JsonPath.stringAt('$.demandeLe')),
        statutDeploiement: texte('EN_COURS'),
      },
      resultPath: JsonPath.DISCARD,
    });

    const attendre = new sfn.Wait(this, 'Attendre', {
      time: sfn.WaitTime.duration(cdk.Duration.seconds(5)),
    });

    const verifierSanteFn = lambda('VerifierSanteFunction', 'pipelines/verifier-sante.ts');
    const verifierSante = new tasks.LambdaInvoke(this, 'VerifierSante', {
      lambdaFunction: verifierSanteFn,
      payload: sfn.TaskInput.fromObject({
        serviceId: JsonPath.stringAt('$.serviceId'),
        version: JsonPath.stringAt('$.version'),
        tentative: JsonPath.numberAt('$$.State.RetryCount'), // $$ = l'objet de contexte de l'exécution
      }),
      payloadResponseOnly: true,
      resultPath: '$.sante',
    });

    const marquer = (id: string, statut: string) =>
      new tasks.DynamoUpdateItem(this, id, {
        table,
        key: cleDeploiement,
        updateExpression: 'SET statutDeploiement = :statut',
        expressionAttributeValues: { ':statut': texte(statut) },
        resultPath: JsonPath.DISCARD,
      });

    const echec = marquer('MarquerEchec', 'ECHEC').next(
      new sfn.Fail(this, 'DeploiementEchoue', {
        errorPath: JsonPath.stringAt('$.erreur.Error'),
        causePath: JsonPath.stringAt('$.erreur.Cause'),
      }),
    );

    verifierSante.addRetry({
      errors: ['ServiceIndisponibleError'],
      interval: cdk.Duration.seconds(2),
      backoffRate: 2,
      maxAttempts: 2,
    });
    verifierSante.addCatch(echec, { errors: ['States.ALL'], resultPath: '$.erreur' });

    const mettreAJourService = new tasks.DynamoUpdateItem(this, 'MettreAJourService', {
      table,
      key: cleService,
      updateExpression: 'SET versionCourante = :version, dernierDeploiementLe = :date',
      expressionAttributeValues: {
        ':version': texte(JsonPath.stringAt('$.version')),
        ':date': texte(JsonPath.stringAt('$.demandeLe')),
      },
      resultPath: JsonPath.DISCARD,
    });

    const publier = new tasks.EventBridgePutEvents(this, 'PublierDeploiementTermine', {
      entries: [
        {
          eventBus: bus,
          source: 'devhub.deployments',
          detailType: 'DeploiementTermine',
          detail: sfn.TaskInput.fromObject({
            serviceId: JsonPath.stringAt('$.serviceId'),
            version: JsonPath.stringAt('$.version'),
            deploiementId: JsonPath.stringAt('$.deploiementId'),
          }),
        },
      ],
      resultPath: JsonPath.DISCARD,
    });

    const definition = lireService.next(
      new sfn.Choice(this, 'ServiceDeployable')
        .when(
          sfn.Condition.isNotPresent('$.service.Item'),
          new sfn.Fail(this, 'ServiceInconnu', { error: 'ServiceInconnu', cause: 'Le service n’existe pas' }),
        )
        .when(
          sfn.Condition.stringEquals('$.service.Item.statut.S', 'deprecie'),
          new sfn.Fail(this, 'ServiceDeprecie', { error: 'ServiceDeprecie', cause: 'Un service déprécié ne peut plus être déployé' }),
        )
        .otherwise(
          enregistrer
            .next(attendre)
            .next(verifierSante)
            .next(marquer('MarquerSucces', 'SUCCES'))
            .next(mettreAJourService)
            .next(publier)
            .next(new sfn.Succeed(this, 'Deploye')),
        ),
    );

    const pipeline = new sfn.StateMachine(this, 'PipelineDeploiement', {
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      timeout: cdk.Duration.minutes(5),
      tracingEnabled: true,
    });

    const demarrerPipelineFn = lambda('DemarrerPipelineFunction', 'pipelines/demarrer.ts');
    demarrerPipelineFn.addEnvironment('STATE_MACHINE_ARN', pipeline.stateMachineArn);
    pipeline.grantStartExecution(demarrerPipelineFn);

    api.addRoutes({
      path: '/services/{id}/pipelines',
      methods: [HttpMethod.POST],
      integration: new HttpLambdaIntegration('DemarrerPipelineIntegration', demarrerPipelineFn),
      authorizationScopes: SCOPES.ecriture,
    });

    // ---------- Observabilité ----------
    const alertes = new Topic(this, 'Alertes');
    // L'adresse vient de l'environnement : jamais d'adresse personnelle dans le dépôt
    const emailAlertes = process.env.ALERT_EMAIL;
    if (emailAlertes) alertes.addSubscription(new EmailSubscription(emailAlertes));

    const alarme = (id: string, metric: IMetric, description: string) => {
      const a = new Alarm(this, id, {
        metric,
        threshold: 1,
        evaluationPeriods: 1,
        comparisonOperator: ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: TreatMissingData.NOT_BREACHING, // pas de donnée = tout va bien
        alarmDescription: description,
      });
      a.addAlarmAction(new SnsAction(alertes));
      a.addOkAction(new SnsAction(alertes)); // prévenir aussi quand ça revient à la normale
      return a;
    };

    const uneMinute = cdk.Duration.minutes(1);
    alarme(
      'AlarmeDlqNotifications',
      dlqNotifications.metricApproximateNumberOfMessagesVisible({ period: uneMinute, statistic: 'Maximum' }),
      'Des notifications de dépréciation ont échoué 3 fois : inspecter la DLQ puis rejouer (redrive)',
    );
    alarme(
      'AlarmeDlqHistorique',
      dlqHistorique.metricApproximateNumberOfMessagesVisible({ period: uneMinute, statistic: 'Maximum' }),
      'Des enregistrements du stream n’ont pas pu être historisés : à relire dans le stream sous 24 h',
    );
    alarme(
      'AlarmePipelineEchecs',
      pipeline.metricFailed({ period: uneMinute, statistic: 'Sum' }),
      'Un pipeline de déploiement a échoué',
    );

    new Dashboard(this, 'DevHubDashboard', {
      dashboardName: 'DevHub',
      widgets: [
        [
          new GraphWidget({
            title: 'API : requêtes et erreurs',
            left: [api.metricCount(), api.metricClientError(), api.metricServerError()],
            width: 12,
          }),
          new GraphWidget({
            title: 'API : latence p50 / p99',
            left: [api.metricLatency({ statistic: 'p50' }), api.metricLatency({ statistic: 'p99' })],
            width: 12,
          }),
        ],
        [
          new GraphWidget({
            title: 'Pipelines de déploiement',
            left: [pipeline.metricSucceeded(), pipeline.metricFailed()],
            width: 12,
          }),
          new GraphWidget({
            title: 'Notifications (gauche) et DLQ (droite)',
            left: [
              new Metric({
                namespace: 'DevHub',
                metricName: 'NotificationsDepreciation',
                dimensionsMap: { service: 'devhub-notifications' },
                statistic: 'Sum',
              }),
            ],
            right: [
              dlqNotifications.metricApproximateNumberOfMessagesVisible(),
              dlqHistorique.metricApproximateNumberOfMessagesVisible(),
            ],
            width: 12,
          }),
        ],
      ],
    });
  }
}