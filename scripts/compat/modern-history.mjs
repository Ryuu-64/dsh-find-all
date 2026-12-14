// Exact-host browser acceptance for modern whole-history search. Real Chat rows,
// native pointer/keyboard actions and CSS Highlight Ranges; no fabricated DOM.
import assert from 'node:assert/strict';

async function eventually(read, predicate, label, timeout = 60_000) {
  const until = Date.now() + timeout;
  let value;
  while (Date.now() < until) {
    value = await read();
    if (typeof predicate === 'function' ? predicate(value) : value === predicate) return value;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(`${label}: observed ${JSON.stringify(value)}`);
}

export async function setScope(page, bar, scope) {
  const radio = page.locator(`#dsh-find-all-root-content-panel input[type="radio"][value="${scope}"]`);
  if (await radio.isChecked()) return;
  const menu = bar.locator('.content-filter');
  if (await menu.getAttribute('aria-expanded') !== 'true') await menu.click();
  await radio.check();
  if (await menu.getAttribute('aria-expanded') === 'true') await menu.click();
}
function completeCount(value, count) {
  return count === 0 ? value === 'No results' : value === `${count} results` || new RegExp(`^\\d+/${count}$`).test(value);
}

async function replaceFindQuery(bar, query) {
  const input = bar.locator('input.query');
  await input.fill('');
  await eventually(() => bar.locator('.count:visible').innerText(), 'Type to find', 'cleared query generation');
  assert.equal(await bar.evaluate(() => [...(CSS.highlights.get('dsh-find-all-hit') || [])].length), 0);
  await input.fill(query);
  assert.equal(await input.inputValue(), query);
}

const searchLabel = 'Full-text conversation search';

async function openConversationSearch(page, bar, panel) {
  if (await panel.isVisible()) return;
  if (await bar.isVisible()) await page.keyboard.press('Escape');
  const leftLauncher = page.getByRole('button', { name: searchLabel, exact: true });
  if (await leftLauncher.isVisible()) {
    await leftLauncher.click();
  } else {
    const openSidebar = page.getByRole('button', { name: 'Open right sidebar', exact: true });
    if (await openSidebar.isVisible()) await openSidebar.click();
    const guide = page.getByRole('button', { name: 'Search Search conversations across all workspaces', exact: true });
    await panel.or(guide).waitFor({ state: 'visible' });
    if (await guide.isVisible()) await guide.click();
  }
  await panel.waitFor({ state: 'visible' });
}

async function searchResponse(page, dialog, query, mode, action) {
  const status = dialog.getByRole('combobox', {name:'Filter sessions',exact:true});
  const scope = await status.count() ? await status.inputValue()
    : await dialog.getByRole('button', {name:'Filter sessions · All statuses',exact:true}).count() ? 'ordinary-including-archived'
    : await dialog.getByRole('button', {name:'Filter sessions · Archived',exact:true}).count() ? 'ordinary-archived'
    : 'ordinary-unarchived';
  const pending = page.waitForRequest(request => {
    if (!request.url().endsWith('/api/dsh-find-all/search') || request.method() !== 'POST') return false;
    try { const body = request.postDataJSON(); return body.action === 'start' && body.query === query.trim() && body.mode === mode && body.scope === scope; }
    catch { return false; }
  }, {timeout:60_000});
  // The Host has a soft per-batch time limit even for this small catalog.
  // Subscribe before the search so an automatic continuation cannot race us.
  const continuations = [];
  function captureBatch(response) {
    const request = response.request();
    if (!request.url().endsWith('/api/dsh-find-all/search') || request.method() !== 'POST') return;
    const body = request.postDataJSON();
    if (body?.action === 'next' && body.query === query.trim() && body.mode === mode && body.scope === scope) {
      continuations.push({ body, response });
    }
  }
  async function readBatch(response, id) {
    assert.ok(response, 'the newly emitted request must receive a response');
    assert.equal(response.ok(), true, 'query-specific search HTTP response');
    const batch = await response.json();
    assert.equal(batch.requestId, id);
    return batch;
  }
  let value;
  page.on('response', captureBatch);
  try {
    await action();
    const request = await pending;
    const id = request.postDataJSON().requestId;
    value = await readBatch(await request.response(), id);
    const items = [...value.items], seen = new Set();
    while (!value.complete) {
      const cursor = value.cursor;
      assert.ok(cursor && !seen.has(cursor), 'each unfinished batch must advance the cursor');
      seen.add(cursor);
      const next = await eventually(() => continuations.find(({ body }) => body.requestId === id && body.cursor === cursor), Boolean, 'automatic search continuation');
      const previousScanned = value.scanned;
      value = await readBatch(next.response, id);
      assert.ok(value.scanned > previousScanned, 'automatic continuation must scan more sessions');
      items.push(...value.items);
    }
    value = { ...value, items };
  } finally {
    page.off('response', captureBatch);
  }
  await eventually(() => dialog.locator('.dsh-find-all-conversations-status').innerText(), `${value.items.length} conversations`, 'query-specific response rendered');
  await eventually(() => dialog.locator('.dsh-find-all-conversations-row').count(), value.items.length, 'query-specific rows rendered');
  const expectedTitles = value.items.map(item => item.title);
  assert.ok(expectedTitles.every(title => typeof title === 'string'), 'synthetic response titles');
  await eventually(() => dialog.locator('.dsh-find-all-conversations-title').evaluateAll(elements => elements.map(element => element.getAttribute('title'))),
    titles => JSON.stringify(titles) === JSON.stringify(expectedTitles), 'rendered identities agree with this response');
  if (value.items.length) await eventually(() => dialog.locator('.dsh-find-all-conversations-match').allTextContents(),
    marks => marks.length >= value.items.length && marks.every(mark => mark.toLowerCase() === query.trim().toLowerCase()), 'rendered snippets/titles highlight this query');
  return value;
}
export async function confirmCurrentRanges(page, bar, query, count, sessionId) {
  if (count > 0 && await page.locator('#dsh-find-all-root-content-panel input[type="radio"][value="whole"]').isChecked()) {
    // Selecting the last match verifies the queried document while retaining
    // the initial last-page fixture window (no offscreen history preload).
    await bar.locator('button.count').click();
    await bar.locator('input.count-input').fill(String(count));
    await bar.locator('input.count-input').press('Enter');
  }
  await eventually(() => page.evaluate(({query, sessionId}) => {
    const ranges = [...(CSS.highlights.get('dsh-find-all-hit') || [])];
    const connected = range => range.startContainer.isConnected && range.endContainer.isConnected;
    const correctOwner = range => [range.startContainer,range.endContainer].every(node =>
      node.parentElement?.closest('[data-conversation-session]')?.getAttribute('data-conversation-session') === sessionId);
    return {count:ranges.length, valid:ranges.every(range => connected(range) && range.toString() === query && correctOwner(range))};
  }, {query,sessionId}), value => value.valid && (count === 0 ? value.count === 0 : value.count > 0), 'ranges belong to current query and expected Host session');
}

export async function exerciseModernHistory(page, capture, { hostAutoPaging = false, crossWorkspaceSurface = null } = {}) {
  const evidence = { counts: [], navigation: [], cancellations: [], crossConversation: {}, archive: 'not-run' };
  // Preserve completed checkpoints even if a later assertion fails.
  page.findAllModernEvidence = evidence;
  const bar = page.locator('#dsh-find-all-root');
  const queryInput = bar.locator('input').first();
  const dialog = page.getByRole('dialog', { name: searchLabel, exact: true });
  const dock = page.locator('.dsh-find-all-dock:visible');
  const panel = dialog.or(dock);
  const rows = panel.locator('.dsh-find-all-conversations-row');
  async function closeFind() {
    for (let tries = 0; tries < 3 && await bar.isVisible(); tries++) await page.keyboard.press('Escape');
    await bar.waitFor({ state: 'hidden' });
  }
  async function search(query, titleOnly = false) {
    await openConversationSearch(page, bar, panel);
    const check = panel.getByRole('checkbox', { name: 'Titles only', exact: true });
    if (await check.isChecked() !== titleOnly) await check.click();
    const searchInput = panel.getByRole('searchbox', { name: searchLabel, exact: true });
    await searchInput.fill('');
    return searchResponse(page, panel, query, titleOnly ? 'title' : 'title-body', () => searchInput.fill(query));
  }
  async function openSession(label) {
    await search(`FIND_ALL_${label} synthetic compatibility`, true);
    assert.equal(await rows.count(), 1);
    const docked = await dock.isVisible();
    await (docked ? rows.locator('[data-search-action="title"]') : rows).click();
    await dialog.waitFor({ state: 'hidden' });
    await page.locator(`[data-find-all-session="find-all-synthetic-${label.toLowerCase()}"]`).waitFor({ state: 'visible' });
    if (docked) {
      await dock.waitFor({ state:'visible' });
      assert.equal(await dock.getByRole('searchbox').inputValue(), `FIND_ALL_${label} synthetic compatibility`);
    }
    await page.locator('[data-chat-flow]').getByText(`FIND_ALL_${label}_USER_080 synthetic user`, { exact: true }).waitFor();
    if (await bar.isVisible()) await closeFind();
  }
  async function find(query, scope = 'whole') {
    if (!await bar.isVisible()) await page.keyboard.press('Control+f');
    await bar.waitFor({ state: 'visible' });
    await setScope(page, bar, scope === 'loaded' ? 'page' : 'whole');
    await replaceFindQuery(bar, query);
  }
  async function total(expected) {
    const value = await eventually(() => bar.locator('.count:visible').innerText(), value => completeCount(value, expected), `find total ${expected}`);
    const query = await queryInput.inputValue();
    const sessionId = await page.locator('[data-find-all-session]:visible').getAttribute('data-find-all-session');
    await confirmCurrentRanges(page, bar, query, expected, sessionId);
    return value;
  }
  async function renderedMatches(label, kind) {
    const transcript = await page.locator('[data-chat-flow]').innerText();
    return transcript.split(`FIND_ALL_${label}_${kind}_`).length - 1;
  }
  async function selectedRange(query, token) {
    return page.evaluate(({query, token}) => {
      const ranges = [...(CSS.highlights.get('dsh-find-all-cur') || [])];
      if (ranges.length !== 1) return null;
      const range = ranges[0], rect = range.getBoundingClientRect();
      const flow = range.startContainer.parentElement?.closest('[data-chat-flow]');
      const row = range.startContainer.parentElement?.closest('[data-chat-node-key],[data-chat-anchor-key]');
      const text = row?.textContent || range.startContainer.parentElement?.textContent || '';
      return { exact: range.toString() === query, token: text.includes(token), inChat: !!flow,
        visible: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight,
        text: range.toString(), top: rect.top, bottom: rect.bottom };
    }, {query, token});
  }
  async function firstHit(label, kind) {
    const query = `FIND_ALL_${label}_${kind}_`, token = `${query}001`;
    await find(query); await total(80);
    await bar.locator('button.count').click();
    await bar.locator('input.count-input').fill('1');
    await bar.locator('input.count-input').press('Enter');
    await eventually(() => selectedRange(query, token), value => value?.exact && value?.token && value?.inChat && value?.visible, `earliest ${kind} exact visible range`);
    await page.waitForTimeout(1200);
    const settled = await selectedRange(query, token);
    assert.ok(settled?.exact && settled?.token && settled?.inChat && settled?.visible, 'host must not pull away after landing');
    evidence.navigation.push({label, kind, token, settled});
    await capture(`modern-${label}-${kind.toLowerCase()}-001`);
  }

  await openSession('A');
  // A body-focused shortcut must work without a preparatory header click.
  await page.evaluate(() => document.activeElement?.blur());
  assert.equal(await page.evaluate(() => document.activeElement === document.body), true);
  for (const kind of ['USER', 'REPLY']) {
    const query = `FIND_ALL_A_${kind}_`;
    await find(query, 'loaded');
    if (hostAutoPaging) {
      const loaded = await eventually(async () => ({
        label: await bar.locator('.count:visible').innerText(),
        rendered: await renderedMatches('A', kind),
      }), ({ label, rendered }) => rendered > 0 && completeCount(label, rendered), 'loaded search agrees with the Host window');
      await confirmCurrentRanges(page, bar, query, loaded.rendered, 'find-all-synthetic-a');
      evidence.counts.push({scope:'loaded', kind, count:loaded.rendered});
    } else {
      await total(25);
      evidence.counts.push({scope:'loaded', kind, count:25});
    }
    await find(query, 'whole');
    if (hostAutoPaging && kind === 'USER') {
      // DSH 0.2.2 can prepend as the viewport approaches the history edge.
      // Count while the search is passive, before selecting a matching row.
      await eventually(() => bar.locator('.count:visible').innerText(), value => completeCount(value, 80), 'passive whole history total');
      assert.ok(await renderedMatches('A', kind) < 80, 'whole search counts beyond the current Host window');
    }
    await total(80);
    const rendered = await renderedMatches('A', kind);
    if (!hostAutoPaging) assert.equal(rendered, 25, 'whole search must not render all history');
    evidence.counts.push({scope:'whole', kind, count:80, rendered});
  }
  await find('FIND_ALL_A_'); await total(160);
  evidence.counts.push({scope:'whole', kind:'shared-prefix', count:160});
  await firstHit('A', 'USER');
  await closeFind();
  // Use untouched B, so assistant navigation cannot piggyback on user paging.
  await openSession('B');
  const renderedB = await renderedMatches('B', 'REPLY');
  if (hostAutoPaging) assert.ok(renderedB < 80, 'earliest assistant result starts outside the rendered window');
  else assert.equal(renderedB, 25);
  await firstHit('B', 'REPLY');
  await closeFind(); await openSession('A');

  await find('FIND_ALL_A_USER_');
  await queryInput.fill('FIND_ALL_A_REPLY_080'); await total(1);
  await page.waitForTimeout(400); await total(1);
  evidence.cancellations.push('query replacement');
  await queryInput.fill('FIND_ALL_A_'); await closeFind();
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => CSS.highlights.has('dsh-find-all-cur') || CSS.highlights.has('dsh-find-all-hit')), false);
  evidence.cancellations.push('close clears ranges');
  for (const label of ['B','A']) {
    // Replace the query and navigate immediately via the real sidebar; do not
    // await the outgoing query or close it before switching the Host session.
    if (!await bar.isVisible()) await page.keyboard.press('Control+f');
    await queryInput.fill(label === 'B' ? 'FIND_ALL_A_' : 'FIND_ALL_B_');
    await page.locator(`[data-row-key="session:find-all-synthetic-${label.toLowerCase()}"]`).click();
    await page.locator(`[data-find-all-session="find-all-synthetic-${label.toLowerCase()}"]`).waitFor({state:'visible'});
    await find(`FIND_ALL_${label}_USER_`); await total(80);
    await page.waitForTimeout(300); await total(80);
    await confirmCurrentRanges(page, bar, `FIND_ALL_${label}_USER_`, 80, `find-all-synthetic-${label.toLowerCase()}`);
  }
  evidence.cancellations.push('A/B/A switch immediately after query: correct new session results');
  await closeFind();
  if (crossWorkspaceSurface) {
    const query = 'REPLY_001';
    const result = await search(query);
    // The 0.2.0 dialog hands the query to Find. Later hosts have a
    // docked result button that jumps straight to the saved message.
    const docked = await dock.isVisible();
    assert.equal(docked ? 'dock' : 'dialog', crossWorkspaceSurface, 'expected search surface for this host');
    assert.deepEqual(result.items.map(item => item.sessionId).sort(), ['find-all-synthetic-a', 'find-all-synthetic-b']);
    const spaces = await rows.locator('.dsh-find-all-conversations-info').allTextContents();
    assert.deepEqual(spaces.sort(), ['workspace', 'workspace-b']);
    await capture('modern-two-workspaces');
    async function filterWorkspace(from, to) {
      await panel.getByRole('button', { name: 'Workspace · ' + from, exact: true }).click();
      return searchResponse(page, panel, query, 'title-body', () => page.getByRole('menuitem', { name: to, exact: true }).click());
    }
    const filtered = await filterWorkspace('All workspaces', 'workspace-b');
    assert.deepEqual(filtered.items.map(item => item.sessionId), ['find-all-synthetic-b']);
    assert.equal((await filterWorkspace('workspace-b', 'All workspaces')).items.length, 2);
    evidence.crossConversation.workspaceFilter = 'passed';
    const hit = rows.filter({ hasText: 'FIND_ALL_B_REPLY_001' });
    await (docked ? hit.locator('[data-search-action="summary"]') : hit).click();
    await page.locator('[data-find-all-session="find-all-synthetic-b"]').waitFor({ state:'visible' });
    if (docked) {
      await dock.locator('.dsh-find-all-conversations-row-error').waitFor({ state: 'hidden' });
      assert.equal(await dock.getByRole('searchbox').inputValue(), query);
    } else {
      await dialog.waitFor({state:'hidden'});
      await bar.waitFor({state:'visible'});
      assert.equal(await queryInput.inputValue(), query);
      await eventually(() => bar.locator('.count:visible').innerText(), value => completeCount(value, 1), 'single B reply handed to Find');
      await queryInput.press('Enter');
    }
    // The first paint can still say "Locating match…" and lose its range
    // during Chat's final scroll. Verify the settled destination.
    const destination = () => page.evaluate(key => {
      const ranges = [...(CSS.highlights.get(key) || [])];
      if (ranges.length !== 1) return null;
      const range = ranges[0], rect = range.getBoundingClientRect();
      const row = range.startContainer.parentElement?.closest('[data-chat-node-key],[data-chat-anchor-key]');
      return {
        exact: range.toString() === 'REPLY_001' && row?.textContent.includes('FIND_ALL_B_REPLY_001'),
        session: row?.closest('[data-conversation-session]')?.getAttribute('data-conversation-session'),
        visible: rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.top < innerHeight,
      };
    }, docked ? 'dsh-find-all-cross-result' : 'dsh-find-all-cur');
    const landed = value => value?.exact && value.visible && value.session === 'find-all-synthetic-b';
    await eventually(destination, landed, 'visible cross-workspace result in B');
    await page.waitForTimeout(1200);
    const settled = await destination();
    assert.ok(landed(settled), 'cross-workspace result stays visible in B after scrolling');
    evidence.crossConversation.settled = settled;
    evidence.crossConversation.navigation = docked ? 'summary click' : 'dialog result then Enter';
    evidence.crossConversation.workspaces = spaces;
    evidence.crossConversation.jumpToB = 'passed';
    await capture('modern-cross-workspace-jump');
  }
  await search('FIND_ALL_A_USER_001');
  assert.equal(await rows.count(), 1);
  assert.ok((await rows.innerText()).includes('FIND_ALL_A_USER_001'));
  evidence.crossConversation.body = 'passed';
  if (await dock.isVisible()) {
    await rows.locator('[data-search-action="summary"]').click();
    if (crossWorkspaceSurface) {
      await page.locator('[data-find-all-session="find-all-synthetic-a"]').waitFor({ state:'visible' });
      await dock.locator('.dsh-find-all-conversations-row-error').waitFor({ state: 'hidden' });
    }
    await eventually(() => page.evaluate(() =>
      [...(CSS.highlights.get('dsh-find-all-cross-result') || [])].map(range => range.toString())),
    value => value.length === 1 && value[0] === 'FIND_ALL_A_USER_001', 'right-sidebar result jumps to the saved match');
    evidence.crossConversation.savedMatchJump = 'passed';
  } else {
    await rows.click(); await dialog.waitFor({state:'hidden'});
    await bar.waitFor({state:'visible'});
    assert.equal(await queryInput.inputValue(), 'FIND_ALL_A_USER_001'); await total(1);
    evidence.crossConversation.retainedQueryHandoff = 'passed';
  }
  await capture('modern-cross-conversation-handoff');
  await closeFind();
  await search('FIND_ALL_', true);
  assert.equal(await rows.count(), 2);
  evidence.crossConversation.title = 'passed';
  await capture('modern-cross-conversation-titles');
  if (await dialog.isVisible()) await dialog.getByRole('button', {name:'Close full-text conversation search', exact:true}).click();
  // Archive the completed synthetic B through the exact host's ordinary row
  // action (ArchiveSessionRowButton), not a private RPC or persistence rewrite.
  // Official source: dsh-v0.2.1-rc.3 ui-workspace/session-actions/ArchiveSession.tsx.
  const rowB = page.locator('[data-row-key="session:find-all-synthetic-b"]');
  await rowB.waitFor({state:'visible'}); await rowB.hover();
  await rowB.getByRole('button', {name:'Archive session', exact:true}).click();
  await search('FIND_ALL_B_REPLY_001');
  assert.equal(await rows.count(), 0, 'archive excluded by default');
  const archiveSelect = panel.getByRole('combobox', {name:'Filter sessions', exact:true});
  if (await archiveSelect.count()) {
    assert.equal(await archiveSelect.inputValue(), 'ordinary-unarchived');
    await archiveSelect.selectOption('ordinary-including-archived');
  } else {
    await panel.getByRole('button', {name:'Filter sessions · Unarchived', exact:true}).click();
    await page.getByRole('menuitem', {name:'All conversations (show archived)', exact:true}).click();
  }
  // Clear/requery binds this assertion to a new request in the expanded scope.
  await search('FIND_ALL_B_REPLY_001');
  assert.equal(await rows.count(), 1, 'include archived returns synthetic B');
  assert.equal(await rows.locator('.dsh-find-all-conversations-archive-label').innerText(), 'Archived');
  assert.equal(await rows.evaluate(row => row.tagName), 'DIV', 'archived result must not implicitly open');
  assert.equal(await page.locator('[data-find-all-session="find-all-synthetic-a"]').count(), 1, 'merely finding archive must preserve current conversation');
  await capture('modern-archived-result');
  if (await dock.isVisible()) {
    await rows.getByRole('button', {name:/^Unarchive:/}).click();
    await rows.locator('[data-search-action="title"]').waitFor({state:'visible'});
    assert.equal(await page.locator('[data-find-all-session="find-all-synthetic-a"]').count(), 1, 'unarchiving keeps the current conversation');
    evidence.archive = {excludedByDefault:'passed', explicitInclusion:'passed', noImplicitOpen:'passed', unarchive:'passed'};
    await capture('modern-unarchived-result');
    return evidence;
  }
  await rows.getByRole('button', {name:/^Unarchive and open:/}).click();
  await dialog.waitFor({state:'hidden'});
  await page.locator('[data-find-all-session="find-all-synthetic-b"]').waitFor({state:'visible'});
  await bar.waitFor({state:'visible'});
  assert.equal(await queryInput.inputValue(), 'FIND_ALL_B_REPLY_001'); await total(1);
  evidence.archive = {excludedByDefault:'passed', explicitInclusion:'passed', noImplicitOpen:'passed', unarchiveAndOpen:'passed', retainedQuery:'passed'};
  await capture('modern-unarchived-handoff');
  await closeFind();
  if (crossWorkspaceSurface === 'dialog') await openSession('A');
  return evidence;
}

export async function exerciseModernProjection(page, capture, { checkPathPresence = false } = {}) {
  const title = 'MODERN_PROJECTION synthetic compatibility';
  const bar = page.locator('#dsh-find-all-root'), input = bar.locator('input').first();
  const dialog = page.getByRole('dialog', {name:searchLabel,exact:true});
  const dock = page.locator('.dsh-find-all-dock:visible');
  const panel = dialog.or(dock);
  async function open(title, sessionId) {
    for(let i=0;i<3 && await bar.isVisible();i++)await page.keyboard.press('Escape');
    await openConversationSearch(page, bar, panel);
    const titles = panel.getByRole('checkbox',{name:'Titles only',exact:true});
    if(!await titles.isChecked())await titles.click();
    const searchInput = panel.getByRole('searchbox',{name:searchLabel,exact:true});
    await searchInput.fill('');
    await searchResponse(page, panel, title, 'title', () => searchInput.fill(title));
    const rows = panel.locator('.dsh-find-all-conversations-row');
    assert.equal(await rows.count(),1,'projection session result');
    const docked = await dock.isVisible();
    await (docked ? rows.locator('[data-search-action="title"]') : rows).click();
    await page.locator(`[data-find-all-session="${sessionId}"]`).waitFor({state:'visible'});
    if (!docked) await bar.waitFor({state:'visible'});
  }
  async function find(query,count,loaded=false) {
    if(!await bar.isVisible())await page.keyboard.press('Control+f');
    await setScope(page, bar, loaded ? 'page' : 'whole');
    await replaceFindQuery(bar, query);
    await eventually(()=>bar.locator('.count:visible').innerText(),value=>completeCount(value,count),`projection count ${count}`);
    await confirmCurrentRanges(page, bar, query, count, 'find-all-modern-projection');
  }
  async function jump(index) {
    await bar.locator('button.count').click(); await bar.locator('input.count-input').fill(String(index));
    await bar.locator('input.count-input').press('Enter');
  }
  await open(title, 'find-all-modern-projection');
  const secrets=page.locator('[data-chat-flow] [data-secret]');
  await eventually(()=>secrets.count(),2,'two real secret-renderer instances');
  const masked = await secrets.first().evaluate(element=>element.children[0].textContent);
  assert.ok(masked && !masked.includes('0123456789abcdef'));
  await find('src/deep/',0);
  await find('compatibility-label.txt',2);
  if (checkPathPresence) {
    await eventually(() => page.locator('[data-chat-flow] [data-ref-chip="file"]').count(), 1, 'one confirmed file chip');
    await eventually(() => page.evaluate(() => {
      const [range] = CSS.highlights.get('dsh-find-all-cur') || [];
      return range?.toString() === 'compatibility-label.txt' &&
        range.startContainer.parentElement.closest('[data-chat-node-key]')?.textContent.includes('@src/missing/compatibility-label.txt');
    }), true, 'second label lands inside the unconfirmed mention');
    await capture('modern-unconfirmed-file-label');
  }
  await jump(1);
  await eventually(()=>page.evaluate(()=>[...(CSS.highlights.get('dsh-find-all-cur')||[])].map(r=>r.toString()).join('')), 'compatibility-label.txt','real projected file-label range');
  await capture('modern-projection-file-label');
  await find(masked,2); await jump(1);
  await eventually(()=>page.evaluate(()=>[...(CSS.highlights.get('dsh-find-all-cur')||[])].length),1,'first masked range');
  // Reveal only via the official explicit user control; search itself never clicks it.
  // Activate by keyboard so the floating find bar cannot intercept a pointer.
  await secrets.first().getByRole('button',{name:'Show secret',exact:true}).press('Enter');
  await eventually(()=>page.evaluate(()=>[...(CSS.highlights.get('dsh-find-all-cur')||[])].length),0,'revealed text invalidates its old masked range');
  assert.ok(completeCount(await bar.locator('.count:visible').innerText(),2),'whole-history mask count stays stable after local reveal');
  await jump(2);
  await eventually(()=>page.evaluate(()=>[...(CSS.highlights.get('dsh-find-all-cur')||[])].map(r=>r.toString()).join('')),masked,'second mask remains navigable');
  await capture('modern-projection-second-mask');
  await find('0123456789abcdef0123456789abcdef',0);
  await find('0123456789abcdef0123456789abcdef',1,true);
  await open('FIND_ALL_A synthetic compatibility', 'find-all-synthetic-a');
  await open(title, 'find-all-modern-projection');
  assert.equal(await secrets.getByRole('button',{name:'Show secret',exact:true}).count(),2,'remount restores default masks');
  await find(masked,2); await jump(1);
  await eventually(()=>page.evaluate(()=>[...(CSS.highlights.get('dsh-find-all-cur')||[])].map(r=>r.toString()).join('')),masked,'remounted mask navigates');
  await capture('modern-projection-remasked');
  return {fileLabels:2,...(checkPathPresence ? {unconfirmedFileLabel:'passed'} : {}),defaultMasks:2,revealInvalidation:'passed',secondMaskNavigation:'passed',hiddenFragmentWhole:0,revealedFragmentLoaded:1,remount:'passed'};
}
