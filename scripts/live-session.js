#!/usr/bin/env node
'use strict';
/**
 * live-session.js — tools for authoring a 3D film live through the MCP for
 * Blender server (authoring_3d: live).
 *
 *   log     append a clock-stamped row to 3d/reviews/session-log.md
 *   next    print the next free 3d/blend/<name>_v###.blend to save to
 *   export  write a saved .blend's text blocks and a scene inventory to
 *           3d/scripts/live/<blend name>/ and print candidate build steps
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('./lib/fsx');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const { findBlender, blenderArgs } = require('./lib/blender');
const {
  formatStamp, appendRow, nextVersionPath, checkBlend, buildStepSnippet, relInWorkspace, previousExportFiles,
} = require('./lib/live-session');

const HELP = `
live-session.js — session log, versioned saves and hand-over for live 3D work.

Usage:
  node scripts/live-session.js log    --workspace <dir> --milestone "<text>" [--blend 3d/blend/<name>_v###.blend] [--notes "<text>"]
  node scripts/live-session.js next   --workspace <dir> --name <name>
  node scripts/live-session.js export --workspace <dir> --blend 3d/blend/<name>_v###.blend [--out <dir>] [--force]

log     Appends a row to 3d/reviews/session-log.md with the local time taken from
        the clock. --blend must already be saved and versioned.
next    Prints the next free versioned path for <name> (for the save in the session).
export  Writes every non-empty text block as .py and scene.json (objects, parents,
        modifiers, materials, custom properties, animation ranges, markers) to
        3d/scripts/live/<blend name>/, then prints candidate 3d/build.yaml steps.
        A folder that already holds an export is refused; --force replaces that
        export (hand edits to its files are lost) and keeps any other files.
`;

const str = (v) => (v && v !== true ? String(v) : null);

function log(ws, flags) {
  const milestone = str(flags.milestone);
  if (!milestone) fatal('--milestone "<text>" is required');
  let blend = str(flags.blend);
  if (blend) {
    try {
      blend = relInWorkspace(ws, blend);
      checkBlend(blend, { exists: (p) => fs.existsSync(path.join(ws, p)) });
    } catch (err) { fatal(err.message); }
  }
  const file = path.join(ws, '3d', 'reviews', 'session-log.md');
  const existing = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
  const time = formatStamp(new Date());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, appendRow(existing, { time, milestone, blend, notes: str(flags.notes) || '' }));
  console.log(`logged ${time} — ${milestone}${blend ? ` (${blend})` : ''}`);
}

function next(ws, flags) {
  const name = str(flags.name);
  if (!name) fatal('--name <name> is required');
  const dir = path.join(ws, '3d', 'blend');
  const files = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  const rel = nextVersionPath(files, name);
  console.log(rel);
  console.log(`absolute: ${path.join(ws, rel).split(path.sep).join('/')}`);
}

/** First line of a text file, or '' for anything unreadable. */
function headOf(file) {
  try { return fs.readFileSync(file, 'utf8').split(/\r?\n/, 1)[0]; } catch { return ''; }
}

function exportSession(ws, flags) {
  let blend = str(flags.blend);
  if (!blend) fatal('--blend 3d/blend/<name>_v###.blend is required');
  try { blend = relInWorkspace(ws, blend); } catch (err) { fatal(err.message); }
  const blendPath = path.join(ws, blend);
  if (!fs.existsSync(blendPath)) fatal(`${blendPath} not found`);
  const stem = path.basename(blend, '.blend');
  const outRel = str(flags.out) || `3d/scripts/live/${stem}`;
  const out = path.resolve(ws, outRel);
  // Re-exporting into the same folder would overwrite hand edits and leave stale scripts behind.
  const earlier = fs.existsSync(out)
    ? previousExportFiles(fs.readdirSync(out, { withFileTypes: true })
      .filter((e) => e.isFile())
      .map((e) => ({ name: e.name, head: headOf(path.join(out, e.name)) })))
    : [];
  if (earlier.length && !flags.force) {
    fatal(`${outRel} already holds an export (${earlier.length} file(s)): pass --force to replace it (hand edits to those files are lost), or --out a new folder`);
  }
  const blender = findBlender();
  if (!blender) fatal('Blender not found: install Blender or set BLENDER_PATH');
  for (const name of earlier) fs.rmSync(path.join(out, name), { force: true });
  fs.mkdirSync(out, { recursive: true });
  const report = path.join(out, '.export.json');
  const res = spawnSync(blender, blenderArgs({
    blend: blendPath,
    script: path.join(ROOT, 'providers', 'render', 'blender', 'export_live.py'),
    factoryStartup: true,
    scriptArgs: ['--out', out, '--source', blend, '--report', report],
  }), { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  if (res.status !== 0 || !fs.existsSync(report)) {
    fatal(`Blender export failed: ${(res.stderr || res.stdout || '').split(/\r?\n/).filter(Boolean).slice(-8).join(' | ')}`);
  }
  const done = JSON.parse(fs.readFileSync(report, 'utf8'));
  fs.rmSync(report, { force: true });
  const rel = (p) => path.relative(ws, p).split(path.sep).join('/');
  const scripts = done.texts.map(rel);
  console.log(`exported ${scripts.length} text block(s) and ${rel(done.inventory)}`);
  for (const s of scripts) console.log(`  ${s}`);
  if (scripts.length) {
    console.log('');
    process.stdout.write(buildStepSnippet({ stem, blend, scripts }));
  }
}

function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { positional = [], flags } = parseArgs();
  const cmd = positional[0];
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  if (!fs.existsSync(path.join(ws, 'project.yaml'))) fatal(`${ws} has no project.yaml`);
  if (cmd === 'log') return log(ws, flags);
  if (cmd === 'next') return next(ws, flags);
  if (cmd === 'export') return exportSession(ws, flags);
  return fatal(`unknown subcommand "${cmd}" (log | next | export; see --help)`);
}

try { main(); } catch (err) { fatal(err.message); }
