const KIND = 'find-all-conversation-search';
const ID = '@ryuu-64/dsh-find-all/search';
const RESULT_SWITCH = 'find-all-result-switch';

function finishSidebarMotion(root) {
  const panel = root.closest('[data-sidebar-right-panel]');
  const frame = panel?.closest(':has(> [data-shell-overlay])');
  for (const animation of frame?.getAnimations?.() ?? []) {
    if (animation.transitionProperty === 'grid-template-columns') animation.finish();
  }
  for (const animation of panel?.getAnimations?.({ subtree: true }) ?? []) {
    if (animation.transitionProperty === 'transform' &&
        animation.effect?.target?.matches('[data-dockkit-host="dock"],[data-dockkit-empty],[data-dockkit-divider]')) {
      animation.finish();
    }
  }
}

export function installSearchDock(ctx, react, ui, locale, view) {
  let dock = null;
  ctx.inject(['sidebarRight', 'sidebarRightTabs'], host => {
    const sidebar = host.sidebarRight;
    if (typeof sidebar?.mounted?.subscribe !== 'function' || typeof sidebar.mounted.getSnapshot !== 'function' ||
        typeof sidebar.openTab !== 'function' || typeof sidebar.active !== 'function' ||
        typeof sidebar.hide !== 'function' || typeof host.sidebarRightTabs?.register !== 'function') return;

    let active = null, ready = false;
    let focusInputFor, focusResult, resultSwitch;
    const h = react.createElement;
    const OpenIcon = ui.IconSearchOutlineRegular || ui.IconSearchOutline16;
    const foreground = () => sidebar.mounted.getSnapshot();

    function reveal(id) {
      if (!ready || !id || foreground() !== id) return false;
      try {
        if (sidebar.active()?.kind !== KIND || !sidebar.isExpanded?.()) sidebar.openTab(KIND);
        return true;
      } catch (_) { return false; }
    }

    function foregroundChanged() {
      const sessionId = foreground();
      if (active?.sessionId !== sessionId) active = null;
      if (focusInputFor !== sessionId) focusInputFor = undefined;
      if (focusResult?.sessionId !== sessionId) focusResult = undefined;
      view.foregroundChanged();
      if (resultSwitch) queueMicrotask(resultSwitch.sync);
    }

    function switchResult(sessionId, activate, nextFocus) {
      resultSwitch?.finish();
      focusResult = nextFocus;
      const source = foreground();
      let retry, timeout, settled, revealed;
      const operation = { sessionId, finish, sync };
      resultSwitch = operation;
      function finish() {
        clearTimeout(timeout);
        clearTimeout(retry);
        if (resultSwitch === operation) {
          resultSwitch = undefined;
          if (focusResult?.sessionId === sessionId) focusResult = undefined;
        }
        settled?.();
      }
      function sync() {
        if (resultSwitch !== operation || !settled) return;
        const selected = foreground();
        if (selected !== source && selected !== sessionId) return finish();
        if (selected !== sessionId) return;
        if (active?.sessionId === sessionId) {
          try { finishSidebarMotion(active.element); }
          finally { finish(); }
          return;
        }
        if (revealed || retry !== undefined) return;
        revealed = reveal(sessionId);
        // DSH can select a session before its sidebar store is available.
        if (!revealed) retry = setTimeout(() => {
          retry = undefined;
          sync();
        }, 16);
      }
      const update = () => {
        if (resultSwitch !== operation) return;
        if (foreground() !== source || !activate()) return finish();
        return new Promise(resolve => {
          settled = resolve;
          timeout = setTimeout(finish, 600);
          queueMicrotask(sync);
        });
      };
      if (typeof document.startViewTransition === 'function' &&
          globalThis.CSS?.supports?.('selector(:active-view-transition-type(find-all-result-switch))')) {
        // Hold the displayed frame until the destination has its own Search seat.
        const transition = document.startViewTransition({ update, types: [RESULT_SWITCH] });
        transition.ready.catch(() => {});
        transition.finished.catch(() => {});
      } else {
        void update();
      }
    }

    function Body({ sessionId, useTabInfo }) {
      const info = useTabInfo();
      const visible = info.tab.visible;
      const floating = info.panel.isFloating;
      const navigation = info.tab.navigation.revision;
      const root = react.useRef(null);
      react.useLayoutEffect(() => {
        if (!visible) return;
        const occurrence = { sessionId, tabId: info.tab.id,
          element: root.current, floating, fullscreen: info.sidebar.fullscreen && !floating };
        active = occurrence;
        view.activate();
        const shouldFocus = focusInputFor === sessionId || (navigation > 0 && document.activeElement === document.body);
        if (focusInputFor === sessionId) focusInputFor = undefined;
        if (shouldFocus) view.focusInput(root.current);
        if (focusResult?.sessionId === sessionId) {
          const intent = focusResult;
          focusResult = undefined;
          view.focusResult(root.current, intent);
        }
        // The transition is holding paint. Signal readiness after the host's layout effects.
        if (resultSwitch?.sessionId === sessionId) queueMicrotask(resultSwitch.sync);
        return () => {
          if (active === occurrence) active = null;
        };
      }, [sessionId, info.tab.id, visible, floating, info.sidebar.fullscreen, navigation]);
      return visible ? h('div', { ref: root, className: 'dsh-find-all-dock' }, h(view.Panel, { docked: true })) : null;
    }

    function Title() {
      react.useSyncExternalStore(view.subscribe, view.getRevision);
      return h(react.Fragment, null, OpenIcon ? h(OpenIcon, { size: 14 }) : null, locale('dockTitle'));
    }

    host.effect(() => host.sidebarRightTabs.register({
      id: ID, kind: KIND, title: () => locale('dockTitle'),
      guide: [{ id: 'search', order: 40, commandId: 'dsh-find-all.search-conversations',
        title: () => locale('dockTitle'), description: () => locale('dockDescription'), icon: OpenIcon }],
    }), 'find-all: right-sidebar search type');
    host.slots.inject('sidebar.right.pane.tab', () => host.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, Body));
    host.slots.inject('sidebar.right.pane.tab.title', () => host.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, Title));
    host.effect(() => {
      ready = true;
      const stop = sidebar.mounted.subscribe(foregroundChanged);
      const owner = {
        canShow: () => ready && !!foreground(),
        show() {
          const sessionId = foreground();
          focusInputFor = sessionId;
          if (!reveal(sessionId)) { focusInputFor = undefined; return false; }
          if (active?.sessionId === sessionId) {
            view.focusInput(active.element);
            focusInputFor = undefined;
          }
          return true;
        },
        openResult(sessionId, summary, focus, activate) {
          if (active?.fullscreen) {
            sidebar.hide(active.tabId);
          } else if (active && !active.floating && sessionId !== foreground()) {
            switchResult(sessionId, activate, focus ? { sessionId, summary } : undefined);
            return;
          }
          activate();
        },
      };
      dock = owner;
      view.availabilityChanged();
      return () => {
        ready = false;
        stop();
        resultSwitch?.finish();
        active = null;
        focusInputFor = focusResult = undefined;
        if (dock === owner) dock = null;
        view.availabilityChanged();
      };
    });
  });
  return () => dock;
}
