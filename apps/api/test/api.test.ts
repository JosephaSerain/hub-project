import * as cdk from 'aws-cdk-lib/core';
import { ApiStack } from '../lib/api-stack';
import { Match, Template } from 'aws-cdk-lib/assertions';


describe('ApiStack', () => {
    const app = new cdk.App();
    const stack = new ApiStack(app, 'TestStack');
    const template = Template.fromStack(stack);   // synthétise la stack en mémoire

    it('crée une table DynamoDB facturée à la requête', () => {
        template.hasResourceProperties('AWS::DynamoDB::Table', {
            BillingMode: 'PAY_PER_REQUEST',
        });
    });

    it('crée les 4 Lambdas, toutes en Node 24', () => {
        template.resourceCountIs('AWS::Lambda::Function', 12);
        template.allResourcesProperties('AWS::Lambda::Function', {
            Runtime: 'nodejs24.x',
        });
    });
    it('crée la table avec les index GSI1 et GSI2', () => {
        template.hasResourceProperties('AWS::DynamoDB::Table', {
            KeySchema: [
                { AttributeName: 'PK', KeyType: 'HASH' },
                { AttributeName: 'SK', KeyType: 'RANGE' },
            ],
            GlobalSecondaryIndexes: [
                Match.objectLike({ IndexName: 'GSI1' }),
                Match.objectLike({ IndexName: 'GSI2' }),
            ],
        });
    });
    test('La table publie un stream et expire les éléments via expireLe', () => {
        template.hasResourceProperties('AWS::DynamoDB::Table', {
            StreamSpecification: { StreamViewType: 'NEW_AND_OLD_IMAGES' },
            TimeToLiveSpecification: { AttributeName: 'expireLe', Enabled: true },
        });
        template.hasResourceProperties('AWS::Lambda::EventSourceMapping', {
            StartingPosition: 'LATEST',
            FunctionResponseTypes: ['ReportBatchItemFailures'],
            FilterCriteria: Match.anyValue(),
        });
    });
    test('Les changements de statut sont routés vers une file avec DLQ', () => {
        template.hasResourceProperties('AWS::Events::Rule', {
            EventPattern: {
                source: ['devhub.services'],
                'detail-type': ['ServiceStatutChange'],
                detail: { nouveauStatut: ['deprecie'] },
            },
        });
        template.hasResourceProperties('AWS::SQS::Queue', {
            VisibilityTimeout: 30,
            RedrivePolicy: { maxReceiveCount: 3, deadLetterTargetArn: Match.anyValue() },
        });
        template.hasResourceProperties('AWS::Lambda::EventSourceMapping', {
            DestinationConfig: { OnFailure: { Destination: Match.anyValue() } },
        });
    });
    test('Une table dédiée à l’idempotence, avec TTL', () => {
        template.hasResourceProperties('AWS::DynamoDB::Table', {
            KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
            TimeToLiveSpecification: { AttributeName: 'expiration', Enabled: true },
        });
    });
    test('Le pipeline de déploiement est une machine à états tracée', () => {
        template.resourceCountIs('AWS::StepFunctions::StateMachine', 1);
        template.hasResourceProperties('AWS::StepFunctions::StateMachine', {
            TracingConfiguration: { Enabled: true },
        });
    });
    test('Observabilité : traçage actif, alarmes, tableau de bord', () => {
        template.hasResourceProperties('AWS::Lambda::Function', {
            TracingConfig: { Mode: 'Active' },
            MemorySize: 512,
        });
        template.resourceCountIs('AWS::CloudWatch::Alarm', 3);
        template.resourceCountIs('AWS::CloudWatch::Dashboard', 1);
        template.resourceCountIs('AWS::SNS::Topic', 1);
        template.resourceCountIs('AWS::SNS::Subscription', 0); // pas d'adresse dans les tests
    });

    test('Les routes sont protégées par un JWT authorizer Auth0', () => {
        template.hasResourceProperties('AWS::ApiGatewayV2::Authorizer', {
            AuthorizerType: 'JWT',
            JwtConfiguration: {
                Issuer: 'https://dev-vkrty7dw6ugsappf.us.auth0.com/',
                Audience: ['https://api.devhub'],
            },
        });
        template.hasResourceProperties('AWS::ApiGatewayV2::Route', {
            RouteKey: 'PATCH /services/{id}/statut',
            AuthorizationType: 'JWT',
            AuthorizationScopes: ['services:write'],
        });
        template.hasResourceProperties('AWS::ApiGatewayV2::Route', {
            RouteKey: 'GET /services/{id}',
            AuthorizationType: 'JWT',
            AuthorizationScopes: ['services:read'],
        });
    });

    test('Seule la route /hello est publique', () => {
        const routes = template.findResources('AWS::ApiGatewayV2::Route');
        const publiques = Object.values(routes)
            .filter((r) => r.Properties.AuthorizationType === 'NONE')
            .map((r) => r.Properties.RouteKey);
        expect(publiques).toEqual(['GET /hello']);
    });
});
