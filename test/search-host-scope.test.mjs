import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { createSearchHandler } from '../lib/search-host.js';

for (const modern of [true, false]) {
  test(`title and excerpt share one ${modern ? 'SessionData read at the observed cursor' : 'legacy event snapshot'}`, async t => {
    const header = { id: 'session', cwd: '/workspace' };
    const message = (seq, text) => ({
      type: 'user/message', seq, surfaceOp: 'append',
      data: { id: 'user-' + seq, source: { kind: 'user' }, content: [{ type: 'text', text }] },
    });
    const events = [
      { type: 'session/title', seq: 0, data: { title: 'Saved title' } },
      message(1, 'first needle'),
      { type: 'session/title', seq: 2, data: { title: 'Later edit' } },
    ];
    const reads = [];
    let disposed = false;
    const observation = {
      header, cursor: 1,
      get events() {
        assert.equal(modern, false, 'avoid deprecated synchronous reads');
        return events.slice(0, 2);
      },
      data: modern ? { async readEvents(start, end) {
        reads.push([start, end]);
        return events.slice(start, end);
      } } : undefined,
      [Symbol.dispose]() { disposed = true; },
    };
    const handler = createSearchHandler({
      workspaceRegistry: { archivedSessionIds: [] },
      sessionQuery: {
        async listSessions() { return [{ header }]; },
        async observeSession() { return observation; },
      },
    });
    t.after(() => handler.dispose());
    const response = await handler.fetch(new Request('http://localhost/api/dsh-find-all/search', {
      method: 'POST',
      body: JSON.stringify({
        version: 1, action: 'start', requestId: randomUUID(), query: 'needle', mode: 'title-body',
        scope: 'ordinary-unarchived', sessionIds: [header.id], catalog: [{ id: header.id, title: '' }],
      }),
    }));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.failed, 0);
    assert.deepEqual(reads, modern ? [[0, 2]] : []);
    assert.equal(disposed, true);
    assert.equal(result.items[0].title, 'Saved title');
    assert.equal(result.items[0].snippet, 'first needle');
    assert.equal(result.items[0].message.cursor, 1);
    assert.equal(result.items[0].message.messageId, 'user-1');
  });
}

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
