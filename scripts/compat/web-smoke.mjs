// Real official Web-host bootstrap acceptance using only a temporary empty profile.
// This does not claim the synthetic-history or Desktop layers have passed.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { seedHistory, setFixturePatch, exerciseHistory, exerciseSidebarIsolation } from './synthetic-history.mjs';
import { createRedactor, captureSafePage } from './evidence.mjs';
import { npmCommand } from './npm-command.mjs';
import { exerciseHostHttp } from './host-http.mjs';
import { exerciseModernHistory, exerciseModernProjection } from './modern-history.mjs';
import { seedModernProjection } from './modern-projection-fixture.mjs';
import { exerciseFindButtonAppearance } from './find-button-appearance.mjs';
const secrets = new Set();
const redact = createRedactor(secrets);

const [version, artifactArg, outputArg] = process.argv.slice(2);
const versions = Object.keys(JSON.parse(fs.readFileSync(new URL('./vendor-versions.json', import.meta.url))));
assert.ok(versions.includes(version), 'use an explicit acceptance target');
const artifact = path.resolve(artifactArg);
const output = path.resolve(outputArg);
fs.mkdirSync(output, { recursive: true });
const hash = () => createHash('sha256').update(fs.readFileSync(artifact)).digest('hex');
const artifactSha256 = hash();
const run = process.env.FIND_ALL_REUSE_RUN ? path.resolve(process.env.FIND_ALL_REUSE_RUN) : fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || '/tmp', 'find-all-web-'));
console.log('Isolated acceptance directory:', run);
const discovery = path.join(run, 'discovery');
// Share an existing npm host without sharing profile state. Never let a
// missing lockfile trigger installation into the supplied host directory.
const existingRuntime = process.env.FIND_ALL_WEB_RUNTIME;
const runtime = existingRuntime ? path.resolve(existingRuntime) : path.join(run, 'runtime');
if (existingRuntime) {
  assert.ok(fs.existsSync(path.join(runtime, 'package-lock.json')), 'expected a preinstalled npm host');
}
const home = process.env.FIND_ALL_REUSE_RUN ? fs.mkdtempSync(path.join(run, 'home-')) : path.join(run, 'home');
const workspace = path.join(home, 'workspace');
const full = process.env.FIND_ALL_FULL_ACCEPTANCE === '1';
const modernHost = version.startsWith('0.3.') || version.startsWith('0.4.');
const is020rc2 = version === '0.2.0-rc.2';
// The earlier sidebar service lacks hide(tabId), so these hosts use
// the dialog and carry the selected query into the conversation.
const crossWorkspaceSurface = {
  '0.2.0-rc.2': 'dialog',
  '0.2.1-rc.2': 'dialog',
  '0.2.2-rc.1': 'dock',
  '0.2.2-rc.5': 'dock',
}[version] ?? (modernHost ? 'dock' : null);
const hostAutoPaging = ['0.2.2-rc.1', '0.2.2-rc.3', '0.2.2-rc.5'].includes(version) || modernHost;
const modernProjection = version.startsWith('0.2.1-') || hostAutoPaging;
const pagedHistory = modernProjection || is020rc2;
const queryPath = path.join(run, 'content-index.sqlite');
for (const dir of [discovery, runtime, home]) fs.mkdirSync(dir, { recursive: true });
const manifest = { name: 'find-all-synthetic-acceptance', private: true, type: 'module', dependencies: { '@deepseek-ai/dsh': version } };
const env = { ...process.env };
// Never inherit a developer's DSH home, skill roots, or model credentials.
// The fixture's Node/npm children need only public-registry access.
for (const name of Object.keys(env)) {
  if (name.startsWith('DSH_') || /(?:KEY|TOKEN|SECRET|PASSWORD)/i.test(name)) delete env[name];
}
Object.assign(env, {
  HOME: home,
  USERPROFILE: home,
  XDG_DATA_HOME: path.join(home, '.local/share'),
  XDG_CACHE_HOME: path.join(home, '.cache'),
  XDG_CONFIG_HOME: path.join(home, '.config'),
  PNPM_HOME: path.join(home, '.local/share/pnpm'),
  DSH_HOME: path.join(home, '.dsh'),
  DSH_AGENTS_HOME: path.join(home, '.agents'),
  DSH_BUNDLED_SKILL_DIR: path.join(home, '.bundled-skills'),
  npm_config_ignore_scripts: 'true',
  npm_config_cache: path.join(process.env.RUNNER_TEMP || '/tmp', 'find-all-registry-cache'),
  npm_config_registry: 'https://registry.npmjs.org',
  npm_config_userconfig: path.join(home, '.npmrc'),
});
function npmInstall(dir, filename) {
  const log = fs.openSync(path.join(output, filename), 'w');
  const npm = npmCommand(['install', '--ignore-scripts', '--strict-peer-deps', '--no-audit', '--no-fund']);
  try { execFileSync(npm.command, npm.args, { cwd: dir, env, stdio: ['ignore', log, log], timeout: 600_000 }); }
  finally { fs.closeSync(log); }
}
// Resolve the target's official dependency graph from metadata, without first
// installing a drifting caret graph or relaxing its peers. Exact non-DSH peer
// pins (e.g. Cordis Loader) are preserved as declared by the target packages.
const reuseRuntime = !!existingRuntime || (!!process.env.FIND_ALL_REUSE_RUN && fs.existsSync(path.join(runtime, 'package-lock.json')));
const seen = new Set(['@deepseek-ai/dsh']);
let queue = ['@deepseek-ai/dsh'];
// Vendor pins come from the release tag or the exact npm host's strict install.
const vendorVersions = JSON.parse(fs.readFileSync(new URL('./vendor-versions.json', import.meta.url)))[version];
assert.ok(vendorVersions, 'vendor baseline must be researched for this target');
const overrides = { ...vendorVersions };
const manifests = {};
// Starting with 0.3, the host pins the DSH graph exactly. Use the official graph directly and
// verify every installed DSH package against the target below.
while (!reuseRuntime && !modernHost && queue.length) {
  const batch = queue.splice(0, 12);
  const records = await Promise.all(batch.map(name => new Promise((resolve, reject) => {
    const npm = npmCommand(['view', `${name}@${version}`, '--json']);
    const child = spawn(npm.command, npm.args, { env });
    let stdout = '', stderr = '';
    child.stdout.on('data', data => stdout += data);
    child.stderr.on('data', data => stderr += data);
    child.on('error', reject);
    child.on('exit', code => {
      if (code !== 0) reject(new Error(`metadata ${name}@${version}: ${stderr}`));
      else { try { resolve([name, JSON.parse(stdout)]); } catch (error) { reject(error); } }
    });
  })));
  for (const [name, record] of records) {
    assert.equal(record.version, version, `registry target ${name}`);
    manifests[name] = { version: record.version, dependencies: record.dependencies, peerDependencies: record.peerDependencies };
    if (name !== '@deepseek-ai/dsh') overrides[name] = version;
    for (const dependency of Object.keys({ ...record.dependencies, ...record.optionalDependencies, ...record.peerDependencies })) {
      if (dependency.startsWith('@deepseek-ai/dsh-') && !seen.has(dependency)) { seen.add(dependency); queue.push(dependency); }
    }
    for (const [dependency, range] of Object.entries(record.peerDependencies || {})) {
      if (dependency.startsWith('@deepseek-ai/') && !dependency.startsWith('@deepseek-ai/dsh') && /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(range)) {
        if (overrides[dependency]) assert.equal(overrides[dependency], range, `conflicting official peer pins: ${dependency}`);
        overrides[dependency] = range;
      }
    }
  }
}
if (!reuseRuntime) {
  if (!modernHost) {
    manifest.overrides = overrides;
    fs.writeFileSync(path.join(output, 'target-manifests.json'), JSON.stringify(manifests, null, 2));
  }
  fs.writeFileSync(path.join(runtime, 'package.json'), JSON.stringify(manifest));
  npmInstall(runtime, 'exact-install.log');
}
const runtimeRequire = createRequire(path.join(runtime, 'node_modules/@deepseek-ai/dsh/package.json'));
const exactLockText = fs.readFileSync(path.join(runtime, 'package-lock.json'), 'utf8');
fs.writeFileSync(path.join(output, 'runtime-lock.json'), exactLockText);
const exactLock = JSON.parse(exactLockText);
const observed = {};
for (const location of Object.keys(exactLock.packages)) {
  const packageName = location.split('node_modules/').at(-1);
  const isDsh = packageName === '@deepseek-ai/dsh' || packageName.startsWith('@deepseek-ai/dsh-');
  if (!isDsh && !vendorVersions[packageName]) continue;
  const file = path.join(runtime, location, 'package.json');
  if (!fs.existsSync(file)) continue; // npm may record an uninstalled optional platform package.
  observed[location] = JSON.parse(fs.readFileSync(file)).version;
  assert.equal(observed[location], isDsh ? version : vendorVersions[packageName], `version drift: ${location}`);
}
for (const name of ['dsh-client-ui-chat', 'dsh-client-ui-conversation', 'dsh-api-session-controller', 'dsh-client-ui-renderer', 'dsh-client-ui-session', 'dsh-app-boot']) {
  const file = runtimeRequire.resolve(`@deepseek-ai/${name}/package.json`);
  assert.equal(JSON.parse(fs.readFileSync(file)).version, version, `required host package ${name}`);
}
fs.writeFileSync(path.join(output, 'host-versions.json'), JSON.stringify(observed, null, 2));
const bin = runtimeRequire.resolve('@deepseek-ai/dsh/package.json').replace(/package.json$/, 'lib/bin.js');
const installLog = fs.openSync(path.join(output, 'plugin-install.log'), 'w');
try {
  execFileSync(process.execPath, [bin, 'plugin', '--profile', 'web', 'add', artifact, '--ignore-scripts'], { cwd: runtime, env, stdio: ['ignore', installLog, installLog], timeout: 300_000 });
} finally { fs.closeSync(installLog); }
assert.equal(hash(), artifactSha256);
const profile = path.join(env.DSH_HOME, 'profiles', 'web');
const compatibilityFile = path.join(profile, 'compatibility.json');
let compatibility;
if (crossWorkspaceSurface) {
  const { evaluatePluginCompatibility, getDshRuntimeVersion } = runtimeRequire('@deepseek-ai/dsh-app-boot');
  const installed = JSON.parse(fs.readFileSync(path.join(profile, 'node_modules/@ryuu-64/dsh-find-all/package.json')));
  assert.equal(getDshRuntimeVersion(), version);
  assert.equal(evaluatePluginCompatibility(installed), undefined);
  assert.ok(!fs.existsSync(compatibilityFile), 'acceptance must not use profile exemptions');
  compatibility = { installed: installed.version, requirements: 'passed', exemptions: false };
}
let seeded;
if (full) {
  seeded = await seedHistory(runtimeRequire, home, workspace, { sidebarChild: is020rc2, separateWorkspaces: !!crossWorkspaceSurface });
  if (modernProjection) await seedModernProjection(runtimeRequire, home, workspace);
  // Test cross-workspace search with the profile as installed. Only the
  // older native session picker fixtures need the extra SQLite index.
  if (!crossWorkspaceSurface) setFixturePatch(home, pagedHistory ? null : queryPath);
}
let serverLog = '';
const port = process.env.FIND_ALL_WEB_PORT || '4195';
assert.match(port, /^\d{1,5}$/);
const server = spawn(process.execPath, [bin, '--profile', 'web', '--no-open', '--host', '127.0.0.1', '--port', port], { cwd: full ? workspace : runtime, env });
server.stdout.on('data', data => serverLog += data);
server.stderr.on('data', data => serverLog += data);
let browser, page;
const report = { version, artifactSha256, compatibility, bootstrap: 'pending', syntheticHistory: 'not-run', findButtonAppearance: {status: 'not-run'}, desktop: 'not-run' };
try {
  let url;
  for (let elapsed = 0; elapsed < 180; elapsed++) {
    url = serverLog.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=[^\s]+/)?.[0];
    if (url) break;
    assert.equal(server.exitCode, null, 'host exited before startup');
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(url, 'host startup did not provide its temporary local URL');
  assert.equal(new URL(url).port, port);
  secrets.add(new URL(url).searchParams.get('token'));
  let ready = false;
  for (let elapsed = 0; elapsed < 60; elapsed++) {
    assert.equal(server.exitCode, null, 'host exited after announcing its URL; inspect server.log');
    try {
      // authorizeIndex redirects a token URL to a cookie-authenticated root.
      // Node fetch has no cookie jar; an unauthenticated 401 proves readiness.
      const response = await fetch(new URL('/', url), { redirect: 'manual' });
      if (response.status === 200 || response.status === 401) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  assert.ok(ready, 'host did not become HTTP-ready');
  if (process.env.FIND_ALL_HTTP_ONLY === '1') {
    report.httpEvidence = await exerciseHostHttp(url);
    report.bootstrap = 'host-http-passed';
  } else if (process.env.FIND_ALL_SERVER_ONLY === '1') {
    fs.writeFileSync(path.join(output, 'local-test-url.txt'), url, { mode: 0o600 });
    console.log('Official host ready for an existing browser; URL saved locally.');
    await new Promise(resolve => { process.once('SIGINT', resolve); process.once('SIGTERM', resolve); });
    report.bootstrap = 'manual-browser';
  } else {
  browser = await chromium.launch({ headless: true, env, ...(process.env.FIND_ALL_CHROMIUM_PATH ? { executablePath: process.env.FIND_ALL_CHROMIUM_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1400, height: 900 }, locale: 'en-US' });
  report.environment = { browser: browser.version(), node: process.version, platform: process.platform, viewport: page.viewportSize() };
  // Keep only structural evidence of the first shortcut routing, never input
  // values, text, URLs or session contents. This distinguishes host auto-focus
  // and nested composer phases from an explicit conversation selection.
  await page.addInitScript(() => {
    const trace = [];
    window.__findAllFocusEvidence = trace;
    let done = false;
    for (const type of ['focusin', 'pointerdown', 'keydown']) window.addEventListener(type, event => {
      if (done || (type === 'keydown' && !((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'f'))) return;
      const target = event.target;
      const phase = target?.closest?.('[data-phase]');
      const anchors = document.querySelectorAll('[data-find-all-session]').length;
      trace.push({ type, tag: target?.tagName || null, phase: phase?.getAttribute('data-phase') || null,
        phaseTag: phase?.tagName || null, anchors, bodyFocus: document.activeElement === document.body });
      if (trace.length > 40) trace.shift();
      if (type === 'keydown' && anchors > 0) done = true;
    }, true);
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.locator('style[data-plugin-css="dsh-find-all/bar.css"]').waitFor({ state: 'attached', timeout: 30_000 });
  // Fresh official profiles show this non-binding preview notice.
  const notice = page.getByText(/^(Internal Testing Notice|Preview Notice)$/);
  await notice.waitFor({ state: 'visible', timeout: 30_000 });
  await page.getByRole('button', { name: 'Continue', exact: true }).click();
  await notice.waitFor({ state: 'hidden' });
  // Starting with 0.2.1-rc.2, a fresh Web profile shows a Get started dialog with
  // Close, Add API Key and Sign in. Close is its explicit no-account path;
  // do not click either credential action or invent Configure later there.
  const onboarding = version.startsWith('0.2.1-') || hostAutoPaging
    ? page.getByRole('dialog', { name: 'Get started', exact: true })
    : null;
  const deferSetup = onboarding
    ? onboarding.getByRole('button', { name: 'Close', exact: true })
    : page.getByRole('button', { name: 'Configure later', exact: true });
  await deferSetup.waitFor({ state: 'visible', timeout: 30_000 });
  await deferSetup.click();
  await (onboarding || deferSetup).waitFor({ state: 'hidden' });
  // Handle only the already inspected, non-binding prompts if a legacy reload
  // presents them again. Unknown agreements or permission prompts still fail.
  await page.addLocatorHandler(notice, async () => {
    assert.equal(await page.getByRole('checkbox').count(), 0, 'unexpected consent control');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
  });
  await page.addLocatorHandler(deferSetup, async () => { await deferSetup.click(); });
  report.initialSessionViews = await page.locator('[data-find-all-session]').count();
  if (crossWorkspaceSurface && report.initialSessionViews === 0) {
    // Find All's cross-workspace shortcut also works before Chat mounts.
    await page.keyboard.press('Control+Shift+Comma');
    const search = page.getByRole('searchbox', { name: 'Full-text conversation search', exact: true });
    await search.waitFor({ state: 'visible' });
    assert.ok(await search.evaluate(input => input === document.activeElement));
    await captureSafePage(page, path.join(output, 'empty-session-find'), secrets, redact);
  } else if (hostAutoPaging && report.initialSessionViews === 0) {
    // The new workspace starts without a conversation. Start from the
    // sidebar, and exercise Ctrl+F later in an opened synthetic conversation.
    await page.getByRole('button', { name: 'Full-text conversation search', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Full-text conversation search', exact: true });
    await dialog.waitFor({ state: 'visible' });
    await captureSafePage(page, path.join(output, 'empty-session-find'), secrets, redact);
    await dialog.getByRole('button', { name: 'Close full-text conversation search', exact: true }).click();
    await dialog.waitFor({ state: 'hidden' });
  } else {
    await page.keyboard.press('Control+f');
    const bar = page.locator('#dsh-find-all-root');
    await bar.waitFor({ state: 'visible', timeout: 30_000 });
    // Keep bootstrap read-only with respect to history, including seeded runs.
    await bar.locator('input.query').fill('FIND_ALL_EMPTY_PROFILE_NEEDLE');
    await page.waitForTimeout(400);
    assert.ok(['No results', 'Unavailable'].includes(await bar.locator('.count:visible').innerText()));
    if (report.initialSessionViews === 0) assert.ok((await bar.locator('.status').innerText()).length > 0, 'empty session must explain why find is unavailable');
    await captureSafePage(page, path.join(output, 'empty-session-find'), secrets, redact);
    await page.keyboard.press('Escape');
    await bar.waitFor({ state: 'hidden' });
    assert.equal(await page.evaluate(() => CSS.highlights?.has('dsh-find-all-hit') || false), false);
  }
  report.bootstrap = 'passed';
  if (full) {
    report.seeds = seeded;
    const capture = name => captureSafePage(page, path.join(output, name), secrets, redact);
    // 0.2.0-rc.2 has paged sessions too. Use the plugin's search instead
    // of the Host's optional SQLite index, independent of display projection.
    report.historyEvidence = pagedHistory
      ? await exerciseModernHistory(page, capture, { hostAutoPaging, crossWorkspaceSurface })
      : await exerciseHistory(page, home, queryPath, capture, version);
    if (modernProjection) report.projectionEvidence = await exerciseModernProjection(page, capture, { checkPathPresence: modernHost });
    if (is020rc2) {
      report.findButtonAppearance = {status: 'running', host: version};
      report.findButtonAppearance = await exerciseFindButtonAppearance(page, capture);
      report.sidebarIsolation = await exerciseSidebarIsolation(page, home, null, capture);
    }
    report.syntheticHistory = 'passed';
  }
  report.browserErrors = errors.map(redact);
  assert.deepEqual(errors, [], 'unhandled browser errors');
  if (compatibility) assert.ok(!fs.existsSync(compatibilityFile), 'profile must still have no exemptions');
  }
} catch (error) {
  if (report.bootstrap !== 'passed') report.bootstrap = 'failed';
  else if (full) report.syntheticHistory = 'failed';
  if (report.findButtonAppearance.status === 'running') report.findButtonAppearance.status = 'failed';
  report.error = redact(error);
  if (page) {
    try {
      report.failureScreenshot = await captureSafePage(page, path.join(output, 'failure-page'), secrets, redact);
    } catch {}
  }
  throw new Error(report.error);
} finally {
  if (page) {
    report.historyEvidence ||= page.findAllModernEvidence;
    try { report.firstShortcutFocusEvidence = await page.evaluate(() => window.__findAllFocusEvidence || []); }
    catch {}
  }
  await browser?.close();
  server.kill('SIGTERM');
  await new Promise(resolve => setTimeout(resolve, 500));
  if (server.exitCode === null) server.kill('SIGKILL');
  fs.writeFileSync(path.join(output, 'server.log'), redact(serverLog));
  const safeReport = JSON.stringify(report, (_key, value) => typeof value === 'string' ? redact(value) : value, 2);
  fs.writeFileSync(path.join(output, 'result.json'), safeReport);
  console.log(safeReport);
}
