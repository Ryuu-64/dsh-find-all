import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistoryReader } from '../src/history.js';

function record(seq) {
  return {
    type: 'event',
    event: {
      seq,
      time: seq,
      type: 'user/message',
      surfaceOp: 'append',
      data: {
        id: 'm' + seq,
        role: 'user',
        source: { kind: 'user' },
        content: [{ type: 'text', text: 'message ' + seq }],
      },
    },
  };
}

function read(session) {
  return createHistoryReader({
    remote: { session },
    sessionId: 's',
    maxMessages: 1,
    project: (source) => ({ blocks: [{ text: source.raw }], errors: [] }),
  }).start();
}

async function* follow() {
  yield { type: 'snapshot', header: { id: 's' }, cursor: 2, records: [record(2)], hasMore: true };
}

for (const methods of [['events'], ['events', 'page'], ['page']]) {
  test('whole history reads a fixed cut with ' + methods.join(' and '), async () => {
    const session = { follow };
    const calls = [];
    for (const method of methods) {
      session[method] = async function (request, signal) {
        assert.equal(this, session);
        assert.ok(signal instanceof AbortSignal && !signal.aborted);
        calls.push(method);
        const seq = 2 - calls.length;
        assert.deepEqual(request, {
          address: { kind: 'session', sessionId: 's' },
          throughSeq: 2,
          beforeSeq: seq + 1,
          maxMessages: 1,
        });
        return { ok: true, value: { cursor: 2, records: [record(seq)], hasMore: seq > 0 } };
      };
    }
    const result = await read(session);
    assert.deepEqual(calls, [methods[0], methods[0]]);
    assert.equal(result.status, 'complete');
    assert.deepEqual(
      result.documents.map((doc) => doc.blocks[0].text),
      ['message 0', 'message 1', 'message 2']
    );
  });
}

test('a failed events request is not retried through the deprecated endpoint', async () => {
  let pageCalls = 0;
  const result = await read({
    follow,
    events: async () => ({ ok: false, error: { code: 'denied', message: 'Access denied' } }),
    page() {
      pageCalls++;
    },
  });
  assert.equal(result.status, 'error');
  assert.equal(result.errors[0].code, 'denied');
  assert.equal(pageCalls, 0);
});

test('history requires both follow and a supported pagination method', async () => {
  for (const session of [{ follow }, { events() {} }, { page() {} }]) {
    const result = await read(session);
    assert.equal(result.status, 'error');
    assert.equal(result.errors[0].code, 'unsupported-host');
  }
});
