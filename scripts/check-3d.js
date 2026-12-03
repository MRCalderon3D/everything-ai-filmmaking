#!/usr/bin/env node
'use strict';
/**
 * check-3d.js — numeric motion checks on an animated .blend, in either
 * authoring mode: intersections between named meshes (outside intended
 * contact ranges), planted-foot slide, and limb stretch.
 *
 * Reads 3d/checks.yaml (schemas/checks-3d.schema.json), runs
 * providers/render/blender/run_checks.py in headless Blender, writes
 * 3d/reviews/checks.json, and exits 1 when any check fails.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('./lib/fsx');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');
const { findBlender, blenderArgs } = require('./lib/blender');
const { resolveSpec, frameList, summarize } = require('./lib/checks-3d');

const HELP = `
check-3d.js — intersections, foot slide and limb stretch on an animated .blend.

Usage:
  node scripts/check-3d.js --workspace <dir> [--spec 3d/checks.yaml] [--blend <file>] [--frames 1-480]

Options:
  --workspace <dir>  Workspace root (contains project.yaml and 3d/).
  --spec <file>      Checks spec, workspace-relative (default 3d/checks.yaml).
  --blend <file>     .blend to check, workspace-relative (overrides the spec's blend).
  --frames <a-b>     Frame range (overrides the spec and the layout).
  --out <file>       Report path (default 3d/reviews/checks.json).

Exit code 0 when every check passes, 1 when any fails.
`;

function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const specFile = path.resolve(ws, flags.spec && flags.spec !== true ? String(flags.spec) : '3d/checks.yaml');
  if (!fs.existsSync(specFile)) fatal(`${specFile} not found (start from templates/checks-3d/checks-3d.yaml)`);
  const spec = yaml.parse(fs.readFileSync(specFile, 'utf8')) || {};
  const layoutFile = path.join(ws, '3d', 'layout.yaml');
  const layout = fs.existsSync(layoutFile) ? yaml.parse(fs.readFileSync(layoutFile, 'utf8')) : null;
  let frames = null;
  if (flags.frames && flags.frames !== true) {
    const m = /^(\d+)-(\d+)$/.exec(String(flags.frames));
    if (!m) fatal('--frames wants start-end, for example 1-480');
    frames = [Number(m[1]), Number(m[2])];
  }
  let job;
  try {
    job = resolveSpec(spec, { layout, frames, blend: flags.blend && flags.blend !== true ? String(flags.blend) : null });
  } catch (err) { fatal(err.message); }
  const blendPath = path.resolve(ws, job.blend);
  if (!fs.existsSync(blendPath)) fatal(`${blendPath} not found`);
  const blender = findBlender();
  if (!blender) fatal('Blender not found: install Blender or set BLENDER_PATH');

  const out = path.resolve(ws, flags.out && flags.out !== true ? String(flags.out) : '3d/reviews/checks.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const jobFile = `${out}.job.json`;
  fs.writeFileSync(jobFile, JSON.stringify({ ...job, frame_list: frameList(job.frames, job.every) }));
  fs.rmSync(out, { force: true });
  const started = Date.now();
  const res = spawnSync(blender, blenderArgs({
    blend: blendPath,
    script: path.join(ROOT, 'providers', 'render', 'blender', 'run_checks.py'),
    factoryStartup: true,
    scriptArgs: ['--spec', jobFile, '--out', out],
  }), { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  fs.rmSync(jobFile, { force: true });
  if (res.status !== 0 || !fs.existsSync(out)) {
    fatal(`Blender checks failed: ${(res.stderr || res.stdout || '').split(/\r?\n/).filter(Boolean).slice(-8).join(' | ')}`);
  }
  const report = JSON.parse(fs.readFileSync(out, 'utf8'));
  report.checked_at = new Date().toISOString();
  report.seconds = Math.round((Date.now() - started) / 100) / 10;
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  const { ok, lines } = summarize(report);
  for (const l of lines) console.log(l);
  console.log(`${ok ? 'OK' : 'FAILED'}: ${report.failures.length} failure(s) in ${report.seconds}s — ${path.relative(process.cwd(), out)}`);
  process.exit(ok ? 0 : 1);
}

try { main(); } catch (err) { fatal(err.message); }
