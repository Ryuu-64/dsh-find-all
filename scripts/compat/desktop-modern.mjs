// Windows acceptance for signed Harness 0.3/0.4 distributions, extracted into
// separate directories. Use an empty, disposable profile for every launch pair.
// See docs/development.md for the input paths and test scope.
import { _electron as electron } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { seedHistory } from './synthetic-history.mjs';
import { seedModernProjection } from './modern-projection-fixture.mjs';
import { exerciseModernHistory, exerciseModernProjection } from './modern-history.mjs';
import { createRedactor, captureSafePage } from './evidence.mjs';

const [version, artifactArg, outputArg, desktopArg, webArg] = process.argv.slice(2);
assert.equal(process.platform, 'win32');
assert.match(version, /^0\.(?:3\.0-rc\.[345]|4\.0-rc\.[12])$/);
const artifact = path.resolve(artifactArg),
  output = path.resolve(outputArg);
const desktop = path.resolve(desktopArg),
  executablePath = path.join(desktop, 'DeepSeek Harness.exe');
const runtime = createRequire(path.resolve(webArg, 'package.json'));
assert.equal(runtime('@deepseek-ai/dsh/package.json').version, version);
const expected = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url)));
assert.equal(
  JSON.parse(fs.readFileSync(path.join(desktop, 'resources/runtime/primary-runtime/runtime.json')))
    .desktopVersion,
  version
);
fs.mkdirSync(output, { recursive: true });
const home = fs.mkdtempSync(path.join(output, 'home-'));
const workspace = path.join(home, 'workspace');
const profile = path.join(home, '.dsh/profiles/desktop');
const data = path.join(home, 'userdata');
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/^(DSH_|DEEPSEEK_|ELECTRON_|NODE_OPTIONS|NPM_CONFIG_)|TOKEN|KEY|CREDENTIAL|PASSWORD|SECRET/i.test(key))
    delete env[key];
}
Object.assign(env, {
  HOME: home,
  USERPROFILE: home,
  APPDATA: path.join(home, 'AppData/Roaming'),
  LOCALAPPDATA: path.join(home, 'AppData/Local'),
  DSH_HOME: path.join(home, '.dsh'),
  DSH_AGENTS_HOME: path.join(home, '.agents'),
  DSH_TELEMETRY_MODE: 'DISABLED',
  XDG_CONFIG_HOME: path.join(home, '.config'),
  XDG_CACHE_HOME: path.join(home, '.cache'),
  XDG_DATA_HOME: path.join(home, '.local/share'),
  PNPM_HOME: path.join(home, '.local/share/pnpm'),
  npm_config_userconfig: path.join(home, '.npmrc'),
  npm_config_ignore_scripts: 'true',
  npm_config_registry: 'https://registry.npmjs.org',
});
const secrets = new Set(),
  redact = createRedactor(secrets);
const report = {
  version,
  desktop: 'pending',
  artifactSha256: createHash('sha256').update(fs.readFileSync(artifact)).digest('hex'),
  browserErrors: [],
};
const save = () => fs.writeFileSync(path.join(output, 'result.json'), JSON.stringify(report, null, 2));
let app, page;
const stage = (name) => {
  report.stage = name;
  save();
  console.log(version, name);
};
try {
  stage('seed');
  report.seeds = await seedHistory(runtime, home, workspace, { separateWorkspaces: true });
  await seedModernProjection(runtime, home, workspace);
  const launch = () =>
    electron.launch({
      executablePath,
      cwd: workspace,
      env,
      args: ['--lang=en-US', '--user-data-dir=' + data, workspace],
      timeout: 120000,
    });
  stage('initialize');
  app = await launch();
  await app.firstWindow({ timeout: 90000 });
  const initDeadline = Date.now() + 80000;
  while (!fs.existsSync(path.join(profile, 'package.json')) && Date.now() < initDeadline) await delay(500);
  assert.ok(fs.existsSync(path.join(profile, 'package.json')), 'Desktop profile creation failed');
  await delay(4000);
  await app.close();
  app = undefined;
  stage('install');
  const cli = path.join(
    desktop,
    'resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/cli.js'
  );
  const log = fs.openSync(path.join(output, 'plugin-install.log'), 'w');
  try {
    execFileSync(
      executablePath,
      ['--expose-internals', cli, 'plugin', '--profile', 'desktop', 'add', artifact, '--ignore-scripts'],
      {
        cwd: workspace,
        env: { ...env, ELECTRON_RUN_AS_NODE: '1' },
        windowsHide: true,
        stdio: ['ignore', log, log],
        timeout: 180000,
      }
    );
  } finally {
    fs.closeSync(log);
  }
  const pkg = JSON.parse(
    fs.readFileSync(path.join(profile, 'node_modules/@ryuu-64/dsh-find-all/package.json'))
  );
  assert.equal(pkg.name, expected.name);
  assert.equal(pkg.version, expected.version);
  assert.equal(runtime('@deepseek-ai/dsh-app-boot').evaluatePluginCompatibility(pkg), undefined);
  assert.equal(fs.existsSync(path.join(profile, 'compatibility.json')), false);
  report.compatibility = { installed: pkg.version, exemptions: false };
  stage('launch');
  app = await launch();
  report.identity = await app.evaluate(({ app }) => ({
    version: app.getVersion(),
    packaged: app.isPackaged,
    electron: process.versions.electron,
    home: process.env.DSH_HOME,
    userData: app.getPath('userData'),
  }));
  assert.equal(report.identity.packaged, true);
  assert.equal(report.identity.version, version);
  assert.equal(path.resolve(report.identity.home), env.DSH_HOME);
  assert.ok(path.resolve(report.identity.userData).startsWith(home + path.sep));
  stage('onboarding');
  await app.firstWindow({ timeout: 90000 });
  let welcomeWindow;
  for (let tries = 0; tries < 150 && !welcomeWindow; tries++) {
    for (const w of app.windows()) {
      if (
        (await w.getByRole('button', { name: 'Add API Key', exact: true }).isVisible()) &&
        (await w.getByText('Welcome to DeepSeek Harness', { exact: true }).isVisible())
      )
        welcomeWindow = w;
    }
    if (!welcomeWindow) await delay(500);
  }
  assert.ok(welcomeWindow, 'Expected a fresh keyless welcome');
  await welcomeWindow.getByRole('button', { name: 'Add API Key', exact: true }).click();
  const skip = welcomeWindow.getByRole('button', { name: 'Set up later', exact: true });
  await skip.waitFor();
  assert.equal(await welcomeWindow.locator('input[type="password"]').inputValue(), '');
  assert.equal(await welcomeWindow.getByRole('checkbox').count(), 0);
  await skip.click();
  const deadline = Date.now() + 100000;
  let ready = false;
  while (!ready && Date.now() < deadline) {
    await delay(600);
    for (const candidate of app.windows()) {
      if (candidate.isClosed() || candidate === welcomeWindow) continue;
      page = candidate;
      const notice = page.getByText(/^(Internal Testing Notice|Preview Notice)$/);
      const welcome = page.getByRole('dialog', { name: 'Get started', exact: true });
      if (await notice.isVisible()) {
        assert.equal(await page.getByRole('checkbox').count(), 0);
        assert.doesNotMatch(
          await page.locator('body').innerText(),
          /terms of (?:use|service)|license agreement|\bI agree\b|隐私协议|用户协议/i
        );
        await page.getByRole('button', { name: 'Continue', exact: true }).click();
      } else if (await welcome.isVisible()) {
        await welcome.getByRole('button', { name: 'Close', exact: true }).click();
      } else if (
        (await page.locator('style[data-plugin-css="dsh-find-all/bar.css"]').count()) &&
        (await page.locator('[contenteditable=true]').count())
      ) {
        ready = true;
        break;
      }
    }
  }
  assert.ok(ready, 'Desktop did not display the workspace with Find All');
  page.on('pageerror', (error) => report.browserErrors.push(redact(error.message)));
  const win = await app.browserWindow(page);
  await win.evaluate((w) => w.setSize(1400, 900));
  await page.bringToFront();
  await delay(1600);
  const capture = (name) => captureSafePage(page, path.join(output, name), secrets, redact);
  await capture('workspace');
  stage('open');
  // Desktop routes this accelerator through Electron before the renderer.
  await win.evaluate((w) => {
    w.show();
    w.focus();
    w.webContents.focus();
    for (const type of ['keyDown', 'keyUp']) {
      w.webContents.sendInputEvent({ type, keyCode: ',', modifiers: ['control', 'shift'] });
    }
  });
  await page
    .getByRole('searchbox', { name: 'Full-text conversation search', exact: true })
    .waitFor({ state: 'visible' });
  report.nativeShortcut = true;
  stage('history');
  report.historyEvidence = await exerciseModernHistory(page, capture, {
    hostAutoPaging: true,
    crossWorkspaceSurface: 'dock',
  });
  stage('projection');
  report.projectionEvidence = await exerciseModernProjection(page, capture, { checkPathPresence: true });
  assert.deepEqual(report.browserErrors, []);
  assert.equal(fs.existsSync(path.join(profile, 'compatibility.json')), false);
  assert.equal(createHash('sha256').update(fs.readFileSync(artifact)).digest('hex'), report.artifactSha256);
  report.desktop = 'passed';
  stage('done');
} catch (error) {
  report.error = redact(error.stack);
  report.desktop = 'failed';
  if (page && !page.isClosed()) {
    report.historyEvidence ||= page.findAllModernEvidence;
    await captureSafePage(page, path.join(output, 'failure'), secrets, redact).catch(() => {});
  }
  console.error(report.error.slice(0, 750));
  process.exitCode = 1;
} finally {
  save();
  await app?.close();
}
