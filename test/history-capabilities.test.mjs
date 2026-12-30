import assert from 'node:assert/strict';
import test from 'node:test';
import { setup } from './helpers/search-ui.mjs';

// This fixture omits MarkdownText. A supported history API must get past
// the history check and report the missing renderer separately.
for (const method of [null, 'page', 'events']) {
  test(`whole-conversation status with ${method ?? 'no pagination'}`, async (t) => {
    const session = { follow() {} };
    if (method) session[method] = () => {};
    const ui = setup({ session });
    t.after(ui.finish);
    const view = await ui.mount('history-capability');
    ui.open(view.anchor);
    ui.search('needle');
    await ui.advance(500);
    assert.equal(ui.count(), 'Unavailable');
    assert.match(ui.status(), method ? /prepare searchable text/ : /read conversation history/);
  });
}
