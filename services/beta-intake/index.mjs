import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { LambdaClient, InvokeCommand } from '@aws-sdk/client-lambda';
import { createHandler } from './core.mjs';
import { createRepository } from './github.mjs';

const region = process.env.AWS_REGION;
const secrets = new SecretsManagerClient({ region, maxAttempts: 2 });
const mail = new SESv2Client({ region, maxAttempts: 2 });
const functions = new LambdaClient({ region, maxAttempts: 2 });
let cached;
const getRepository = async () => {
  if (!cached || Date.now() > cached.expiresAt) {
    const result = await secrets.send(new GetSecretValueCommand({ SecretId: process.env.GITHUB_SECRET_ARN }));
    const { token } = JSON.parse(result.SecretString || '{}');
    if (typeof token !== 'string' || !token.startsWith('github_pat_')) throw new Error('Repository credential is not configured');
    cached = { repo: createRepository({ token, repository: process.env.GITHUB_REPOSITORY }), expiresAt: Date.now() + 60000 };
  }
  return cached.repo;
};

const sendAlert = async (record, url) => {
  const app = record.application;
  const lines = [
    'A ForgeDITA beta application has been saved privately.', '',
    `Reference: ${record.reference}`, `Name: ${app.name}`, `Email: ${app.email}`, `Company: ${app.company}`,
    `Role: ${app.role}`, `DITA experience: ${app.ditaExperience}`, `Team size: ${app.teamSize}`, `Timing: ${app.start}`,
    '', 'Evaluation goals:', app.goals, '', 'Review the complete private application:', url, '',
    'Approval, account creation, workspace preparation and invitations remain manual. This email does not grant access.'
  ];
  const output = await mail.send(new SendEmailCommand({
    FromEmailAddress: process.env.ALERT_EMAIL,
    Destination: { ToAddresses: [process.env.ALERT_EMAIL] },
    Content: { Simple: { Subject: { Data: 'ForgeDITA beta application received', Charset: 'UTF-8' }, Body: { Text: { Data: lines.join('\n'), Charset: 'UTF-8' } } } }
  }));
  return output.MessageId;
};

const run = createHandler({ getRepository, sendAlert, retryRuleArn: process.env.RETRY_RULE_ARN,
  enqueueAlert: reference => functions.send(new InvokeCommand({
    FunctionName: process.env.AWS_LAMBDA_FUNCTION_NAME, InvocationType: 'Event',
    Payload: Buffer.from(JSON.stringify({ kind: 'notify-beta-application', reference }))
  }))
});

export const handler = async event => {
  try { return await run(event); }
  catch { throw new Error('Beta intake background processing unavailable'); }
};
