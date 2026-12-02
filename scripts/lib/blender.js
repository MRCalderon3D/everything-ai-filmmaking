'use strict';
/**
 * Locate a Blender binary, build its command line, and run it headless.
 * Zero dependencies: child_process + fs only.
 */

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const WIN_ROOT = 'C:\\Program Files\\Blender Foundation';
const POSIX_CANDIDATES = [
  '/Applications/Blender.app/Contents/MacOS/Blender',
  '/usr/local/bin/blender',
  '/usr/bin/blender',
  '/snap/bin/blender',
];

function safeListDir(dir) {
  try { return fs.readdirSync(dir); } catch (_) { return []; }
}

function versionKey(name) {
  const m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(name);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3] || 0)] : [-1, -1, -1];
}

function compareVersions(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i];
  return 0;
}

/**
 * Find a Blender executable. Order: BLENDER_PATH (an error when set but missing), then on
 * Windows the highest "Blender X.Y" under Program Files, then common POSIX
 * locations. Returns the path or null.
 */
function findBlender({
  env = process.env,
  platform = process.platform,
  exists = fs.existsSync,
  listDir = safeListDir,
} = {}) {
  if (env.BLENDER_PATH) {
    // A set but wrong BLENDER_PATH is an error: falling back to another install
    // would silently change which Blender renders the film.
    if (!exists(env.BLENDER_PATH)) throw new Error(`BLENDER_PATH=${env.BLENDER_PATH} does not exist`);
    return env.BLENDER_PATH;
  }
  if (platform === 'win32') {
    const dirs = listDir(WIN_ROOT)
      .filter((d) => /^Blender \d+\.\d+/.test(d))
      .sort((a, b) => compareVersions(versionKey(b), versionKey(a)));
    for (const d of dirs) {
      const exe = path.win32.join(WIN_ROOT, d, 'blender.exe');
      if (exists(exe)) return exe;
    }
    return null;
  }
  return POSIX_CANDIDATES.find((p) => exists(p)) || null;
}

/** Blender CLI arguments in the order Blender expects them. */
function blenderArgs({
  blend = null,
  script = null,
  scriptArgs = [],
  factoryStartup = false,
  background = true,
  pythonExitOnError = true,
  pythonPaths = [],
} = {}) {
  const args = [];
  if (background) args.push('-b');
  if (blend) args.push(blend);
  if (factoryStartup) args.push('--factory-startup');
  if (pythonExitOnError) args.push('--python-exit-code', '1');
  if (pythonPaths && pythonPaths.length) {
    args.push('--python-expr', `import sys; sys.path[0:0] = ${JSON.stringify(pythonPaths.map(String))}`);
  }
  if (script) args.push('--python', script);
  if (scriptArgs && scriptArgs.length) args.push('--', ...scriptArgs.map(String));
  return args;
}

/**
 * Run Blender with args. Streams stdout+stderr to logFile (when given) and
 * keeps the last lines in memory. Resolves { code, durationMs, logFile, tail }.
 */
function runBlender(args, { blenderPath, logFile = null, timeoutMs = 0, cwd = process.cwd(), onLine = null } = {}) {
  return new Promise((resolve, reject) => {
    if (!blenderPath || !fs.existsSync(blenderPath)) {
      reject(new Error(`Blender not found${blenderPath ? ` at ${blenderPath}` : ''}; install Blender or set BLENDER_PATH`));
      return;
    }
    if (logFile) fs.mkdirSync(path.dirname(logFile), { recursive: true });
    const log = logFile ? fs.createWriteStream(logFile) : null;
    const tail = [];
    let partial = '';
    const started = Date.now();
    const child = spawn(blenderPath, args, { cwd, windowsHide: true });
    const onData = (buf) => {
      const text = buf.toString();
      if (log) log.write(text);
      const lines = (partial + text).split(/\r?\n/);
      partial = lines.pop();
      for (const line of lines) {
        tail.push(line);
        if (tail.length > 60) tail.shift();
        if (onLine) onLine(line);
      }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    let timer = null;
    if (timeoutMs > 0) {
      timer = setTimeout(() => { child.kill(); }, timeoutMs);
    }
    child.on('error', (err) => {
      if (timer) clearTimeout(timer);
      if (log) log.end();
      reject(err);
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      if (partial) tail.push(partial);
      const done = () => resolve({ code, durationMs: Date.now() - started, logFile, tail });
      if (log) log.end(done); else done();
    });
  });
}

module.exports = { findBlender, blenderArgs, runBlender, compareVersions, versionKey };
