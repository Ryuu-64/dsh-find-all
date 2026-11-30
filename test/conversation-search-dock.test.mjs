import assert from 'node:assert/strict';
import test from 'node:test';
import { installSearchDock } from '../src/conversation-search-dock.js';

function setup(t) {
  let selected = 'source', surfaceReady = false, notify, Body, updateDone;
  const cleanups = [];
  const effect = attach => cleanups.push(attach());
  const animation = { transitionProperty: 'grid-template-columns', finish: t.mock.fn() };
  const frame = { getAnimations: () => [animation] };
  const panel = { closest: () => frame };
  const element = { closest: () => panel };
  const react = {
    createElement() {}, useRef: () => ({ current: element }), useLayoutEffect: effect,
  };
  const focusResult = t.mock.fn();
  const sidebar = {
    mounted: {
      getSnapshot: () => selected,
      subscribe(listener) { notify = listener; return () => { notify = undefined; }; },
    },
    active: () => null,
    openTab: t.mock.fn(() => { if (!surfaceReady) throw new Error('no session surface is mounted'); }),
    hide() {},
  };
  const host = {
    sidebarRight: sidebar, sidebarRightTabs: { register() {} }, effect,
    slots: {
      inject(name, attach) { if (name === 'sidebar.right.pane.tab') attach(); },
      register(_, Component) { Body = Component; },
    },
  };
  const getDock = installSearchDock({ inject: (_, attach) => attach(host) }, react, {}, key => key, {
    activate() {}, foregroundChanged() {}, availabilityChanged() {}, focusResult,
  });
  globalThis.CSS = { supports: () => true };
  globalThis.document = {
    startViewTransition({ update }) {
      updateDone = update();
      return { ready: updateDone, finished: updateDone };
    },
  };
  const requestFrame = globalThis.requestAnimationFrame = t.mock.fn();
  globalThis.cancelAnimationFrame = () => {};
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => {
    for (const stop of cleanups.reverse()) stop?.();
    delete globalThis.CSS;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });
  function select(sessionId) { selected = sessionId; notify(); }
  function mount(sessionId) {
    Body({ sessionId, useTabInfo: () => ({
      tab: { id: sessionId, visible: true, navigation: { revision: 0 } },
      panel: { isFloating: false }, sidebar: { fullscreen: false },
    }) });
  }
  mount('source');
  return {
    select, mount, focusResult, requestFrame, sidebar, animation,
    open(sessionId) {
      getDock().openResult(sessionId, false, true, () => { select(sessionId); return true; });
      return updateDone;
    },
    adoptSurface() { surfaceReady = true; },
  };
}

test('the target Search mount releases the held frame and preserves result focus', async t => {
  const fixture = setup(t);
  let completed = false;
  fixture.open('target').then(() => { completed = true; });
  await Promise.resolve();
  assert.equal(fixture.sidebar.openTab.mock.callCount(), 1, 'the host has not adopted the target surface yet');
  assert.equal(completed, false);

  fixture.adoptSurface();
  t.mock.timers.tick(16);
  assert.equal(fixture.sidebar.openTab.mock.callCount(), 2, 'retry can open Search on the newly mounted surface');
  fixture.mount('target');
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(completed, true, 'paint can resume before the fallback timer');
  assert.equal(fixture.animation.finish.mock.callCount(), 1);
  assert.equal(fixture.requestFrame.mock.callCount(), 0);
  assert.deepEqual(fixture.focusResult.mock.calls[0].arguments[1], { sessionId: 'target', summary: false });
});

test('leaving the destination cancels its pending reveal and does not finish unrelated motion', async t => {
  const fixture = setup(t);
  const updateDone = fixture.open('target');
  await Promise.resolve();
  fixture.select('unrelated');
  fixture.mount('unrelated');
  await Promise.resolve();
  await updateDone;
  fixture.adoptSurface();
  t.mock.timers.tick(600);
  assert.equal(fixture.sidebar.openTab.mock.callCount(), 1);
  assert.equal(fixture.animation.finish.mock.callCount(), 0);
  assert.equal(fixture.focusResult.mock.callCount(), 0);
});
