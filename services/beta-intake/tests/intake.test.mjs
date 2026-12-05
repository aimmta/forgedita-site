import test from 'node:test';
import assert from 'node:assert/strict';
import { validateApplication, privacyVersion } from '../schema.mjs';
import { createHandler } from '../core.mjs';
import { createRepository, RepositoryError } from '../github.mjs';

export const fixture = () => ({
  name: 'Fixture Evaluator', email: 'evaluator@example.test', company: 'Test Organization', jobTitle: '',
  role: 'writer', ditaExperience: 'eight-plus', goals: 'Evaluate map context and Oxygen authoring.',
  interests: ['oxygen', 'reuse'], teamSize: 'one', start: 'soon', evaluationContent: 'sample', orientation: 'self-guided',
  operatingSystem: 'windows', browser: 'edge', browserVersion: '', timezone: 'America/New_York',
  oxygenAccess: 'installed', oxygenVersion: 'Editor test build', addonInstall: 'yes',
  currentTools: '', ditaVersions: ['1.3'], outputs: ['pdf'], corpusSize: '', specializations: '', setupNotes: '', comments: '',
  contactConsent: true, contentAcknowledgement: true, privacyVersion, website: '', submissionId: '016ab521-244a-49ef-81c7-123456789012'
});
const apiEvent = input => ({ requestContext: { requestId: 'fixture-request' }, httpMethod: 'POST', headers: { Origin: 'https://www.forgedita.com', 'Content-Type': 'application/json' }, body: JSON.stringify(input) });
const retryRuleArn = 'arn:aws:events:us-east-2:123456789012:rule/fixture';

function harness(options = {}) {
  const records = new Map();
  const pending = new Set();
  const receipts = [];
  const jobs = [];
  const logs = [];
  const repo = {
    ensurePrivate: async () => { if (options.public) throw new RepositoryError('not-private'); },
    create: async record => {
      if (options.storageFailure) throw new RepositoryError('unavailable');
      const before = records.get(record.reference);
      if (before && before.applicationDigest !== record.applicationDigest) throw new RepositoryError('conflict');
      if (!before) { records.set(record.reference, record); pending.add(record.reference); }
      return before || record;
    },
    pending: async id => pending.has(id), application: async id => records.get(id), pendingReferences: async () => [...pending],
    notified: async (id, receipt) => { pending.delete(id); receipts.push(receipt); },
    url: id => 'https://github.com/owner/private/blob/main/applications/' + id + '.json'
  };
  const run = createHandler({ getRepository: async () => repo, enqueueAlert: async id => { if (options.enqueueFailure) throw new Error('fixture'); jobs.push(id); },
    sendAlert: async () => { if (options.emailFailure) throw new Error('fixture'); return 'fixture-mail-id'; }, log: line => logs.push(line), now: () => new Date('2026-12-05T18:00:00Z'), retryRuleArn });
  return { run, records, pending, receipts, jobs, logs };
}

test('complete application validates and excludes honeypot from stored values', () => {
  const result = validateApplication(fixture()); assert.deepEqual(result.errors, {}); assert.equal(result.value.website, undefined);
});
for (const key of ['name', 'email', 'company', 'goals', 'timezone', 'role', 'ditaExperience', 'teamSize', 'start', 'evaluationContent', 'operatingSystem', 'browser', 'orientation']) {
  test('required ' + key, () => { const input = fixture(); input[key] = ''; assert.ok(validateApplication(input).errors[key]); });
}
for (const [name, patch, key] of [
  ['email header injection', { email: 'x@example.test\r\nBcc: victim@example.test' }, 'email'],
  ['unknown enum', { role: 'administrator' }, 'role'], ['unknown interest', { interests: ['admin'] }, 'interests'],
  ['duplicate choice', { interests: ['oxygen', 'oxygen'] }, 'interests'], ['no interests', { interests: [] }, 'interests'],
  ['too much text', { comments: 'x'.repeat(2001) }, 'comments'], ['control text', { company: 'Test\u0000org' }, 'company'],
  ['unknown time zone', { timezone: 'somewhere' }, 'timezone'], ['bad reference', { submissionId: '../../escape' }, 'form'],
  ['unknown property', { permissions: ['admin'] }, 'form'], ['consent required', { contactConsent: false }, 'contactConsent'],
  ['content acknowledgement', { contentAcknowledgement: false }, 'contentAcknowledgement'],
  ['stale notice', { privacyVersion: 'old' }, 'form'], ['Oxygen readiness', { oxygenAccess: '' }, 'oxygenAccess']
]) test(name, () => assert.ok(validateApplication({ ...fixture(), ...patch }).errors[key]));

test('browser choice does not fabricate readiness; non-Oxygen route needs no Oxygen selection', () => {
  assert.deepEqual(validateApplication({ ...fixture(), interests: ['publishing'], browser: 'safari', oxygenAccess: '', addonInstall: '' }).errors, {});
});
test('non-object payload rejected', () => assert.ok(validateApplication([]).errors.form));
test('Unicode names are preserved', () => assert.equal(validateApplication({ ...fixture(), name: 'Renée Müller' }).value.name, 'Renée Müller'));

test('receipt follows private storage and queues a notification', async () => {
  const h = harness(); const response = await h.run(apiEvent(fixture()));
  assert.equal(response.statusCode, 201); assert.equal(JSON.parse(response.body).saved, true);
  assert.equal(h.records.size, 1); assert.equal(h.pending.size, 1); assert.equal(h.jobs.length, 1);
});
test('same reference and payload is idempotent', async () => {
  const h = harness(); await h.run(apiEvent(fixture())); await h.run(apiEvent(fixture())); assert.equal(h.records.size, 1);
});
test('changed payload with same reference is not an overwrite', async () => {
  const h = harness(); await h.run(apiEvent(fixture())); const response = await h.run(apiEvent({ ...fixture(), comments: 'Changed' }));
  assert.equal(response.statusCode, 409); assert.equal([...h.records.values()][0].application.comments, '');
});
for (const option of ['storageFailure', 'public']) test(option + ' cannot yield success', async () => {
  const h = harness({ [option]: true }); const response = await h.run(apiEvent(fixture())); assert.equal(response.statusCode, 503); assert.equal(h.records.size, 0);
});
test('async enqueue failure retains durable pending alert and saved receipt', async () => {
  const h = harness({ enqueueFailure: true }); assert.equal((await h.run(apiEvent(fixture()))).statusCode, 201); assert.equal(h.pending.size, 1);
});
test('background alert marks receipt, and replays do not resend', async () => {
  const h = harness(); await h.run(apiEvent(fixture()));
  const event = { kind: 'notify-beta-application', reference: fixture().submissionId };
  await h.run(event); await h.run(event); assert.equal(h.receipts.length, 1); assert.equal(h.pending.size, 0);
});
test('failed alert remains pending for scheduled reconciliation', async () => {
  const h = harness({ emailFailure: true }); await h.run(apiEvent(fixture()));
  const result = await h.run({ source: 'aws.events', resources: [retryRuleArn] }); assert.equal(result.pending, 1); assert.equal(h.pending.size, 1);
  assert.ok(h.logs.every(line => !line.includes(fixture().email) && !line.includes(fixture().goals)));
});
test('only the configured scheduled rule can run reconciliation', async () => {
  const h = harness(); const response = await h.run({ source: 'aws.events', resources: ['other'] }); assert.equal(response.statusCode, 403);
});
for (const [name, mutate, expected] of [
  ['bad origin', event => { event.headers.Origin = 'https://evil.example'; }, 403],
  ['missing origin', event => { delete event.headers.Origin; }, 403],
  ['bad media type', event => { event.headers['Content-Type'] = 'text/plain'; }, 415],
  ['oversized body', event => { event.body = 'x'.repeat(45001); }, 413],
  ['malformed JSON', event => { event.body = '{'; }, 400],
  ['bad method', event => { event.httpMethod = 'GET'; }, 405]
]) test(name, async () => { const h = harness(); const event = apiEvent(fixture()); mutate(event); assert.equal((await h.run(event)).statusCode, expected); assert.equal(h.records.size, 0); });
test('honeypot submission is rejected without storage', async () => { const h = harness(); assert.equal((await h.run(apiEvent({ ...fixture(), website: 'bot' }))).statusCode, 422); assert.equal(h.records.size, 0); });
test('base64 gateway payload validates', async () => { const h = harness(); const event = apiEvent(fixture()); event.body = Buffer.from(event.body).toString('base64'); event.isBase64Encoded = true; assert.equal((await h.run(event)).statusCode, 201); });
test('CORS preflight permits only the required method/header', async () => { const response = await harness().run({ ...apiEvent(fixture()), httpMethod: 'OPTIONS' }); assert.equal(response.statusCode, 204); assert.equal(response.headers['Access-Control-Allow-Headers'], 'Content-Type'); });

test('GitHub application and pending alert share one fast-forward commit', async () => {
  const calls = [];
  const repo = createRepository({ repository: 'owner/private', token: 'fixture-token', fetchImpl: async (url, options) => {
    calls.push({ url, options, data: options.body ? JSON.parse(options.body) : null });
    let body = {}; let status = 200;
    if (url.endsWith('/git/ref/heads/main')) body = { object: { sha: 'head' } };
    else if (url.includes('/contents/applications/')) status = 404;
    else if (url.endsWith('/git/commits/head')) body = { tree: { sha: 'base-tree' } };
    else if (url.endsWith('/git/trees')) body = { sha: 'new-tree' };
    else if (url.endsWith('/git/commits')) body = { sha: 'new-commit' };
    return new Response(JSON.stringify(body), { status });
  } });
  await repo.create({ reference: fixture().submissionId, applicationDigest: 'fixture-digest', receivedAt: 'fixture-time' });
  const tree = calls.find(call => call.url.endsWith('/git/trees')).data.tree;
  assert.equal(tree.length, 2); assert.ok(tree[0].path.startsWith('applications/')); assert.ok(tree[1].path.startsWith('outbox/pending/'));
  assert.equal(calls.at(-1).data.force, false);
});
test('GitHub visibility guard rejects a public repository', async () => {
  const repo = createRepository({ repository: 'owner/private', token: 'fixture-token', fetchImpl: async () => new Response(JSON.stringify({ private: false, full_name: 'owner/private' })) });
  await assert.rejects(() => repo.ensurePrivate(), /not-private/);
});
