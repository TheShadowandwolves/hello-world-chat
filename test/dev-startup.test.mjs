import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fork, spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {once} from 'node:events';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
async function listening(server) {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return server.address().port;
}
async function freePort() {
  const server = createServer();
  const port = await listening(server);
  await new Promise(done => server.close(done));
  return port;
}
function within(promise, message, milliseconds = 12000) {
  let timer;
  return Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), milliseconds);
  })]).finally(() => clearTimeout(timer));
}
async function fixture(t, entry, settings = {}) {
  const directory = mkdtempSync(join(tmpdir(), 'hwc-dev-startup-'));
  const child = fork(join(root, entry), [], {
    cwd: root, execArgv: [], windowsHide: true, stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    env: {...process.env, APP_ORIGIN: '', HWC_DEV_ORIGIN: '', HWC_DATA_DIR: directory, HWC_MINIMUM_AGE: '13', HWC_SEED: '1', HWC_DEMO: '1', ...settings},
  });
  let output = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', data => { output = (output + String(data)).slice(-16000); });
  const exited = once(child, 'exit');
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) {
      if (entry === 'scripts/dev.mjs' && child.connected) child.send('shutdown');
      else child.kill('SIGTERM');
      try { await within(exited, 'HWC test process did not stop.', 5000); }
      catch (error) {
        if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {stdio: 'ignore', windowsHide: true});
        else child.kill('SIGKILL');
        throw error;
      }
    }
    const target = resolve(directory), base = resolve(tmpdir());
    assert.ok(target.startsWith(base + '\\') || target.startsWith(base + '/'));
    assert.ok(target.includes('hwc-dev-startup-'));
    rmSync(target, {recursive: true, force: true});
  });
  return {
    child, exited, output: () => output,
    ready(text) {
      return within(new Promise((done, reject) => {
        function check() { if (output.includes(text)) { cleanup(); done(); } }
        function closed() { cleanup(); reject(new Error(`Startup failed: ${output}`)); }
        function cleanup() { child.stdout.off('data', check); child.stderr.off('data', check); child.off('exit', closed); }
        child.stdout.on('data', check); child.stderr.on('data', check); child.once('exit', closed); check();
      }), `Startup timed out: ${text}`);
    },
  };
}
async function login(base, origin, extra = {}) {
  const response = await fetch(base + '/api/login', {
    method: 'POST', headers: {'Content-Type': 'application/json', Origin: origin, 'Sec-Fetch-Site': 'same-origin', ...extra},
    body: JSON.stringify({email: 'leib@hwc.local', password: 'hello-hwc-2026'}), signal: AbortSignal.timeout(5000),
  });
  const body = await response.json();
  return {response, body};
}

test('development uses its own custom API, accepts both local page origins and rejects foreign writes', async t => {
  let oldRequests = 0;
  const old = createServer((req, res) => { oldRequests++; res.end('old API'); });
  const oldPort = await listening(old);
  t.after(() => new Promise(done => old.close(done)));
  const apiPort = await freePort(), uiPort = await freePort();
  const app = await fixture(t, 'scripts/dev.mjs', {PORT: String(oldPort), HWC_DEV_API_PORT: String(apiPort), HWC_DEV_PORT: String(uiPort)});
  await app.ready(`http://127.0.0.1:${uiPort}/`);
  const base = `http://127.0.0.1:${uiPort}`;
  for (const host of ['127.0.0.1', 'localhost']) {
    const {response, body} = await login(base, `http://${host}:${uiPort}`, {Host: `${host}:${uiPort}`});
    assert.equal(response.status, 200, JSON.stringify(body));
    assert.equal(body.ok, true);
    assert.match(response.headers.get('set-cookie'), /HttpOnly/);
    const session = await fetch(base + '/api/session', {headers: {Cookie: response.headers.get('set-cookie').split(';')[0], Host: `${host}:${uiPort}`}, signal: AbortSignal.timeout(5000)});
    assert.equal((await session.json()).user.id, 'leib');
  }
  for (const origin of ['https://unrelated.example', `http://127.0.0.1:${uiPort + 1}`, `http://127.0.0.1:${uiPort}.evil.example`]) {
    assert.equal((await login(base, origin)).response.status, 403);
  }
  assert.equal((await login(base, base, {'Sec-Fetch-Site': 'cross-site'})).response.status, 403);
  assert.equal(oldRequests, 0, 'The server selected by the old PORT variable must never receive these requests.');
  app.child.send('shutdown');
  assert.equal((await within(app.exited, 'Development shutdown timed out.'))[0], 0);
  await assert.rejects(fetch(base + '/api/session', {signal: AbortSignal.timeout(1000)}));
  await assert.rejects(fetch(`http://127.0.0.1:${apiPort}/api/session`, {signal: AbortSignal.timeout(1000)}));
});

test('an occupied API port stops development before Vite starts or touches the existing server', async t => {
  let requests = 0;
  const occupied = createServer((req, res) => { requests++; res.end('existing'); });
  const apiPort = await listening(occupied), uiPort = await freePort();
  t.after(() => new Promise(done => occupied.close(done)));
  const app = await fixture(t, 'scripts/dev.mjs', {HWC_DEV_API_PORT: String(apiPort), HWC_DEV_PORT: String(uiPort)});
  assert.equal((await within(app.exited, 'Occupied API startup did not fail.'))[0], 1);
  assert.match(app.output(), /HWC cannot use port/);
  assert.doesNotMatch(app.output(), /HWC is ready|Local:/);
  assert.equal(requests, 0);
});

test('an occupied page port stops before launching the API', async t => {
  const occupied = createServer();
  const uiPort = await listening(occupied), apiPort = await freePort();
  t.after(() => new Promise(done => occupied.close(done)));
  const app = await fixture(t, 'scripts/dev.mjs', {HWC_DEV_API_PORT: String(apiPort), HWC_DEV_PORT: String(uiPort)});
  assert.equal((await within(app.exited, 'Occupied page startup did not fail.'))[0], 1);
  assert.match(app.output(), /HWC cannot use port/);
  assert.doesNotMatch(app.output(), /HWC is ready|Local:/);
});

test('a failed watched API never launches a development page', async t => {
  const apiPort = await freePort(), uiPort = await freePort();
  const app = await fixture(t, 'scripts/dev.mjs', {HWC_DEV_API_PORT: String(apiPort), HWC_DEV_PORT: String(uiPort), HWC_MINIMUM_AGE: 'invalid'});
  assert.equal((await within(app.exited, 'Failed API startup did not stop.', 15000))[0], 1);
  assert.match(app.output(), /HWC_MINIMUM_AGE/);
  assert.doesNotMatch(app.output(), /Local:/);
});

test('normal startup accepts same-origin login and rejects the development origin', async t => {
  const port = await freePort();
  const app = await fixture(t, 'server.mjs', {PORT: String(port), HOST: '127.0.0.1'});
  await app.ready(`HWC is ready at http://localhost:${port}`);
  const base = `http://127.0.0.1:${port}`;
  assert.equal((await login(base, base)).response.status, 200);
  assert.equal((await login(base, 'http://127.0.0.1:5174')).response.status, 403);
  assert.equal((await login(base, base, {'Sec-Fetch-Site': 'cross-site'})).response.status, 403);
});
