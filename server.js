/**
 * Ski Nadja Rental: starts the app on this computer. No internet needed.
 *
 *   node server.js          start
 *   node server.js --open   start and open the browser (what START.bat does)
 *
 * Data lives in the "SkiNadja-Data" folder in the user's home folder, outside the app
 * folder, so the app can be replaced by a new version without touching the data.
 */
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`\n  This app needs Node.js 22.13 or newer. This computer has ${process.versions.node}.`);
  console.error('  Install the LTS version from https://nodejs.org and start the app again.\n');
  process.exit(1);
}

// Node 22 still prints a notice that its built-in SQLite is new. Hide only that one.
const { emitWarning } = process;
process.emitWarning = (warning, ...rest) => {
  if (!String(warning).includes('SQLite')) emitWarning.call(process, warning, ...rest);
};

const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('./lib/store.js');
const { createServer } = require('./lib/http.js');

// Keep port 3000: data from the old version can only be read from the same address
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.SKI_DATA_DIR || path.join(os.homedir(), 'SkiNadja-Data');
const URL_ = `http://localhost:${PORT}`;

function openBrowser() {
  if (!process.argv.includes('--open')) return;
  const [cmd, args] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', URL_]]
    : process.platform === 'darwin' ? ['open', [URL_]]
      : ['xdg-open', [URL_]];
  spawn(cmd, args, { stdio: 'ignore', detached: true })
    .on('error', () => console.log(`  Open this address in the browser: ${URL_}`))
    .unref();
}

async function alreadyRunning() {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/api/health`, { signal: AbortSignal.timeout(3000) });
    return (await res.json()).app === 'ski-nadja';
  } catch (_) {
    return false;
  }
}

let store;
const server = createServer({
  // The database is opened only after the port is ours, so two copies never share it
  get revision() { return store.revision; },
  get notice() { return store.notice; },
  isEmpty: () => store.isEmpty(),
  getState: () => store.getState(),
  applyChanges: c => store.applyChanges(c),
  restore: s => store.restore(s),
  adopt: s => store.adopt(s)
});

server.on('error', async err => {
  if (err.code !== 'EADDRINUSE') throw err;
  if (await alreadyRunning()) {
    console.log('\n  The app is already running. Opening it in the browser.\n');
    openBrowser();
    return;
  }
  console.error(`\n  Another program is using port ${PORT}.`);
  console.error('  If the old version of this app is still open, close its window and start again.\n');
  process.exitCode = 1;
});

server.listen(PORT, '127.0.0.1', () => {
  try {
    store = new Store(DATA_DIR, { legacyRoot: __dirname });
  } catch (err) {
    console.error(`\n  The data could not be opened: ${err.message}`);
    console.error(`  Folder: ${DATA_DIR}\n`);
    process.exit(1);
  }
  store.startAutoBackup();
  console.log(`
  Ski Nadja Rental is running
  ---------------------------
  App:      ${URL_}
  Data:     ${store.dbPath}
  Backups:  ${store.backupDir}

  Keep this window open while using the app. Close it to stop.
`);
  openBrowser();
});

function stop() {
  if (store) {
    store.backup('auto');
    store.close();
  }
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
process.on('SIGHUP', stop); // closing the window on Windows
