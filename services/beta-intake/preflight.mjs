import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
const repository = 'aimmta/forgedita-beta-applications';
let stage = 'secret-read';
try {
  const secrets = new SecretsManagerClient({ region: 'us-east-2', maxAttempts: 2 });
  const result = await secrets.send(new GetSecretValueCommand({ SecretId: process.env.GITHUB_SECRET_ID || 'forgedita-beta-applications-token' }), { abortSignal: AbortSignal.timeout(15000) });
  stage = 'secret-format';
  let value;
  try { value = JSON.parse(result.SecretString || '{}'); }
  catch { throw new Error('Secret must be a JSON object with a token key.'); }
  if (typeof value.token !== 'string' || !value.token.startsWith('github_pat_')) throw new Error('Expected a fine-grained GitHub token in the token value.');
  stage = 'github-read';
  const response = await fetch(`https://api.github.com/repos/${repository}`, {
    headers: { Authorization: `Bearer ${value.token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ForgeDITA-Beta-Intake-Preflight' },
    redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) throw new Error('The saved credential cannot read the applications repository.');
  const metadata = await response.json();
  if (metadata.private !== true || metadata.full_name.toLowerCase() !== repository) throw new Error('The applications repository is not confirmed private.');
  console.log(JSON.stringify({ credentialConfigured: true, repository, private: true, defaultBranch: metadata.default_branch, secretValueDisplayed: false }));
} catch (error) {
  const safe = ['Secret must be a JSON object with a token key.', 'Expected a fine-grained GitHub token in the token value.', 'The saved credential cannot read the applications repository.', 'The applications repository is not confirmed private.'];
  console.error(safe.includes(error.message) ? error.message : JSON.stringify({ stage, errorType: error.name, status: error.$metadata?.httpStatusCode, secretValueDisplayed: false }));
  process.exitCode = 1;
}
