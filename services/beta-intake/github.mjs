const api = 'https://api.github.com';
const uuid = '[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}';
const validId = new RegExp('^' + uuid + '$', 'i');

export class RepositoryError extends Error {
  constructor(code) { super(code); this.code = code; }
}

export function createRepository({ token, repository, fetchImpl = fetch }) {
  if (!/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository) || !token) throw new RepositoryError('configuration');
  const base = `/repos/${repository}`;
  const request = async (route, method = 'GET', data, allow404 = false) => {
    const response = await fetchImpl(api + base + route, {
      method, redirect: 'error', signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'ForgeDITA-Beta-Intake', ...(data ? { 'Content-Type': 'application/json' } : {}) },
      body: data ? JSON.stringify(data) : undefined
    });
    if (response.status === 404 && allow404) return null;
    if (!response.ok) throw new RepositoryError(response.status === 409 || response.status === 422 ? 'conflict' : 'unavailable');
    return response.json();
  };
  const file = async (pathname, ref = 'main') => {
    const result = await request(`/contents/${pathname}?ref=${encodeURIComponent(ref)}`, 'GET', undefined, true);
    if (!result) return null;
    if (result.type !== 'file' || result.encoding !== 'base64' || typeof result.content !== 'string') throw new RepositoryError('invalid-record');
    return JSON.parse(Buffer.from(result.content, 'base64').toString('utf8'));
  };
  const commit = async (message, buildChanges) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      const head = (await request('/git/ref/heads/main')).object.sha;
      const changes = await buildChanges(head);
      if (!changes) return;
      const parent = await request('/git/commits/' + head);
      const tree = await request('/git/trees', 'POST', { base_tree: parent.tree.sha, tree: changes });
      const next = await request('/git/commits', 'POST', { message, tree: tree.sha, parents: [head] });
      try { await request('/git/refs/heads/main', 'PATCH', { sha: next.sha, force: false }); return; }
      catch (error) { if (error.code !== 'conflict' || attempt === 2) throw error; }
    }
  };
  const blob = (pathname, content) => ({ path: pathname, mode: '100644', type: 'blob', content: JSON.stringify(content, null, 2) + '\n' });
  const applicationPath = id => {
    if (!validId.test(id)) throw new RepositoryError('invalid-reference');
    return 'applications/' + id.toLowerCase() + '.json';
  };
  return {
    async ensurePrivate() {
      const repo = await request('');
      if (repo.private !== true || repo.full_name.toLowerCase() !== repository.toLowerCase()) throw new RepositoryError('not-private');
    },
    async create(record) {
      const pathname = applicationPath(record.reference);
      let existing;
      await commit('Record beta application ' + record.reference, async head => {
        existing = await file(pathname, head);
        if (existing) {
          if (existing.applicationDigest !== record.applicationDigest) throw new RepositoryError('conflict');
          return null;
        }
        return [blob(pathname, record), blob(`outbox/pending/${record.reference}.json`, { reference: record.reference, createdAt: record.receivedAt })];
      });
      return existing || record;
    },
    async application(id) { return file(applicationPath(id)); },
    async pending(id) { if (!validId.test(id)) throw new RepositoryError('invalid-reference'); return file(`outbox/pending/${id}.json`); },
    async notified(id, receipt) {
      if (!validId.test(id)) throw new RepositoryError('invalid-reference');
      await commit('Record beta notification ' + id, async head => {
        if (!await file(`outbox/pending/${id}.json`, head)) return null;
        return [blob(`outbox/sent/${id}.json`, receipt), { path: `outbox/pending/${id}.json`, mode: '100644', type: 'blob', sha: null }];
      });
    },
    async pendingReferences() {
      const items = await request('/contents/outbox/pending?ref=main', 'GET', undefined, true);
      if (items === null) return [];
      if (!Array.isArray(items) || items.length >= 900) throw new RepositoryError('outbox-review-required');
      return items.filter(item => item.type === 'file' && new RegExp('^' + uuid + '\\.json$', 'i').test(item.name)).map(item => item.name.slice(0, -5)).slice(0, 5);
    },
    url(id) { return `https://github.com/${repository}/blob/main/${applicationPath(id)}`; }
  };
}
