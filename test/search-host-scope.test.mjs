import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createSearchHandler } from '../lib/search-host.js';

test('archived-only searches skip unarchived sessions and recheck status after reading', async t => {
  t.mock.method(Date, 'now', () => 0);
  const headers = ['active', 'archived', 'restored'].map(id => ({ id, cwd: '/workspace' }));
  const archive = new Set(['archived', 'restored']);
  const reads = [];
  const handler = createSearchHandler({
    workspaceRegistry: { get archivedSessionIds() { return [...archive]; } },
    sessionQuery: {
      async listSessions() { return headers.map(header => ({ header })); },
      async readTitleSnapshot(id) {
        reads.push(id);
        if (id === 'restored') archive.delete(id);
        return { session: headers.find(header => header.id === id), title: { title: 'needle' } };
      },
    },
  });
  t.after(() => handler.dispose());
  const response = await handler.fetch(new Request('http://localhost/api/dsh-find-all/search', {
    method: 'POST',
    body: JSON.stringify({
      version: 1, action: 'start', requestId: randomUUID(), query: 'needle', mode: 'title',
      scope: 'ordinary-archived', sessionIds: headers.map(header => header.id),
      catalog: headers.map(({ id }) => ({ id, title: 'needle' })),
    }),
  }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(reads, ['archived', 'restored']);
  assert.deepEqual(result.items.map(item => [item.sessionId, item.archived]), [['archived', true]]);
});
