import { createHash } from 'node:crypto';
import { validateApplication, schemaVersion } from './schema.mjs';

const origins = new Set(['https://www.forgedita.com', 'https://forgedita.com']);
const fingerprint = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function createHandler({ getRepository, sendAlert, enqueueAlert, log = console.log, now = () => new Date(), retryRuleArn }) {
  const alert = async (repo, record) => {
    if (!await repo.pending(record.reference)) return 'sent';
    try {
      const messageId = await sendAlert(record, repo.url(record.reference));
      await repo.notified(record.reference, { reference: record.reference, sentAt: now().toISOString(), messageId });
      return 'sent';
    } catch {
      log(JSON.stringify({ event: 'BetaAlertPending', reference: record.reference }));
      return 'pending';
    }
  };
  return async event => {
    if (!event.requestContext && event.kind === 'notify-beta-application' && /^[0-9a-f-]{36}$/i.test(event.reference || '')) {
      const repo = await getRepository();
      await repo.ensurePrivate();
      const record = await repo.application(event.reference);
      if (!record) throw new Error('Missing pending application');
      return { notification: await alert(repo, record) };
    }
    if (!event.requestContext && event.source === 'aws.events' && event.resources?.includes(retryRuleArn)) {
      const repo = await getRepository();
      await repo.ensurePrivate();
      let pending = 0;
      for (const reference of await repo.pendingReferences()) {
        const record = await repo.application(reference);
        if (!record) throw new Error('Missing pending application');
        if (await alert(repo, record) === 'pending') pending++;
      }
      return { pending };
    }
    const headers = Object.fromEntries(Object.entries(event.headers || {}).map(([key, value]) => [key.toLowerCase(), value]));
    const origin = headers.origin;
    const cors = origins.has(origin) ? { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' } : {};
    const reply = (statusCode, body) => ({ statusCode, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(statusCode === 429 ? { 'Retry-After': '60' } : {}) }, body: JSON.stringify(body) });
    if (!origins.has(origin)) return reply(403, { error: 'origin-not-allowed' });
    if (event.httpMethod === 'OPTIONS') return { ...reply(204, {}), body: '', headers: { ...cors, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '600' } };
    if (event.httpMethod !== 'POST') return reply(405, { error: 'method-not-allowed' });
    if (!/^application\/json(?:\s*;.*)?$/i.test(headers['content-type'] || '')) return reply(415, { error: 'json-required' });
    if (typeof event.body !== 'string' || event.body.length > 45000) return reply(413, { error: 'request-too-large' });
    let input;
    try {
      const bytes = Buffer.from(event.body, event.isBase64Encoded ? 'base64' : 'utf8');
      if (bytes.length > 32768) return reply(413, { error: 'request-too-large' });
      input = JSON.parse(bytes.toString('utf8'));
    } catch { return reply(400, { error: 'invalid-json' }); }
    if (input?.website) return reply(422, { errors: { form: 'This application could not be accepted. Please contact aimmta@forgedita.com.' } });
    const { value, errors } = validateApplication(input);
    if (Object.keys(errors).length) return reply(422, { errors });
    const reference = value.submissionId.toLowerCase();
    value.submissionId = reference;
    const record = { schemaVersion, reference, receivedAt: now().toISOString(), applicationDigest: fingerprint(value), reviewStatus: 'new', application: value };
    try {
      const repo = await getRepository();
      await repo.ensurePrivate();
      await repo.create(record);
      // The application and pending notification were committed together before acknowledging receipt.
      try { await enqueueAlert(reference); }
      catch { log(JSON.stringify({ event: 'BetaAlertPending', reference })); }
      log(JSON.stringify({ event: 'BetaApplicationSaved', reference }));
      return reply(201, { saved: true, reference });
    } catch (error) {
      if (error.code === 'conflict') return reply(409, { error: 'reference-conflict' });
      log(JSON.stringify({ event: 'BetaIntakeUnavailable', reference, code: error.code === 'not-private' ? 'privacy-check' : 'storage' }));
      return reply(503, { saved: false, error: 'submission-not-confirmed' });
    }
  };
}
