// Explicit, cancellable Host batches. No session activation until a row is opened.
import { installConversationSearchSettings } from './conversation-search-settings.js';
import { installSearchDock } from './conversation-search-dock.js';
import { installClientLocale } from './locale.js';

// Document-relative, like official session-log-export, for hosted subpaths.
const ENDPOINT = "api/dsh-find-all/search";
const UNARCHIVED = 'ordinary-unarchived', ALL_STATUSES = 'ordinary-including-archived', ARCHIVED = 'ordinary-archived';
const ALL_WORKSPACES = 'all', UNGROUPED = 'ungrouped';
const PAGE_MATCH_TARGET = 20;
const EMPTY = { items: [], cursor: null, scanned: 0, total: 0, failed: 0, skipped: 0, complete: false };
const LOCALE = 'dsh-find-all.conversations';
const zh = {
  title: '对话全文搜索', close: '关闭对话全文搜索', placeholder: '搜索标题和正文…', titlePlaceholder: '搜索标题…',
  dockTitle: '搜索', dockDescription: '搜索所有工作区的对话', unarchive: '取消归档',
  jump: '定位到命中消息', jumping: '正在定位…', jumpFailed: '无法定位到这处命中。请重试或刷新搜索。',
  dockHelp: '点击标题打开对话，点击摘要定位到命中消息。',
  workspace: '工作区', allWorkspaces: '所有工作区', ungrouped: '未分组', defaultWorkspace: '默认工作区',
  untitledWorkspace: '未命名工作区', missingWorkspace: '工作区不可用',
  archiveFilter: '筛选会话', hideArchived: '隐藏已归档', showArchived: '全部对话（显示已归档）', onlyArchived: '仅显示已归档',
  unarchived: '未归档', allStatuses: '全部状态', archived: '已归档',
  scopeDetails: '在当前连接的服务中按工作区和归档状态搜索普通非空会话。搜索不包含子代理会话。',
  restore: '取消归档并打开', restoring: '正在取消归档…', unarchivedResult: '已取消归档。',
  restoreUnavailable: '当前宿主不支持取消归档。', restoreUnconfirmed: '未能确认取消归档，尚未打开；请稍后重试。',
  restoredOpenFailed: '已取消归档，但未能打开对话。可返回结果重试。', restoredFindFailed: '已取消归档，但未能接入聊天正文查找。可返回结果重试。', archivedNow: '该对话已归档；请使用“取消归档并打开”。',
  help: '搜索说明', shown: '{n}个对话', page: '已显示{n}个对话 · 还有未搜索的对话',
  unavailableShort: '搜索服务暂不可用', stoppedShort: '搜索已停止', partialShort: '搜索结果不完整', noMatchesYet: '暂未找到匹配的对话',
  semantics: '字面子串匹配，不区分大小写；正文含原始 Markdown，不含思考或工具内容。',
  handoff: '打开对话后继续用此关键词查找，不直接跳到摘要原句。原始 Markdown 位置不是页面位置；跨格式的可见短语可能不匹配，会话内查找结果也可能不同。',
  snapshot: '候选列表在开始时固定；新增或修改对话后，在搜索框按 Enter 刷新。',
  emptyQuery: '输入关键词开始搜索。', invalidShort: '请调整搜索关键词', invalid: '关键词最多 500 个字符，不能包含空字符。',
  pending: '正在扫描对话…', unavailable: '完整搜索服务不可用；请检查服务端扩展和连接后重试。已确认的结果保留。',
  stopped: '搜索已停止；保留已确认的结果，扫描尚未完成。', failedList: '会话列表暂不可用，请重试。',
  loading: '正在读取会话列表…', unsupported: '当前宿主暂不支持对话全文搜索。',
  noMatches: '未找到匹配的对话。',
  more: '继续加载结果', titleOnly: '仅标题', progress: '已扫描 {n} / {total} 个对话', partial: '结果不完整：{failed} 个读取失败，{skipped} 个跳过。', incomplete: '尚有对话未扫描。', retry: '重试', cancel: '停止搜索',
  untitled: '未命名对话',
  order: '自动扫描并逐步显示，直到本页找到至少 20 个匹配对话或扫描完毕；继续加载可查下一页。结果按扫描顺序显示。',
  missing: '该对话已不在可打开的列表中，可能已归档、删除或失去访问权限。',
  opening: '正在打开对话…', openFailed: '未能打开该对话。可以返回结果重试。',
  chatNeeded: '未能接入该对话的聊天正文。请切换到 Chat／聊天视图，再从搜索结果重试。',
  interrupted: '已停止继续查找；可重新打开搜索结果。', back: '返回搜索结果',
};
const en = {
  title: 'Full-text conversation search', close: 'Close full-text conversation search', placeholder: 'Search titles and message text…', titlePlaceholder: 'Search titles…',
  dockTitle: 'Search', dockDescription: 'Search conversations across all workspaces', unarchive: 'Unarchive',
  jump: 'Go to matching message', jumping: 'Locating match…', jumpFailed: 'Could not locate this match. Try again or refresh the search.',
  dockHelp: 'Select a title to open its conversation, or an excerpt to go to the matching message.',
  workspace: 'Workspace', allWorkspaces: 'All workspaces', ungrouped: 'Ungrouped', defaultWorkspace: 'Default workspace',
  untitledWorkspace: 'Untitled workspace', missingWorkspace: 'Workspace unavailable',
  archiveFilter: 'Filter sessions', hideArchived: 'Hide archived', showArchived: 'All conversations (show archived)', onlyArchived: 'Archived only',
  unarchived: 'Unarchived', allStatuses: 'All statuses', archived: 'Archived',
  scopeDetails: 'Searches ordinary, nonempty conversations on the connected server by workspace and archive status. Subagent conversations are excluded.',
  restore: 'Unarchive and open', restoring: 'Unarchiving…', unarchivedResult: 'Conversation unarchived.',
  restoreUnavailable: 'This Host does not support unarchiving.', restoreUnconfirmed: 'Unarchiving could not be confirmed, so the conversation was not opened. Try again shortly.',
  restoredOpenFailed: 'Unarchived, but the conversation could not be opened. Return to the results to retry.', restoredFindFailed: 'Unarchived, but chat text could not be reached for find. Return to the results to retry.', archivedNow: 'This conversation is archived. Use Unarchive and open.',
  help: 'Search help', shown: '{n} conversations', page: '{n} conversations shown · More conversations remain unsearched',
  unavailableShort: 'Search service unavailable', stoppedShort: 'Search stopped', partialShort: 'Search results are incomplete', noMatchesYet: 'No matching conversations yet',
  semantics: 'Case-insensitive literal substring search. Body text includes raw Markdown, but excludes reasoning and tool content.',
  handoff: 'Open a conversation to continue finding this query, without an exact-message jump. Raw Markdown offsets are not page positions; phrases crossing formatting may not match, and in-conversation find may differ.',
  snapshot: 'Candidates are fixed when the scan starts. Press Enter in the search field to refresh after adding or changing conversations.',
  emptyQuery: 'Enter a query to search.', invalidShort: 'Adjust your search query', invalid: 'Use at most 500 characters, without null characters.',
  pending: 'Scanning conversations…', unavailable: 'Full search service unavailable. Check the server extension and connection, then retry. Confirmed results are kept.',
  stopped: 'Search stopped. Confirmed results are kept; the scan is incomplete.', failedList: 'Conversation list unavailable. Try again.',
  loading: 'Loading conversation list…', unsupported: 'Full-text conversation search is unsupported on this Host.',
  noMatches: 'No matching conversations found.',
  more: 'Load more results', titleOnly: 'Titles only', progress: '{n} / {total} conversations scanned', partial: 'Incomplete results: {failed} failed, {skipped} skipped.', incomplete: 'Some conversations remain unscanned.', retry: 'Retry', cancel: 'Stop search',
  untitled: 'Untitled conversation',
  order: 'Automatically scans and shows matches until at least 20 more conversations are found or the scan finishes. Load more results for the next page. Results follow scan order.',
  missing: 'This conversation is no longer openable. It may be archived, deleted, or inaccessible.',
  opening: 'Opening conversation…', openFailed: 'Could not open this conversation. Return to the results to retry.',
  chatNeeded: 'The conversation’s chat content is unavailable. Switch to Chat view, then retry from the search results.',
  interrupted: 'Find handoff stopped. You can reopen the search results.', back: 'Back to search results',
};

function catalog(sessions, workspaces, scope, workspace) {
  const list = sessions?.list?.getSnapshot?.();
  const spaces = workspaces?.list?.getSnapshot?.();
  if (!list || !spaces || !Array.isArray(list.ids) || !list.byId || !Array.isArray(spaces.items) || !Array.isArray(spaces.archivedSessionIds)) return { status: 'unsupported', rows: [] };
  if (spaces.state === 'error') return { status: 'failedList', rows: [] };
  if (list.phase !== 'ready' || spaces.phase !== 'ready' || spaces.state === 'loading') return { status: 'loading', rows: [] };
  const archived = new Set(spaces.archivedSessionIds);
  const membership = new Map();
  const workspaceOptions = [];
  for (const space of spaces.items) {
    const option = { id: `workspace:${space.workspaceId}`, title: typeof space.title === 'string' ? space.title : '' };
    workspaceOptions.push(option);
    for (const id of space.sessionIds || []) if (!membership.has(id)) membership.set(id, option);
  }
  const rows = [];
  for (const id of list.ids) {
    const row = list.byId[id];
    const isArchived = archived.has(id), group = membership.get(id);
    if (!row || row.id !== id || row.origin === 'subagent' || row.blank ||
        (scope !== ALL_STATUSES && isArchived !== (scope === ARCHIVED)) ||
        (workspace !== ALL_WORKSPACES && workspace !== (group?.id ?? UNGROUPED))) continue;
    rows.push({ id, archived: isArchived, title: typeof row.title === 'string' ? row.title.trim() : '', updatedAt: Number.isFinite(row.updatedAt) ? row.updatedAt : 0, workspace: group?.title || '', selected: row.retainedBy?.mainView > 0 });
  }
  return { status: 'ready', rows, workspaces: workspaceOptions };
}

function merge(rows, content) {
  const valid = new Map(rows.map(row => [row.id, row]));
  return { ...content, items: content.items.filter(item => valid.has(item.sessionId)).map(item => ({ ...valid.get(item.sessionId), ...item, archived: valid.get(item.sessionId).archived })) };
}

function literalMatcher(query) {
  return new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
}
function literalRanges(text, query) {
  const needle = query.trim(), ranges = [];
  if (needle) for (const match of text.matchAll(literalMatcher(needle))) ranges.push({ start: match.index, end: match.index + match[0].length });
  return ranges;
}
function highlightedText(h, text, ranges) {
  const parts = [];
  let cursor = 0;
  for (const { start, end } of ranges) {
    parts.push(text.slice(cursor, start), h('mark', { key: start, className: 'dsh-find-all-conversations-match' }, text.slice(start, end)));
    cursor = end;
  }
  parts.push(text.slice(cursor));
  return parts;
}
function searchValue(value, requestId, query, scope) {
  if (!value || value.version !== 1 || value.requestId !== requestId || value.scope !== scope || !Array.isArray(value.items) ||
      !(value.cursor === null || (typeof value.cursor === 'string' && value.cursor.length > 0)) ||
      typeof value.complete !== 'boolean' || value.complete !== (value.cursor === null) ||
      ['scanned', 'total', 'failed', 'skipped'].some(key => !Number.isSafeInteger(value[key]) || value[key] < 0) || value.scanned > value.total || (value.complete && value.scanned !== value.total)) return null;
  const items = [];
  for (const row of value.items) {
    if (!row || typeof row.sessionId !== 'string' || typeof row.archived !== 'boolean' || typeof row.titleMatch !== 'boolean' || typeof row.bodyMatch !== 'boolean' ||
        !(row.titleMatch || row.bodyMatch) || (row.title !== undefined && typeof row.title !== 'string') || typeof row.snippet !== 'string' || !Array.isArray(row.ranges)) return null;
    let last = 0;
    for (const range of row.ranges) {
      if (!range || !Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < last || range.end <= range.start ||
          range.end > row.snippet.length || !literalRanges(row.snippet.slice(range.start, range.end), query).some(match => match.start === 0 && match.end === range.end - range.start)) return null;
      last = range.end;
    }
    const message = row.message;
    const anchor = message && typeof message.messageId === 'string' && message.messageId &&
      ['seq', 'contentIndex', 'start', 'end', 'excerptStart', 'excerptEnd'].every(key => Number.isSafeInteger(message[key]) && message[key] >= 0) &&
      row.ranges.length === 1 && message.excerptStart <= message.start && message.end <= message.excerptEnd &&
      message.end - message.start === row.ranges[0].end - row.ranges[0].start;
    items.push({ sessionId: row.sessionId, archived: row.archived, ...(row.title !== undefined ? { title: row.title } : {}), titleMatch: row.titleMatch, bodyMatch: row.bodyMatch, snippet: row.snippet, ranges: row.ranges, ...(anchor ? { message } : {}) });
  }
  return { items, cursor: value.cursor, scanned: value.scanned, total: value.total, failed: value.failed, skipped: value.skipped, complete: value.complete };
}

export function installConversationSearch(ctx, react, ui, bridge) {
  const h = react.createElement;
  let services = null, mounted = true, epoch = 0, request = null, timer = 0;
  let scanId = null, mode = 'title-body', archiveScope = UNARCHIVED, workspace = ALL_WORKSPACES;
  let titleOnlyDefault = false, includeArchivedDefault = false;
  let restoreOperation = null, restoreFeedback = null;
  const invalidateRestoreNavigation = () => { if (restoreOperation) restoreOperation.navigate = false; restoreFeedback = null; };
  let open = false, modalOpen = false, query = '', body = 'idle', content = EMPTY, scroll = 0, notice = '', focusOrigin = null;
  let dockJump = null, dockFeedback = null;
  let handoff = null, handoffTimer = 0, handoffStops = [], listStops = [], lastCatalogStatus = '';
  const listeners = new Set();
  let revision = 0;
  const publish = () => { revision++; for (const listener of listeners) listener(); };
  const t = installClientLocale(ctx, LOCALE, { zh, en }, publish);
  const workspaceLabel = title => title === 'default-workspace' ? t('defaultWorkspace') : title || t('untitledWorkspace');
  const subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  const getRevision = () => revision;
  const getDock = installSearchDock(ctx, react, ui, t, {
    Panel, subscribe, getRevision,
    activate() { if (mounted && !open) activateSearch(); },
    foregroundChanged() { bridge.clearJump?.(); publish(); },
    availabilityChanged: publish,
    focusInput(root) { root?.querySelector('input[type="search"]')?.focus({ preventScroll: true }); },
    focusResult(root, intent) {
      const buttons = root?.querySelectorAll('[data-search-action]') ?? [];
      [...buttons].find(button => button.dataset.searchSession === intent.sessionId &&
        button.dataset.searchAction === (intent.summary ? 'summary' : 'title'))?.focus({ preventScroll: true });
    },
  });
  const readDefaults = installConversationSearchSettings(ctx, react, ui);
  const canShowDock = () => !!ui.Input && getDock()?.canShow();
  let hasOverlay = false;
  const currentCatalog = (scope = archiveScope) => {
    try { return services ? catalog(ctx.sessions, services.workspaces, scope, workspace) : { status: 'unsupported', rows: [] }; }
    catch (_) { return { status: 'failedList', rows: [] }; }
  };
  const cancelRequest = () => {
    epoch++; clearTimeout(timer); timer = 0; request?.abort(); request = null;
    const id = scanId; scanId = null;
    if (id) {
      content = { ...content, cursor: null };
      try { Promise.resolve(fetch(ENDPOINT, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version: 1, action: 'cancel', requestId: id }), keepalive: true })).catch(() => {}); } catch (_) {}
    }
  };
  function cancelHandoff(message = '') {
    if (!handoff) return;
    handoff = null; clearTimeout(handoffTimer); handoffTimer = 0;
    for (const stop of handoffStops) stop(); handoffStops = [];
    notice = message; publish();
  }
  function stopLists() { for (const stop of listStops) stop(); listStops = []; }
  function watchLists() {
    stopLists();
    if (!services || !open) return;
    const changed = () => {
      const status = currentCatalog().status;
      if (status !== 'ready' && (scanId || body === 'pending')) {
        const unfinished = body === 'pending' || !content.complete;
        cancelRequest(); if (unfinished) body = 'stopped';
      }
      const wasReady = lastCatalogStatus === 'ready'; lastCatalogStatus = status;
      if (!wasReady && status === 'ready' && body === 'idle') schedule();
      publish();
    };
    listStops = [ctx.sessions.list.subscribe(changed), services.workspaces.list.subscribe(changed)];
    changed();
  }
  function schedule() {
    clearDockJump(); cancelRequest(); content = EMPTY;
    const q = query.trim();
    body = !q ? 'idle' : q.length > 500 || q.includes('\0') ? 'invalid' : 'pending';
    if (body !== 'pending' || !open) { publish(); return; }
    if (currentCatalog().status !== 'ready') { body = 'idle'; publish(); return; }
    timer = setTimeout(() => { timer = 0; scanBatch(false); }, 250);
    publish();
  }
  async function scanBatch(next) {
    if (!mounted || !open || request || currentCatalog().status !== 'ready') return;
    const q = query.trim(), searchMode = mode, searchScope = archiveScope, owner = services, generation = epoch;
    if (next && (!scanId || !content.cursor)) return;
    const controller = new AbortController(); request = controller;
    const alive = () => mounted && open && services === owner && epoch === generation && request === controller && query.trim() === q && mode === searchMode && archiveScope === searchScope && !controller.signal.aborted;
    const target = content.items.length + PAGE_MATCH_TARGET;
    body = 'pending'; publish();
    if (!alive()) return;
    try {
      const id = next ? scanId : crypto.randomUUID(); scanId = id;
      const rows = currentCatalog().rows, seenCursors = new Set();
      if (content.cursor) seenCursors.add(content.cursor);
      let continuation = next;
      while (alive()) {
        const previousScanned = content.scanned, previousTotal = content.total;
        const payload = { version: 1, action: continuation ? 'next' : 'start', requestId: id, query: q, mode: searchMode, scope: searchScope,
          ...(continuation ? { cursor: content.cursor } : { sessionIds: rows.map(row => row.id), catalog: rows.map(row => ({ id: row.id, title: row.title })) }) };
        const response = await fetch(ENDPOINT, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), signal: controller.signal });
        if (!alive()) return;
        if (!response.ok) throw new Error('Search unavailable');
        const raw = await response.json();
        if (!alive()) return;
        const value = searchValue(raw, id, q, searchScope);
        if (!value || (continuation && value.total !== previousTotal) ||
            (value.scanned <= previousScanned && !(value.complete && value.total === 0 && !continuation)) ||
            (value.cursor !== null && seenCursors.has(value.cursor))) throw new Error('Invalid or non-progressing search response');
        if (value.cursor) seenCursors.add(value.cursor);
        const accumulated = new Map(content.items.map(item => [item.sessionId, item]));
        for (const item of value.items) accumulated.set(item.sessionId, item);
        content = { ...value, items: [...accumulated.values()] };
        const pageDone = value.complete || accumulated.size >= target;
        body = pageDone ? 'ready' : 'pending';
        publish();
        if (!alive() || pageDone) return;
        continuation = true;
      }
    } catch (_) {
      if (alive()) { cancelRequest(); body = 'unavailable'; publish(); }
    } finally {
      // An aborted page must never release the controller owned by a newer page.
      if (alive()) { request = null; publish(); }
    }
  }
  function activateSearch(seed) {
    const defaults = readDefaults();
    const previousMode = mode, previousScope = archiveScope;
    if (defaults) {
      const nextTitleOnly = defaults.defaultTitleOnly === true;
      const nextIncludeArchived = defaults.defaultIncludeArchived === true;
      // Keep temporary choices until their corresponding profile defaults change.
      if (titleOnlyDefault !== nextTitleOnly) mode = nextTitleOnly ? 'title' : 'title-body';
      if (includeArchivedDefault !== nextIncludeArchived) archiveScope = nextIncludeArchived ? ALL_STATUSES : UNARCHIVED;
      titleOnlyDefault = nextTitleOnly;
      includeArchivedDefault = nextIncludeArchived;
    }
    if (mode !== previousMode || archiveScope !== previousScope || (typeof seed === 'string' && seed !== query)) {
      if (typeof seed === 'string') query = seed;
      scroll = 0; content = EMPTY; body = 'idle';
    }
    const wasOpen = open;
    open = true; notice = '';
    if (!wasOpen) watchLists();
    if (body === 'idle') schedule(); else publish();
  }
  function show(seed) {
    if (!mounted) return;
    invalidateRestoreNavigation();
    cancelHandoff(); focusOrigin = document.activeElement; bridge.closeFind();
    if (ui.Input && getDock()?.show()) {
      modalOpen = false;
      activateSearch(seed);
      return;
    }
    if (!ui.Modal || !ui.Input) { notice = 'unsupported'; publish(); return; }
    modalOpen = true;
    activateSearch(seed);
  }
  function dismiss() {
    invalidateRestoreNavigation();
    const unfinished = body === 'pending' || (!content.complete && !!scanId);
    modalOpen = false; open = false; cancelRequest(); stopLists(); cancelHandoff();
    if (unfinished) body = 'stopped';
    publish();
  }
  function change(value) {
    invalidateRestoreNavigation();
    query = value; scroll = 0; notice = ''; cancelHandoff(); schedule();
  }
  function clearDockJump() {
    dockJump?.abort();
    dockJump = null;
    dockFeedback = null;
    bridge.clearJump?.();
  }
  function openDockResult(row, summary, event) {
    invalidateRestoreNavigation();
    cancelHandoff();
    clearDockJump();
    notice = '';
    const owner = services;
    const current = currentCatalog().rows.find(item => item.id === row.id);
    if (!owner || !current || current.archived) { notice = current?.archived ? 'archivedNow' : 'missing'; publish(); return; }
    const activate = () => {
      if (!mounted || owner !== services) return false;
      try {
        if (!current.selected) owner.uiWorkspace.openSession(row.id);
      } catch (_) {
        notice = 'openFailed'; publish(); return false;
      }
      if (summary && row.message && typeof bridge.jumpToSummary === 'function') jumpToDockResult(row, owner);
      else publish();
      return true;
    };
    try {
      const dock = getDock();
      if (dock) dock.openResult(row.id, summary, event.currentTarget === document.activeElement, activate);
      else activate();
    } catch (_) { notice = 'openFailed'; publish(); return; }
  }
  function jumpToDockResult(row, owner) {
    const controller = new AbortController();
    const selected = () => owner === services && ctx.sessions.list.getSnapshot()?.byId?.[row.id]?.retainedBy?.mainView > 0 &&
      owner.layout.panelInfo.getSnapshot()?.activePanelId === null;
    dockJump = controller;
    dockFeedback = { id: row.id, key: 'jumping' };
    const check = () => { if (!selected()) clearDockJump(); publish(); };
    const stops = [ctx.sessions.list.subscribe(check), owner.layout.panelInfo.subscribe(check)];
    const result = { sessionId: row.id, anchor: row.message, snippet: row.snippet, range: row.ranges[0] };
    publish();
    Promise.resolve().then(() => bridge.jumpToSummary(result, controller.signal)).catch(() => false).then(ok => {
      if (dockJump !== controller || controller.signal.aborted) return;
      dockJump = null;
      dockFeedback = ok || !selected() ? null : { id: row.id, key: 'jumpFailed' };
      publish();
    }).finally(() => stops.forEach(stop => stop()));
  }
  function launch(row, restored = false) {
    invalidateRestoreNavigation();
    const available = currentCatalog(restored ? ALL_STATUSES : archiveScope);
    if (!services || available.status !== 'ready' || !available.rows.some(item => item.id === row.id)) { notice = 'missing'; publish(); return; }
    if (available.rows.find(item => item.id === row.id).archived) { notice = 'archivedNow'; publish(); return; }
    const owner = services, q = query.trim();
    dismiss(); bridge.closeFind(); notice = 'opening';
    const task = { id: row.id, query: q, owner, started: Date.now(), restored };
    handoff = task;
    try {
      owner.uiWorkspace.openSession(row.id);

    } catch (_) { cancelHandoff(restored ? 'restoredOpenFailed' : 'openFailed'); return; }
    function stillSelected() {
      try {
        const row = ctx.sessions.list.getSnapshot().byId[task.id];
        return row?.retainedBy?.mainView > 0 && owner.layout.panelInfo.getSnapshot().activePanelId === null;
      } catch (_) { return false; }
    }
    const navigationChanged = () => { if (handoff === task && !stillSelected()) cancelHandoff('interrupted'); };
    handoffStops = [ctx.sessions.list.subscribe(navigationChanged), owner.layout.panelInfo.subscribe(navigationChanged)];
    publish();
    const attempt = () => {
      handoffTimer = 0;
      if (!mounted || handoff !== task || services !== owner) return;
      if (!stillSelected()) { cancelHandoff(task.restored ? 'restoredOpenFailed' : 'interrupted'); return; }
      const current = currentCatalog(task.restored ? ALL_STATUSES : archiveScope);
      if (current.status !== 'ready' || !current.rows.some(item => item.id === task.id && !item.archived)) { cancelHandoff(task.restored ? 'restoredOpenFailed' : 'missing'); return; }
      if (bridge.openFind(task.id, task.query)) { cancelHandoff(); return; }
      if (Date.now() - task.started > 10000) { cancelHandoff(task.restored ? 'restoredFindFailed' : 'chatNeeded'); return; }
      handoffTimer = setTimeout(attempt, 100);
    };
    // Let the Host Modal unmount/restore focus before focusing the find input.
    handoffTimer = setTimeout(attempt, 0);
  }
  async function restoreAndOpen(row, docked = false) {
    if (restoreOperation) return;
    cancelHandoff();
    const owner = services, available = currentCatalog(ALL_STATUSES);
    const latest = available.rows.find(item => item.id === row.id);
    if (!owner || available.status !== 'ready' || !latest) { notice = 'missing'; publish(); return; }
    if (!latest.archived) { if (!docked) launch(latest, true); return; }
    if (typeof owner.uiWorkspace.unarchiveSession !== 'function') { restoreFeedback = { id: row.id, key: 'restoreUnavailable' }; publish(); return; }
    const operation = { id: row.id, owner, navigate: true };
    restoreOperation = operation; restoreFeedback = null; notice = ''; publish();
    try {
      await owner.uiWorkspace.unarchiveSession(row.id);
      // The RPC cannot be aborted. A superseded successful reply also need not
      // install its archive state, so only the latest ready snapshot permits open.
      if (!mounted || services !== owner || !operation.navigate || !open) return;
      const fresh = currentCatalog(ALL_STATUSES), current = fresh.rows.find(item => item.id === row.id);
      if (fresh.status !== 'ready' || !current || current.archived) {
        restoreFeedback = { id: row.id, key: 'restoreUnconfirmed' }; publish(); return;
      }
      if (!docked) launch(current, true);
      else notice = 'unarchivedResult';
    } catch (_) {
      if (mounted && services === owner && operation.navigate && open) {
        restoreFeedback = { id: row.id, key: 'restoreUnconfirmed' }; publish();
      }
    } finally {
      if (restoreOperation === operation) { restoreOperation = null; if (mounted && services === owner) publish(); }
    }
  }
  function FilterSelect({ label, value, items, onSelect }) {
    const [expanded, setExpanded] = react.useState(false);
    const className = 'dsh-find-all-conversations-filter';
    const selected = items.find(item => item.id === value);
    if (!ui.Menu) return h('select', {
      className: className + ' dsh-find-all-conversations-filter-native',
      'aria-label': label, value, onChange: event => onSelect(event.target.value),
    }, items.map(item => h('option', { key: item.id, value: item.id, disabled: item.disabled }, item.label)));
    const Chevron = ui.IconChevronDownOutlineRegular;
    const text = selected?.shortLabel ?? selected?.label ?? label;
    return h(ui.Menu, {
      className, dense: true, portal: true, autoFocus: true,
      open: expanded, onClose: () => setExpanded(false), selectedId: value,
      items: [{ type: 'label', id: 'heading', text: label }, ...items],
      onSelect: id => { setExpanded(false); if (id !== value) onSelect(id); },
      anchor: h(ui.Button, {
        type: 'button', size: 'sm', variant: 'ghost', className: 'dsh-find-all-conversations-filter-button',
        'aria-label': `${label} · ${text}`, 'aria-expanded': expanded, 'aria-haspopup': 'menu',
        title: text, onClick: () => setExpanded(open => !open),
      }, h('span', { className: 'dsh-find-all-conversations-filter-text' }, text),
      Chevron ? h(Chevron, { size: 12, 'aria-hidden': true }) : h('span', { 'aria-hidden': true }, '▾')),
    });
  }
  function Panel({ docked = false }) {
    react.useSyncExternalStore(subscribe, getRevision);
    const details = react.useRef(null), list = react.useRef(null);
    const [helpOpen, setHelpOpen] = react.useState(false);
    const helpId = react.useId();
    react.useLayoutEffect(() => {
      if (list.current) list.current.scrollTop = scroll;
    }, [query, mode, archiveScope, workspace]);
    react.useLayoutEffect(() => {
      if (docked) return;
      const dialog = details.current?.closest('[role="dialog"]');
      const trigger = focusOrigin;
      const legacy = typeof ui.useModalLayer !== 'function';
      const topmost = () => dialog && Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"],[role="menu"]')).pop() === dialog;
      const items = () => Array.from(dialog.querySelectorAll('button:not(:disabled),a[href],input:not(:disabled),[tabindex="0"]')).filter(item => !item.closest('[hidden],[inert]'));
      const focusFirst = () => (items()[0] || dialog)?.focus({ preventScroll: true });
      function keydown(event) {
        if (!topmost() || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === 'Escape') {
          event.stopPropagation();
          if (event.isComposing || event.keyCode === 229) return;
          event.preventDefault(); if (!event.repeat) dismiss();
        } else if (event.key === 'Tab') {
          const controls = items(), first = controls[0] || dialog, last = controls[controls.length - 1] || dialog;
          if (!dialog.contains(document.activeElement) || document.activeElement === dialog || document.activeElement === (event.shiftKey ? first : last)) {
            event.preventDefault(); (event.shiftKey ? last : first)?.focus({ preventScroll: true });
          }
        }
      }
      const focusin = event => { if (topmost() && !dialog.contains(event.target)) focusFirst(); };
      if (legacy && dialog) { focusFirst(); window.addEventListener('keydown', keydown, true); window.addEventListener('focusin', focusin, true); }
      return () => {
        window.removeEventListener('keydown', keydown, true); window.removeEventListener('focusin', focusin, true);
        if (legacy && mounted && trigger?.isConnected) trigger.focus({ preventScroll: true });
      };
    }, []);
    const data = currentCatalog();
    const results = body === 'invalid' ? EMPTY : merge(data.rows, content);
    const status = data.status !== 'ready' ? t(data.status) : body === 'invalid' ? t('invalid') : !query.trim() ? t('emptyQuery') : body === 'pending' ? t('pending') : body === 'unavailable' ? t('unavailable') : body === 'stopped' ? t('stopped') : '';
    const retryable = data.status === 'failedList' || (data.status === 'ready' && (body === 'unavailable' || body === 'stopped' || (body === 'ready' && content.complete && (content.failed > 0 || content.skipped > 0))));
    const pending = data.status === 'ready' && body === 'pending';
    const empty = data.status === 'ready' && query.trim() && body === 'ready' && content.complete && !content.failed && !content.skipped && results.items.length === 0;
    const progress = content.scanned > 0 || content.total > 0 ? t('progress', { n: content.scanned, total: content.total }) : '';
    const partial = content.failed || content.skipped ? t('partial', { failed: content.failed, skipped: content.skipped }) : '';
    const count = t('shown', { n: results.items.length });
    const ready = data.status === 'ready' && body === 'ready';
    let announcement = '';
    if (restoreOperation?.navigate) announcement = t('restoring');
    else if (restoreFeedback) announcement = t(restoreFeedback.key);
    else if (notice) announcement = t(notice);
    else if (data.status === 'ready' && body === 'invalid') announcement = t('invalid');
    else if (pending) announcement = [progress || t('pending'), partial].filter(Boolean).join(' · ');
    else if (ready && content.complete && !partial) announcement = count;
    else if (ready && content.cursor) announcement = [t('page', { n: results.items.length }), partial].filter(Boolean).join(' · ');
    else if (ready || body === 'stopped' || body === 'unavailable') announcement = [status || count, progress, partial].filter(Boolean).join(' · ');
    else if (data.status !== 'ready') announcement = status;
    const emptyStatus = body === 'invalid' && data.status === 'ready' ? t('invalidShort') : empty ? t('noMatches') : body === 'unavailable' && data.status === 'ready' ? t('unavailableShort') : body === 'stopped' && data.status === 'ready' ? t('stoppedShort') : status || (partial ? t('partialShort') : ready && content.cursor ? t('noMatchesYet') : '');
    const requestClose = () => {
      const dialog = details.current?.closest('[role="dialog"]');
      if (dialog && Array.from(document.querySelectorAll('[role="dialog"][aria-modal="true"],[role="menu"]')).pop() === dialog) dismiss();
    };
    const workspaceChoices = [
      { id: ALL_WORKSPACES, label: t('allWorkspaces') },
      ...(data.workspaces || []).map(space => ({ id: space.id, label: workspaceLabel(space.title),
        icon: ui.IconFolderCloseRegular ? h(ui.IconFolderCloseRegular, { size: 16 }) : undefined })),
      { id: UNGROUPED, label: t('ungrouped') },
    ];
    if (!workspaceChoices.some(item => item.id === workspace)) workspaceChoices.push({ id: workspace, label: t('missingWorkspace'), disabled: true });
    const archiveChoices = [
      { id: UNARCHIVED, label: t('hideArchived'), shortLabel: t('unarchived'), Icon: ui.IconArchiveOffOutlineRegular },
      { id: ALL_STATUSES, label: t('showArchived'), shortLabel: t('allStatuses'), Icon: ui.IconQueueOutlineRegular },
      { id: ARCHIVED, label: t('onlyArchived'), shortLabel: t('archived'), Icon: ui.IconArchiveCheckOutlineRegular },
    ].map(({ Icon, ...item }) => ({ ...item, icon: Icon ? h(Icon, { size: 16 }) : undefined }));
    const refreshFilters = () => { invalidateRestoreNavigation(); scroll = 0; notice = ''; cancelHandoff(); schedule(); };
    const checkbox = (checked, onChange, label) => ui.Checkbox ? h(ui.Checkbox, { checked, onChange, label, className: 'dsh-find-all-conversations-title-only' }) : h('label', { className: 'dsh-find-all-conversations-title-only dsh-find-all-conversations-title-only-fallback' }, h('input', { type: 'checkbox', checked, onChange: event => onChange(event.target.checked) }), ' ', label);
    const actions = retryable || pending || content.cursor ? h('div', { className: 'dsh-find-all-conversations-actions' },
      retryable ? h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', onClick: () => {
        notice = ''; schedule();
        const generation = epoch, owner = services;
        if (typeof ctx.sessions.refresh === 'function') Promise.resolve().then(() => ctx.sessions.refresh()).catch(() => { if (mounted && open && epoch === generation && services === owner) { notice = 'failedList'; publish(); } });
      } }, t('retry')) : null,
      pending || content.cursor ? h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', onClick: () => { cancelRequest(); body = 'stopped'; publish(); } }, t('cancel')) : null,
      !pending && content.cursor ? h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', onClick: () => scanBatch(true) }, t('more')) : null) : null;
    function moveBetweenResults(event) {
      if (!docked || event.altKey || event.ctrlKey || event.metaKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      const rows = [...list.current.querySelectorAll('[data-search-action="title"]')];
      const current = event.target.closest('[data-search-action]')?.dataset.searchSession;
      const index = rows.findIndex(button => button.dataset.searchSession === current);
      const next = rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
      if (next) { event.preventDefault(); next.focus(); }
    }
    const panel = h('div', { ref: details, className: 'dsh-find-all-conversations-layout' },
        h('div', { className: 'dsh-find-all-conversations-header' },
          h(ui.Input, { type: 'search', value: query, 'data-modal-autofocus': !docked || undefined, 'aria-label': t('title'), placeholder: mode === 'title' ? t('titlePlaceholder') : t('placeholder'),
            icon: ui.IconSearchOutlineRegular ? h(ui.IconSearchOutlineRegular, { size: 16 }) : undefined,
            onChange: event => change(event.target.value), onKeyDown: event => {
              if (event.key !== 'Enter' || event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229 || event.repeat) return;
              event.preventDefault(); invalidateRestoreNavigation(); notice = ''; cancelHandoff(); schedule();
            }, className: 'dsh-find-all-conversations-input' }),
          !docked && h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', 'aria-label': t('close'), title: t('close'), onClick: requestClose, className: 'dsh-find-all-conversations-close' },
            ui.IconCloseOutlineRegular ? h(ui.IconCloseOutlineRegular, { size: 14 }) : '×')),
        h('div', { className: 'dsh-find-all-conversations-toolbar' },
          h(FilterSelect, { label: t('workspace'), value: workspace, items: workspaceChoices,
            onSelect: id => { workspace = id; refreshFilters(); } }),
          h(FilterSelect, { label: t('archiveFilter'), value: archiveScope, items: archiveChoices,
            onSelect: id => { archiveScope = id; refreshFilters(); } }),
          checkbox(mode === 'title', checked => { mode = checked ? 'title' : 'title-body'; refreshFilters(); }, t('titleOnly'))),
        h('div', { ref: list, onScroll: event => { scroll = event.currentTarget.scrollTop; }, onKeyDown: moveBetweenResults, className: 'dsh-find-all-conversations-list' },
          !results.items.length && emptyStatus ? h('div', { className: 'dsh-find-all-conversations-empty' }, emptyStatus) : null,
          ...results.items.map(row => {
            const title = row.titleMatch ? highlightedText(h, row.title, literalRanges(row.title, query)) : row.title || t('untitled');
            const titleNode = h('span', { className: 'dsh-find-all-conversations-title', title: row.title || t('untitled') }, title);
            const workspaceName = row.workspace && workspaceLabel(row.workspace);
            const meta = h('span', { className: 'dsh-find-all-conversations-meta' },
              workspaceName ? h('span', { className: 'dsh-find-all-conversations-info', title: workspaceName }, workspaceName) : null,
              row.snippet ? h('span', { className: 'dsh-find-all-conversations-snippet', title: row.snippet }, highlightedText(h, row.snippet, row.ranges)) : null);
            const feedback = restoreFeedback?.id === row.id ? restoreFeedback : dockFeedback?.id === row.id ? dockFeedback : null;
            const error = feedback ? h('span', { role: 'status', className: 'dsh-find-all-conversations-row-error' }, t(feedback.key)) : null;
            if (docked && !row.archived) return h('div', { key: row.id, className: 'dsh-find-all-conversations-row dsh-find-all-dock-result', 'data-selected': row.selected || undefined },
              h('button', { type: 'button', 'data-search-action': 'title', 'data-search-session': row.id, 'aria-current': row.selected || undefined,
                onClick: event => openDockResult(row, false, event) }, titleNode),
              workspaceName ? h('span', { className: 'dsh-find-all-conversations-info', title: workspaceName }, workspaceName) : null,
              row.snippet ? (row.message ? h('button', { type: 'button', 'data-search-action': 'summary', 'data-search-session': row.id,
                className: 'dsh-find-all-conversations-snippet', title: t('jump'), onClick: event => openDockResult(row, true, event) }, highlightedText(h, row.snippet, row.ranges)) :
                h('span', { className: 'dsh-find-all-conversations-snippet' }, highlightedText(h, row.snippet, row.ranges))) : null,
              error);
            if (!row.archived) return h('button', { key: row.id, type: 'button', onClick: () => launch(row), className: 'dsh-find-all-conversations-row', 'aria-current': row.selected ? 'true' : undefined }, titleNode, meta, error);
            return h('div', { key: row.id, className: 'dsh-find-all-conversations-row dsh-find-all-conversations-archived-row' },
              h('div', { className: 'dsh-find-all-conversations-row-heading' }, titleNode,
                h('span', { className: 'dsh-find-all-conversations-archive-label' }, t('archived')),
                h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', className: 'dsh-find-all-conversations-restore', 'aria-disabled': !!restoreOperation, 'aria-label': `${t(docked ? 'unarchive' : 'restore')}: ${row.title || t('untitled')}`, onClick: () => restoreAndOpen(row, docked) }, restoreOperation?.id === row.id ? t('restoring') : t(docked ? 'unarchive' : 'restore'))), meta, error);
          })),
        h('div', { className: 'dsh-find-all-conversations-footer' },
          h('div', { className: 'dsh-find-all-conversations-status-actions' },
            h('div', { role: 'status', 'aria-live': 'polite', className: 'dsh-find-all-conversations-status' }, announcement), actions),
          h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', 'aria-expanded': helpOpen, 'aria-controls': helpId, onClick: () => setHelpOpen(value => !value), className: 'dsh-find-all-conversations-help' }, t('help'))),
        h('div', { id: helpId, hidden: !helpOpen, className: 'dsh-find-all-conversations-help-content' },
          h('p', null, t('scopeDetails')), h('p', null, t('order')), h('p', null, t('snapshot')), h('p', null, t('semantics')), h('p', null, t(docked ? 'dockHelp' : 'handoff'))));
    return docked ? panel : h(ui.Modal, { open: true, headless: true, title: t('title'), onClose: requestClose, className: 'dsh-find-all-conversations' }, panel);
  }
  function SidebarEntry(props) {
    react.useSyncExternalStore(subscribe, getRevision);
    const fallbackDialog = !hasOverlay && modalOpen && ui.Modal ? h(Panel) : null;
    if (canShowDock()) return fallbackDialog;
    const Icon = ui.IconSearchOutlineRegular || ui.IconSearchOutline16;
    return h(react.Fragment, null,
      h(ui.Button, { type: 'button', size: 'sm', variant: 'ghost', title: t(notice || 'title'), 'aria-label': t('title'), onClick: () => show(), style: { width: '100%', justifyContent: props.wide ? 'flex-start' : 'center', gap: 8 } }, Icon ? h(Icon, { size: 16 }) : null, props.wide ? t('title') : null),
      notice && !open ? h('div', { role: 'status', style: { fontSize: 12, padding: 8, overflowWrap: 'anywhere' } }, t(notice)) : null,
      fallbackDialog);
  }
  function SearchOverlay() {
    react.useSyncExternalStore(subscribe, getRevision);
    if (modalOpen && ui.Modal) return h(Panel);
    return null;
  }
  ctx.slots.inject('shell.overlay', () => {
    const stop = ctx.slots.register({ name: 'shell.overlay', id: 'dsh-find-all-search', locale: LOCALE }, SearchOverlay);
    hasOverlay = true;
    publish();
    return () => { hasOverlay = false; stop(); publish(); };
  });
  ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register({ name: 'sidebar.footer.action', id: 'dsh-find-all-search', locale: LOCALE, order: 10 }, SidebarEntry));
  ctx.inject(['shortcuts'], child => {
    if (typeof child.shortcuts?.register !== 'function') return;
    // Linux Web admits this combination and DSH leaves it unassigned by default.
    const binding = { code: 'Comma', modifiers: ['primary', 'shift'] };
    child.effect(() => child.shortcuts.register({
      id: 'dsh-find-all.search-conversations',
      label: () => t('title'),
      aliases: ['conversation search'],
      defaults: {
        'desktop:macos': binding, 'desktop:windows': binding, 'desktop:linux': binding,
        'web:macos': binding, 'web:windows': binding, 'web:linux': binding,
      },
      regions: ['page', 'editable'],
      modals: [],
      resolve: ({ modal }) => {
        if (!mounted || modalOpen || modal) return { status: 'pass' };
        return { status: 'handled', run: show };
      },
    }));
  });
  if (typeof ctx.inject === 'function') ctx.inject(['uiWorkspace', 'workspaces', 'layout'], child => {
    child.effect(() => {
      if (typeof child.uiWorkspace?.openSession !== 'function' || typeof child.layout?.panelInfo?.subscribe !== 'function' || typeof child.layout?.panelInfo?.getSnapshot !== 'function' || typeof child.workspaces?.list?.subscribe !== 'function' || typeof ctx.sessions?.list?.subscribe !== 'function') return;
      const owner = { uiWorkspace: child.uiWorkspace, workspaces: child.workspaces, layout: child.layout };
      cancelRequest(); services = owner; content = EMPTY; body = 'idle'; watchLists(); if (open) schedule(); publish();
      return () => { if (services !== owner) return; invalidateRestoreNavigation(); services = null; clearDockJump(); cancelRequest(); stopLists(); cancelHandoff('interrupted'); content = EMPTY; body = 'idle'; publish(); };
    });
  });
  if (typeof ctx.on === 'function') ctx.on('connection/reset', () => {
    invalidateRestoreNavigation();
    clearDockJump(); cancelRequest(); cancelHandoff('interrupted'); content = EMPTY; body = 'idle';
    if (open) { watchLists(); schedule(); } else publish();
  });
  ctx.effect(() => {
    function interrupt(event) { if (handoff && event.isTrusted) cancelHandoff('interrupted'); }
    window.addEventListener('pointerdown', interrupt, true); window.addEventListener('keydown', interrupt, true);
    return () => {
      invalidateRestoreNavigation(); mounted = false; open = false; modalOpen = false; clearDockJump(); cancelRequest(); stopLists(); cancelHandoff(); content = EMPTY; query = ''; listeners.clear();
      window.removeEventListener('pointerdown', interrupt, true); window.removeEventListener('keydown', interrupt, true);
    };
  });
  return {
    open: show, label: () => query ? t('back') : t('title'), isOpen: () => modalOpen, cancelHandoff,
    interruptDockJump() { if (dockJump) { clearDockJump(); publish(); } },
  };
}
