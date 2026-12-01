#!/usr/bin/env node
'use strict';
/**
 * blender-run.js — run a 3D workspace's build steps (3d/build.yaml) in
 * headless Blender, rebuilding only what changed.
 *
 * Each step's script runs as:
 *   blender -b [blend_in] --python-expr "<sys.path += eaf_bpy>" --python <script>
 *           -- --workspace <ws> --step <name> --args '<json>'
 * State (input hashes of the last successful run) lives in 3d/.build-state.json;
 * logs in 3d/logs/<step>.log.
 */

const fs = require('fs');
const path = require('path');
const { ROOT } = require('./lib/fsx');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');
const { findBlender, runBlender } = require('./lib/blender');
const { runBuild, jsonMirrorPath } = require('./lib/build-graph');

/** Mirror every YAML file under 3d/ (except build.yaml) as JSON: bpy scripts have no YAML parser. */
function mirrorYaml(ws) {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith('.')) return [];
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : (/\.ya?ml$/i.test(e.name) ? [p] : []);
  });
  for (const file of walk(path.join(ws, '3d'))) {
    const rel = path.relative(ws, file).split(path.sep).join('/');
    if (rel === '3d/build.yaml') continue;
    const out = path.join(ws, jsonMirrorPath(rel));
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, JSON.stringify(yaml.parse(fs.readFileSync(file, 'utf8')), null, 2));
  }
}

const HELP = `
blender-run.js — run 3d/build.yaml steps in headless Blender, with caching.

Usage:
  node scripts/blender-run.js --workspace <dir> [--step <name>] [--force] [--dry-run]

Options:
  --workspace <dir>  Workspace root (contains project.yaml and 3d/build.yaml).
  --step <name>      Run this step (and any stale step it depends on) only.
  --force            Rerun even when inputs are unchanged (with --step: that step only).
  --dry-run          Print the plan; run nothing.
  --blender <path>   Blender binary (default: BLENDER_PATH or the newest install).
`;

async function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const buildFile = path.join(ws, '3d', 'build.yaml');
  if (!fs.existsSync(buildFile)) fatal(`${buildFile} not found`);
  const build = yaml.parse(fs.readFileSync(buildFile, 'utf8')) || {};
  const steps = build.steps || [];
  const stateFile = path.join(ws, '3d', '.build-state.json');
  const state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {};
  const blenderPath = flags.blender && flags.blender !== true ? String(flags.blender) : findBlender();
  const dryRun = Boolean(flags['dry-run']);
  if (!dryRun && !blenderPath) fatal('Blender not found: install Blender or set BLENDER_PATH');

  mirrorYaml(ws);
  const started = Date.now();
  const result = await runBuild({
    steps,
    state,
    readFile: (p) => fs.readFileSync(path.join(ws, p)),
    exists: (p) => fs.existsSync(path.join(ws, p)),
    runner: (args, opts) => {
      console.log(`→ ${path.basename(opts.logFile || '', '.log')}`);
      return runBlender(args, opts);
    },
    workspace: ws,
    blenderPath,
    only: flags.step && flags.step !== true ? String(flags.step) : null,
    force: Boolean(flags.force),
    dryRun,
    pythonPaths: [path.join(ROOT, 'providers', 'render', 'blender'), path.join(ROOT, 'providers', 'audio')],
    logDir: path.join(ws, '3d', 'logs'),
    saveState: (s) => fs.writeFileSync(stateFile, JSON.stringify(s, null, 2)),
  });

  if (dryRun) {
    console.log(result.planned.length ? `would run: ${result.planned.join(', ')}` : 'up to date');
    return;
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (result.failed) {
    console.error(`✗ ${result.failed} failed — see 3d/logs/${result.failed}.log`);
    for (const line of (result.tail || []).slice(-12)) console.error(`  ${line}`);
    process.exit(1);
  }
  console.log(result.ran.length ? `✓ ran ${result.ran.join(', ')} in ${secs} s` : 'up to date');
}

main().catch((err) => fatal(err.message));
