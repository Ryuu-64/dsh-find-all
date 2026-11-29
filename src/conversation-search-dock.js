const KIND = 'find-all-conversation-search';
const ID = '@ryuu-64/dsh-find-all/search';

export function installSearchDock(ctx, react, ui, locale, view) {
  let dock = null;
  ctx.inject(['sidebarRight', 'sidebarRightTabs'], host => {
    const sidebar = host.sidebarRight;
    if (typeof sidebar?.mounted?.subscribe !== 'function' || typeof sidebar.mounted.getSnapshot !== 'function' ||
        typeof sidebar.openTab !== 'function' || typeof sidebar.active !== 'function' ||
        typeof sidebar.hide !== 'function' || typeof host.sidebarRightTabs?.register !== 'function') return;

    let active = null, ready = false;
    let focusInputFor, focusResult;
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
          element: root.current, fullscreen: info.sidebar.fullscreen && !floating };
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
        beforeOpen(sessionId, summary, focus) {
          if (active?.fullscreen) {
            sidebar.hide(active.tabId);
          } else if (focus && sessionId !== foreground()) focusResult = { sessionId, summary };
        },
      };
      dock = owner;
      view.availabilityChanged();
      return () => {
        ready = false;
        stop();
        active = null;
        focusInputFor = focusResult = undefined;
        if (dock === owner) dock = null;
        view.availabilityChanged();
      };
    });
  });
  return () => dock;
}
