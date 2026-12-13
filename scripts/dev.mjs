import {spawn, spawnSync} from 'node:child_process';
import {createServer} from 'node:net';
import {dirname, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {developmentConfig} from './dev-config.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const children = [];
let stopping = false;
let startupTimer;

function stop(code = 0) {
  if (stopping) return;
  stopping = true;
  clearTimeout(startupTimer);
  for (const child of children) {
    if (child.exitCode !== null || child.signalCode !== null || !child.pid) continue;
    // Node's watch runner and Vite have helpers. End only our child trees on Windows.
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {stdio: 'ignore', windowsHide: true});
    } else {
      try { process.kill(-child.pid, 'SIGTERM'); }
      catch (error) { if (error.code !== 'ESRCH') console.error(error.message); }
    }
  }
  process.exitCode = code;
  if (process.connected) process.disconnect();
}

function available(port) {
  return new Promise((done, reject) => {
    const probe = createServer();
    probe.once('error', error => reject(new Error(`HWC cannot use port ${port}: ${error.code}. Stop the server using it or choose another HWC development port.`)));
    probe.listen(port, '127.0.0.1', () => probe.close(done));
  });
}

function launch(args, env) {
  const child = spawn(process.execPath, args, {cwd: root, stdio: ['inherit', 'pipe', 'pipe'], env, windowsHide: true, detached: process.platform !== 'win32'});
  children.push(child);
  child.on('error', error => { console.error(error.message); stop(1); });
  child.on('exit', code => { if (!stopping) stop(code || 1); });
  child.stderr.on('data', data => {
    process.stderr.write(data);
    // A failed watched API can stay alive; don't leave the page using another API.
    if (String(data).includes('EADDRINUSE')) stop(1);
  });
  return child;
}

process.on('SIGINT', () => stop());
process.on('SIGTERM', () => stop());
// IPC lets the isolated launcher regression ask for the same graceful shutdown.
process.on('message', message => { if (message === 'shutdown') stop(); });

try {
  const config = developmentConfig();
  await available(config.apiPort);
  await available(config.uiPort);
  if (!stopping) {
    const env = {...process.env, HOST: '127.0.0.1', PORT: String(config.apiPort), APP_ORIGIN: config.uiOrigin, HWC_DEV_ORIGIN: config.uiOrigin};
    const api = launch(['--watch', 'server.mjs'], env);
    let output = '', ready = false;
    startupTimer = setTimeout(() => {
      console.error('The HWC API did not start. The development page was not launched.');
      stop(1);
    }, 10000);
    api.stdout.on('data', data => {
      process.stdout.write(data);
      output = (output + String(data)).slice(-4096);
      if (!ready && !stopping && output.includes(`HWC is ready at http://localhost:${config.apiPort}`)) {
        ready = true;
        clearTimeout(startupTimer);
        const vite = launch(['node_modules/vite/bin/vite.js'], env);
        vite.stdout.on('data', chunk => process.stdout.write(chunk));
      }
    });
  }
} catch (error) {
  console.error(error.message);
  stop(1);
}
