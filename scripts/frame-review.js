#!/usr/bin/env node
'use strict';
/**
 * frame-review.js — automated review of rendered frames for a 3D film.
 *
 * Runs eaf_bpy.review over the frames in headless Blender (noise, fireflies,
 * clipping, banding, mean luminance), flags flicker between consecutive frames
 * (ignoring cuts and the lighting events declared in 3d/layout.yaml), writes
 * 3d/reviews/<timestamp>-frames.yaml and one contact sheet per shot under
 * 3d/reviews/<timestamp>-sheets/. Exit 1 when there are findings.
 * The automated pass narrows the human look; it never replaces it.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { ROOT } = require('./lib/fsx');
const { parseArgs, helpIfRequested, fatal } = require('./lib/cli');
const yaml = require('./lib/yaml');
const { findBlender, blenderArgs } = require('./lib/blender');
const { flagFrames, DEFAULT_THRESHOLDS, collectFrames } = require('./lib/frame-review');

const HELP = `
frame-review.js — automated frame checks + contact sheets.

Usage:
  node scripts/frame-review.js --workspace <dir> --frames <dir> [--every N] [--no-sheets]
`;

function main() {
  helpIfRequested(process.argv.slice(2), HELP);
  const { flags } = parseArgs();
  if (!flags.workspace || flags.workspace === true) fatal('--workspace <dir> is required');
  if (!flags.frames || flags.frames === true) fatal('--frames <dir> is required');
  const ws = path.resolve(String(flags.workspace));
  const framesDir = path.resolve(String(flags.frames));
  const layoutFile = path.join(ws, '3d', 'layout.yaml');
  const layout = fs.existsSync(layoutFile) ? yaml.parse(fs.readFileSync(layoutFile, 'utf8')) : {};
  const shots = (layout.shots || []).map((s) => ({ id: s.id, frame_start: s.frame_start, frame_end: s.frame_end }));
  const cuts = layout.cuts || shots.slice(1).map((s) => s.frame_start);
  const events = layout.events || [];

  let frameList;
  try {
    frameList = collectFrames(framesDir, {
      listDir: (d) => fs.readdirSync(d),
      isDir: (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } },
    });
  } catch (err) { fatal(err.message); }

  const blender = findBlender();
  if (!blender) fatal('Blender not found: install Blender or set BLENDER_PATH');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const reviews = path.join(ws, '3d', 'reviews');
  fs.mkdirSync(reviews, { recursive: true });
  const statsFile = path.join(reviews, `${stamp}-stats.json`);
  const listFile = path.join(reviews, `${stamp}-frames.json`);
  fs.writeFileSync(listFile, JSON.stringify(Object.fromEntries(frameList.map((x) => [x.frame, x.path]))));
  const scriptArgs = ['--list', listFile, '--out', statsFile, '--every', String(flags.every || 1)];
  if (flags.sheets !== false) {
    scriptArgs.push('--sheets', path.join(reviews, `${stamp}-sheets`), '--shots', JSON.stringify(shots));
  }
  const res = spawnSync(blender, blenderArgs({
    script: path.join(ROOT, 'providers', 'render', 'blender', 'frame_review.py'),
    factoryStartup: true,
    scriptArgs,
  }), { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  fs.rmSync(listFile, { force: true });
  if (res.status !== 0 || !fs.existsSync(statsFile)) {
    fatal(`Blender review failed: ${(res.stderr || res.stdout || '').split(/\r?\n/).slice(-8).join(' | ')}`);
  }
  const data = JSON.parse(fs.readFileSync(statsFile, 'utf8'));
  const findings = flagFrames(data.stats, { cuts, events, thresholds: DEFAULT_THRESHOLDS });
  const report = {
    reviewed_at: new Date().toISOString(),
    frames_dir: framesDir,
    frames_found: data.frames_found,
    frames_reviewed: data.frames_reviewed,
    thresholds: DEFAULT_THRESHOLDS,
    findings,
  };
  const out = path.join(reviews, `${stamp}-frames.yaml`);
  fs.writeFileSync(out, yaml.stringify(report));
  const byCheck = findings.reduce((acc, f) => { acc[f.check] = (acc[f.check] || 0) + 1; return acc; }, {});
  console.log(`reviewed ${data.frames_reviewed}/${data.frames_found} frames — ${findings.length} finding(s) ${JSON.stringify(byCheck)}`);
  console.log(`report: ${path.relative(process.cwd(), out)}`);
  process.exit(findings.length ? 1 : 0);
}

try { main(); } catch (err) { fatal(err.message); }
