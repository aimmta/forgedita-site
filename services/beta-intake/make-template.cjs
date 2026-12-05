const fs = require('node:fs');
const path = require('node:path');
const ref = name => ({ Ref: name });
const sub = text => ({ 'Fn::Sub': text });
const attr = (name, attribute) => ({ 'Fn::GetAtt': [name, attribute] });
const account = ref('AWS::AccountId');
const functionArn = sub('arn:${AWS::Partition}:lambda:${AWS::Region}:${AWS::AccountId}:function:${AWS::StackName}-handler');
const groupArn = sub('arn:${AWS::Partition}:scheduler:${AWS::Region}:${AWS::AccountId}:schedule-group/${AWS::StackName}-schedules');
const scheduleArn = sub('arn:${AWS::Partition}:scheduler:${AWS::Region}:${AWS::AccountId}:schedule/${AWS::StackName}-schedules/retry-pending-alerts');
const template = {
  AWSTemplateFormatVersion: '2010-09-09',
  Description: 'Isolated ForgeDITA public beta intake: private GitHub records, owner-only SES alerts, durable notification outbox, API throttling and WAF. No product authentication or evaluation resources are modified.',
  Metadata: { AWSToolsMetrics: { AWSAgentToolkit: 'aws-cloudformation@3' } },
  Parameters: {
    GitHubSecretArn: { Type: 'String', AllowedPattern: 'arn:aws:secretsmanager:us-east-2:[0-9]{12}:secret:(forgedita/beta-applications/github|forgedita-beta-applications-token)-[A-Za-z0-9]+', Description: 'Existing Secrets Manager entry containing a fine-grained repository-only token.' },
    CodeKey: { Type: 'String', Default: '', AllowedPattern: '^$|^code/[a-f0-9]{64}\\.zip$', Description: 'Immutable uploaded package key. Empty creates only the private artifact bucket.' }
  },
  Conditions: { HasCode: { 'Fn::Not': [{ 'Fn::Equals': [ref('CodeKey'), ''] }] } },
  Resources: {}, Outputs: {}
};
function add(name, Type, Properties, why, must, extra = {}) {
  template.Resources[name] = { Type, Condition: 'HasCode', Properties, Metadata: { 'com.aws.cloudformation.Context': { why, must } }, ...extra };
}
const allow = (Action, Resource, Condition) => ({ Effect: 'Allow', Action, Resource, ...(Condition ? { Condition } : {}) });
const policy = Statement => ({ Version: '2012-10-17', Statement });

add('Artifacts', 'AWS::S3::Bucket', {
  PublicAccessBlockConfiguration: { BlockPublicAcls: true, BlockPublicPolicy: true, IgnorePublicAcls: true, RestrictPublicBuckets: true },
  BucketEncryption: { ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } }] },
  VersioningConfiguration: { Status: 'Enabled' }, OwnershipControls: { Rules: [{ ObjectOwnership: 'BucketOwnerEnforced' }] }
}, 'Private immutable Lambda build packages only; no applicant data.', ['Retain packages for rollback.', 'Never enable public access.'], { Condition: undefined, DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain' });
add('ArtifactsPolicy', 'AWS::S3::BucketPolicy', { Bucket: ref('Artifacts'), PolicyDocument: policy([{ Effect: 'Deny', Principal: '*', Action: 's3:*', Resource: [attr('Artifacts', 'Arn'), sub('${Artifacts.Arn}/*')], Condition: { Bool: { 'aws:SecureTransport': false } } }]) }, 'Require HTTPS for artifact storage.', ['Do not weaken transport security.'], { Condition: undefined });
add('Logs', 'AWS::Logs::LogGroup', { LogGroupName: sub('/aws/lambda/${AWS::StackName}-handler'), RetentionInDays: 14 }, 'Operational events contain request references only.', ['Never log bodies, contact fields or credentials.'], { DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain' });
add('DeadLetters', 'AWS::SQS::Queue', { SqsManagedSseEnabled: true, MessageRetentionPeriod: 1209600 }, 'Retain failed asynchronous invocation references.', ['No contact details in invocation payloads.'], { DeletionPolicy: 'Retain', UpdateReplacePolicy: 'Retain' });
add('FunctionRole', 'AWS::IAM::Role', {
  AssumeRolePolicyDocument: policy([{ Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' }]),
  Policies: [{ PolicyName: 'intake-only', PolicyDocument: policy([
    allow(['logs:CreateLogStream', 'logs:PutLogEvents'], sub('arn:${AWS::Partition}:logs:${AWS::Region}:${AWS::AccountId}:log-group:/aws/lambda/${AWS::StackName}-handler:*')),
    allow('secretsmanager:GetSecretValue', ref('GitHubSecretArn')),
    allow('ses:SendEmail', sub('arn:${AWS::Partition}:ses:${AWS::Region}:${AWS::AccountId}:identity/aimmta@forgedita.com'), { 'ForAllValues:StringEquals': { 'ses:Recipients': ['aimmta@forgedita.com'] }, Null: { 'ses:Recipients': 'false' }, StringEquals: { 'ses:FromAddress': 'aimmta@forgedita.com' } }),
    allow('lambda:InvokeFunction', functionArn), allow('sqs:SendMessage', attr('DeadLetters', 'Arn'))
  ]) }]
}, 'Least-privilege role for intake and owner alerts only.', ['Never grant product access.', 'Do not broaden repository credential scope or mail recipients.']);
add('Function', 'AWS::Lambda::Function', {
  FunctionName: sub('${AWS::StackName}-handler'), Runtime: 'nodejs24.x', Handler: 'index.handler', Role: attr('FunctionRole', 'Arn'),
  Code: { S3Bucket: ref('Artifacts'), S3Key: ref('CodeKey') }, MemorySize: 256, Timeout: 120, ReservedConcurrentExecutions: 1,
  DeadLetterConfig: { TargetArn: attr('DeadLetters', 'Arn') },
  Environment: { Variables: { GITHUB_SECRET_ARN: ref('GitHubSecretArn'), GITHUB_REPOSITORY: 'aimmta/forgedita-beta-applications', ALERT_EMAIL: 'aimmta@forgedita.com', RETRY_RULE_ARN: scheduleArn } }
}, 'Public validation/storage and serialized background alert worker.', ['A private GitHub application and pending alert must be committed before receipt.', 'No applicant email is sent.', 'Retried alerts are at-least-once, not exactly-once.'], { DependsOn: ['Logs'] });
add('AsyncPolicy', 'AWS::Lambda::EventInvokeConfig', { FunctionName: ref('Function'), Qualifier: '$LATEST', MaximumEventAgeInSeconds: 21600, MaximumRetryAttempts: 2 }, 'Bound asynchronous retries; GitHub outbox survives invocation failure.', ['Preserve pending notifications for reconciliation.']);
add('Schedules', 'AWS::Scheduler::ScheduleGroup', { Name: sub('${AWS::StackName}-schedules') }, 'Isolate the intake alert reconciliation schedule.', ['Do not add product workflow schedules.']);
add('SchedulerRole', 'AWS::IAM::Role', {
  AssumeRolePolicyDocument: policy([{ Effect: 'Allow', Principal: { Service: 'scheduler.amazonaws.com' }, Action: 'sts:AssumeRole', Condition: { StringEquals: { 'aws:SourceAccount': account }, ArnEquals: { 'aws:SourceArn': groupArn } } }]),
  Policies: [{ PolicyName: 'invoke-intake-only', PolicyDocument: policy([allow('lambda:InvokeFunction', functionArn)]) }]
}, 'Permit only this schedule group to invoke the intake worker.', ['Keep SourceAccount and schedule-group SourceArn checks.']);
add('RetrySchedule', 'AWS::Scheduler::Schedule', {
  GroupName: ref('Schedules'), Name: 'retry-pending-alerts', ScheduleExpression: 'rate(15 minutes)', FlexibleTimeWindow: { Mode: 'OFF' }, State: 'ENABLED',
  Target: { Arn: attr('Function', 'Arn'), RoleArn: attr('SchedulerRole', 'Arn'), Input: sub('{"source":"aws.events","resources":["arn:${AWS::Partition}:scheduler:${AWS::Region}:${AWS::AccountId}:schedule/${AWS::StackName}-schedules/retry-pending-alerts"]}'), RetryPolicy: { MaximumEventAgeInSeconds: 3600, MaximumRetryAttempts: 2 } }
}, 'Retry at most five durable pending notifications per pass.', ['No polling of product state.', 'Never include applicant fields in scheduler input.']);
add('Api', 'AWS::ApiGateway::RestApi', { Name: sub('${AWS::StackName}-api'), EndpointConfiguration: { Types: ['REGIONAL'] }, DisableExecuteApiEndpoint: false }, 'A deliberately public form endpoint, separate from the authenticated product.', ['Use WAF and stage throttles.', 'No API key or credential may appear in the form.']);
add('ApplicationResource', 'AWS::ApiGateway::Resource', { RestApiId: ref('Api'), ParentId: attr('Api', 'RootResourceId'), PathPart: 'beta-applications' }, 'Only one public submission resource.', ['Do not expose stored records through this API.']);
for (const method of ['POST', 'OPTIONS']) add(method + 'Method', 'AWS::ApiGateway::Method', {
  RestApiId: ref('Api'), ResourceId: ref('ApplicationResource'), HttpMethod: method, AuthorizationType: 'NONE', ApiKeyRequired: false,
  Integration: { Type: 'AWS_PROXY', IntegrationHttpMethod: 'POST', TimeoutInMillis: 29000, Uri: sub('arn:${AWS::Partition}:apigateway:${AWS::Region}:lambda:path/2015-03-31/functions/${Function.Arn}/invocations') }
}, 'Accept public applications and browser preflight only.', ['POST validates schema, origin and consent server-side.', 'No GET of application data.']);
add('ApiInvokePermission', 'AWS::Lambda::Permission', { FunctionName: ref('Function'), Action: 'lambda:InvokeFunction', Principal: 'apigateway.amazonaws.com', SourceAccount: account, SourceArn: sub('arn:${AWS::Partition}:execute-api:${AWS::Region}:${AWS::AccountId}:${Api}/prod/*/beta-applications') }, 'Restrict API invocation to this stage/resource.', ['No wildcard API IDs or cross-account invocation.']);
add('Deployment', 'AWS::ApiGateway::Deployment', { RestApiId: ref('Api') }, 'Deploy the two public methods.', ['Keep API changes isolated.'], { DependsOn: ['POSTMethod', 'OPTIONSMethod'] });
add('Stage', 'AWS::ApiGateway::Stage', { RestApiId: ref('Api'), DeploymentId: ref('Deployment'), StageName: 'prod', MethodSettings: [{ ResourcePath: '/*', HttpMethod: '*', ThrottlingBurstLimit: 4, ThrottlingRateLimit: 2, DataTraceEnabled: false, MetricsEnabled: true }] }, 'Throttle requests and avoid body logging.', ['Do not alter account-wide API logging settings.', 'No data tracing.']);
for (const responseType of ['DEFAULT_4XX', 'DEFAULT_5XX']) add(responseType.replaceAll('_', '') + 'Response', 'AWS::ApiGateway::GatewayResponse', {
  RestApiId: ref('Api'), ResponseType: responseType,
  ResponseParameters: { 'gatewayresponse.header.Access-Control-Allow-Origin': "'https://www.forgedita.com'", 'gatewayresponse.header.Content-Type': "'application/json'" },
  ResponseTemplates: { 'application/json': '{"error":"request-not-accepted"}' }
}, 'Readable non-sensitive API errors.', ['Never echo request data.']);
const visibility = MetricName => ({ CloudWatchMetricsEnabled: true, SampledRequestsEnabled: false, MetricName });
add('Firewall', 'AWS::WAFv2::WebACL', {
  Scope: 'REGIONAL', DefaultAction: { Allow: {} }, VisibilityConfig: visibility('BetaIntake'),
  Rules: [
    { Name: 'request-size', Priority: 0, Action: { Block: {} }, Statement: { SizeConstraintStatement: { FieldToMatch: { Body: { OversizeHandling: 'MATCH' } }, ComparisonOperator: 'GT', Size: 16384, TextTransformations: [{ Priority: 0, Type: 'NONE' }] } }, VisibilityConfig: visibility('BetaIntakeBodyLimit') },
    { Name: 'per-ip-rate', Priority: 1, Action: { Block: { CustomResponse: { ResponseCode: 429 } } }, Statement: { RateBasedStatement: { AggregateKeyType: 'IP', EvaluationWindowSec: 300, Limit: 20 } }, VisibilityConfig: visibility('BetaIntakeRate') }
  ]
}, 'Rate and size protection for the anonymous form.', ['Disable sampled request bodies.', 'CORS is not an abuse-prevention mechanism.']);
add('FirewallAssociation', 'AWS::WAFv2::WebACLAssociation', { ResourceArn: sub('arn:${AWS::Partition}:apigateway:${AWS::Region}::/restapis/${Api}/stages/prod'), WebACLArn: attr('Firewall', 'Arn') }, 'Apply WAF to this API stage only.', ['Do not modify product or website firewall associations.'], { DependsOn: ['Stage'] });
add('PendingAlertMetric', 'AWS::Logs::MetricFilter', { LogGroupName: ref('Logs'), FilterPattern: '{ $.event = "BetaAlertPending" }', MetricTransformations: [{ MetricNamespace: 'ForgeDITA/BetaIntake', MetricName: 'PendingAlertFailures', MetricValue: '1', DefaultValue: 0 }] }, 'Expose pending delivery failures without logging PII.', ['Log reference IDs only.']);
add('PendingAlertAlarm', 'AWS::CloudWatch::Alarm', { AlarmDescription: 'Beta notification needs review. Inspect private outbox/pending and retry; duplicate alerts are possible after a receipt-write failure.', Namespace: 'ForgeDITA/BetaIntake', MetricName: 'PendingAlertFailures', Statistic: 'Sum', Period: 300, EvaluationPeriods: 1, Threshold: 1, ComparisonOperator: 'GreaterThanOrEqualToThreshold', TreatMissingData: 'notBreaching' }, 'Make failed owner notification observable.', ['No automatic deletion of applications or pending notifications.']);
template.Outputs.ArtifactBucket = { Value: ref('Artifacts'), Description: 'Private deployment packages; retain for rollback.' };
template.Outputs.ApiUrl = { Condition: 'HasCode', Value: sub('https://${Api}.execute-api.${AWS::Region}.amazonaws.com/prod/beta-applications'), Description: 'Public application POST endpoint.' };
template.Outputs.FunctionName = { Condition: 'HasCode', Value: ref('Function'), Description: 'Isolated intake/notification worker.' };
const serialized = JSON.stringify(template, null, 2) + '\n';
if (process.argv.includes('--stdout')) process.stdout.write(serialized);
else {
  fs.writeFileSync(path.join(__dirname, 'template.json'), serialized);
  console.log(JSON.stringify({ resources: Object.keys(template.Resources).length, file: 'template.json' }));
}
