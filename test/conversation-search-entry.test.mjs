import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { installConversationSearch } from '../src/conversation-search.js';

function setup(t, { rightSidebar = true, overlay = true, catalog } = {}) {
  const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true });
  const { document } = window;
  globalThis.window = window;
  globalThis.document = document;
  globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.querySelector('main'));
  const cleanups = [];
  const components = new Map();
  const subscribers = new Set();
  let sessionId;
  const sidebarRight = {
    mounted: {
      getSnapshot: () => sessionId,
      subscribe(listener) { subscribers.add(listener); return () => subscribers.delete(listener); },
    },
    openTab: t.mock.fn(),
    active: () => null,
    hide() {},
  };
  const config = { getSnapshot: () => ({
    status: 'ready', value: { showSidebarEntry: false, defaultTitleOnly: true, defaultIncludeArchived: true },
  }) };
  const effect = attach => cleanups.push(attach());
  const slots = {
    inject(name, attach) { if (name !== 'shell.overlay' || overlay) effect(attach); },
    register({ name }, Component) { components.set(name, Component); return () => components.delete(name); },
  };
  const ctx = {
    effect,
    sessions: catalog?.sessions,
    inject(keys, attach) {
      if (rightSidebar && keys.includes('sidebarRight')) attach({
        sidebarRight, sidebarRightTabs: { register() {} }, slots, effect,
      });
      if (keys.includes('configForms')) attach({
        configForms: { get: () => config, whileServed() {} },
        locale: { register() {} },
        effect,
      });
      if (catalog && keys.includes('uiWorkspace')) attach({
        uiWorkspace: { openSession() {} },
        workspaces: catalog.workspaces,
        layout: { panelInfo: { getSnapshot: () => ({ activePanelId: null }), subscribe: () => () => {} } },
        effect,
      });
    },
    slots,
  };
  const h = React.createElement;
  const ui = {
    Button: ({ size, variant, ...props }) => h('button', props),
    Input: ({ icon, ...props }) => h('input', props),
    Modal: ({ title, children }) => h('div', { role: 'dialog', 'aria-label': title }, children),
  };
  const search = installConversationSearch(ctx, React, ui, { closeFind() {} });
  t.after(async () => {
    await act(() => root.unmount());
    for (const stop of cleanups.reverse()) stop?.();
    assert.equal(subscribers.size, 0);
    window.close();
    delete globalThis.cancelAnimationFrame;
    delete globalThis.requestAnimationFrame;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    delete globalThis.window;
    delete globalThis.document;
  });
  return {
    document,
    sidebarRight,
    search,
    setSession: id => act(() => {
      sessionId = id;
      for (const listener of subscribers) listener();
    }),
    render: () => act(() => root.render(h(React.Fragment, null,
      h(components.get('sidebar.footer.action'), { wide: true }),
      overlay && h(components.get('shell.overlay')),
    ))),
    renderDock: (id, close) => act(() => root.render(h(components.get('sidebar.right.pane.tab'), {
      sessionId: id,
      useTabInfo: () => ({
        tab: { id, visible: true, navigation: { revision: 0 }, actions: { close } },
        panel: { isFloating: false }, sidebar: { fullscreen: false },
      }),
    }))),
  };
}

test('the left launcher is visible only where the right sidebar cannot open', async t => {
  const fixture = setup(t);
  const launcher = () => fixture.document.querySelector('main > button');
  await fixture.render();
  assert.ok(launcher());

  await fixture.setSession('a');
  assert.equal(launcher(), null);
  await act(() => fixture.search.open());
  assert.equal(fixture.sidebarRight.openTab.mock.callCount(), 1);
  assert.equal(fixture.document.querySelector('[role="dialog"]'), null);

  await fixture.setSession('b');
  assert.equal(launcher(), null);
  await fixture.setSession(null);
  assert.ok(launcher());
  await act(() => launcher().click());
  assert.ok(fixture.document.querySelector('[role="dialog"]'));
});

test('a foreground change leaves both sessions’ sidebar layouts to the host', async t => {
  const fixture = setup(t);
  const close = t.mock.fn();
  await fixture.setSession('a');
  await fixture.renderDock('a', close);
  await fixture.setSession('b');
  await act(() => new Promise(resolve => requestAnimationFrame(resolve)));
  assert.equal(close.mock.callCount(), 0, 'keep the departing Search tab in the original session');
  assert.equal(fixture.sidebarRight.openTab.mock.callCount(), 0, 'keep the destination sidebar closed');
  await act(() => fixture.search.open());
  assert.equal(fixture.sidebarRight.openTab.mock.callCount(), 1, 'an explicit search still opens the right sidebar');
});

test('the fallback launcher ignores the old visibility setting and applies saved search filters', async t => {
  const fixture = setup(t, { rightSidebar: false, overlay: false });
  await fixture.setSession('a');
  await fixture.render();
  await act(() => fixture.document.querySelector('main > button').click());
  const dialog = fixture.document.querySelector('[role="dialog"]');
  assert.ok(dialog);
  assert.equal(dialog.querySelector('input[type="checkbox"]').checked, true);
  assert.deepEqual([...dialog.querySelectorAll('select')].map(field => field.value), ['all', 'ordinary-including-archived']);
});

test('workspace and archive filters intersect before requesting a scan', async t => {
  const ids = ['a-open', 'a-archive', 'b-archive', 'ungrouped-archive'];
  const store = data => ({ getSnapshot: () => ({ ...data, phase: 'ready' }), subscribe: () => () => {} });
  const fixture = setup(t, { rightSidebar: false, catalog: {
    sessions: { list: store({ ids, byId: Object.fromEntries(ids.map(id => [id, { id, title: id }])) }) },
    workspaces: { list: store({
      items: [
        { workspaceId: 'a', title: 'default-workspace', sessionIds: ids.slice(0, 2) },
        { workspaceId: 'b', title: 'Project B', sessionIds: [ids[2]] },
      ],
      archivedSessionIds: ids.slice(1),
    }) },
  } });
  const starts = [];
  t.mock.method(globalThis, 'fetch', async (_url, { body }) => {
    const input = JSON.parse(body);
    if (input.action === 'cancel') return Response.json({ cancelled: true });
    starts.push(input);
    const n = input.sessionIds.length;
    return Response.json({ version: 1, requestId: input.requestId, scope: input.scope,
      cursor: null, items: [], scanned: n, total: n, failed: 0, skipped: 0, complete: true });
  });
  await fixture.render();
  await act(() => fixture.search.open('needle'));
  assert.match(fixture.document.querySelector('option[value="workspace:a"]').textContent, /^(Default workspace|默认工作区)$/u);
  const select = (index, value) => {
    const field = fixture.document.querySelectorAll('select')[index];
    field.value = value;
    field.dispatchEvent(new fixture.document.defaultView.Event('change', { bubbles: true }));
  };
  await act(async () => {
    select(0, 'workspace:a');
    select(1, 'ordinary-archived');
    await new Promise(resolve => setTimeout(resolve, 300));
  });
  assert.equal(starts.length, 1);
  assert.deepEqual(starts[0].sessionIds, ['a-archive']);
  assert.equal(starts[0].scope, 'ordinary-archived');
  await act(async () => {
    select(0, 'ungrouped');
    await new Promise(resolve => setTimeout(resolve, 300));
  });
  assert.deepEqual(starts[1].sessionIds, ['ungrouped-archive']);
});
